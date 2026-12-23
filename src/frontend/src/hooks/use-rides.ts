import { useAuth } from "@/components/Auth";
import { locateRoute } from "@/lib/places";
import {
  type RideInput,
  type RideView,
  requestFromRow,
  rideFromRow,
} from "@/lib/rides";
import { supabase } from "@/utils/supabase";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRef } from "react";

export interface RideSearch {
  origin: string;
  destination: string;
  date: string | null;
}
const pageSize = 24;
const ridesKey = ["rides"] as const;

export function useSearchRides({ origin, destination, date }: RideSearch) {
  const until = date ? new Date(date) : undefined;
  if (until) until.setDate(until.getDate() + 1);
  const query = useInfiniteQuery({
    enabled: !!origin.trim() && !!destination.trim(),
    queryKey: [...ridesKey, "search", origin, destination, date],
    initialPageParam: null as Pick<RideView, "id" | "departureAt"> | null,
    queryFn: async ({ pageParam, signal }) => {
      const { data } = await supabase
        .rpc("match_rides", {
          q: {
            origin,
            destination,
            points: await locateRoute(origin, destination),
            from: date ?? undefined,
            until: until?.toISOString(),
            after: pageParam?.departureAt,
            id: pageParam?.id,
          },
        })
        .abortSignal(signal)
        .throwOnError();
      return data.map(rideFromRow);
    },
    getNextPageParam: (page) =>
      page.length > pageSize ? page[pageSize - 1] : undefined,
  });
  return {
    ...query,
    data: query.data?.pages.flatMap((page) => page.slice(0, pageSize)),
  };
}

export function useRide(id: string | null) {
  return useQuery({
    queryKey: [...ridesKey, "detail", id],
    enabled: !!id,
    queryFn: async ({ signal }) => {
      const { data } = await supabase
        .from("rides")
        .select("*")
        .eq("id", id!)
        .abortSignal(signal)
        .maybeSingle()
        .throwOnError();
      return data ? rideFromRow(data) : null;
    },
  });
}

function useAccountPages<T>(
  key: string[],
  load: (userId: string, offset: number, signal: AbortSignal) => Promise<T[]>,
) {
  const { user } = useAuth();
  const query = useInfiniteQuery({
    queryKey: [...ridesKey, user?.id, ...key],
    initialPageParam: 0,
    enabled: !!user,
    queryFn: ({ pageParam, signal }) => load(user!.id, pageParam, signal),
    getNextPageParam: (page, pages) =>
      page.length > pageSize ? pages.length * pageSize : undefined,
  });
  return {
    ...query,
    data: query.data?.pages.flatMap((page) => page.slice(0, pageSize)),
  };
}

export function useMyPublishedRides() {
  return useAccountPages(["published"], async (id, offset, signal) => {
    const { data } = await supabase
      .from("rides")
      .select("*, seat_requests(count)")
      .eq("driver_id", id)
      .neq("seat_requests.status", "withdrawn")
      .order("departure_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize)
      .abortSignal(signal)
      .throwOnError();
    return data.map((row) => ({
      ...rideFromRow(row),
      requestCount: row.seat_requests[0]?.count ?? 0,
    }));
  });
}

export function useMyRequestedTrips() {
  return useAccountPages(["trips"], async (id, offset, signal) => {
    const { data } = await supabase
      .from("seat_requests")
      .select("*, rides!inner(*)")
      .eq("requester_id", id)
      .neq("status", "withdrawn")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize)
      .abortSignal(signal)
      .throwOnError();
    return data.map((row) => ({
      request: requestFromRow(row),
      ride: rideFromRow(row.rides),
    }));
  });
}

export function useRideRequests(rideId: string) {
  return useAccountPages(["incoming", rideId], async (id, offset, signal) => {
    const { data } = await supabase
      .from("seat_requests")
      .select("*")
      .eq("driver_id", id)
      .eq("ride_id", rideId)
      .neq("status", "withdrawn")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize)
      .abortSignal(signal)
      .throwOnError();
    return data.map(requestFromRow);
  });
}

export function useMyRequest(rideId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...ridesKey, "request", user?.id, rideId],
    enabled: !!user,
    queryFn: async ({ signal }) => {
      const { data } = await supabase
        .from("seat_requests")
        .select("*")
        .eq("ride_id", rideId)
        .eq("requester_id", user!.id)
        .neq("status", "withdrawn")
        .abortSignal(signal)
        .maybeSingle()
        .throwOnError();
      return data ? requestFromRow(data) : null;
    },
  });
}

function useRideMutation<T, R>(run: (variables: T) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => client.invalidateQueries({ queryKey: ridesKey }),
  });
}

async function saveRide(id: string, input: RideInput, revision?: number) {
  const { data, error } = await supabase
    .rpc("save_route", {
      p_input: {
        id,
        revision,
        origin: input.origin,
        destination: input.destination,
        departure: input.departureAt,
        seats: input.seatsOffered,
        price: Math.round(input.pricePerSeat * 100),
        notes: input.notes,
        points: await locateRoute(input.origin, input.destination, true),
      },
    })
    .single();
  if (error) throw new Error(error.message);
  return rideFromRow(data);
}

export function usePublishRide() {
  const pending = useRef<{ id: string; payload: string } | null>(null);
  return useRideMutation(async (input: RideInput) => {
    const payload = JSON.stringify(input);
    if (pending.current?.payload !== payload)
      pending.current = { id: crypto.randomUUID(), payload };
    const ride = await saveRide(pending.current.id, input);
    pending.current = null;
    return ride;
  });
}

export function useEditRide() {
  return useRideMutation(
    ({
      id,
      input,
      revision,
    }: { id: string; input: RideInput; revision: number }) =>
      saveRide(id, input, revision),
  );
}

export function useCancelRide() {
  return useRideMutation(async (id: string) => {
    await supabase.rpc("cancel_ride", { p_id: id }).throwOnError();
  });
}

async function changeRequest(
  action: "request" | "accept" | "decline" | "withdraw",
  requestId: string,
  rideId?: string,
) {
  const { error } = await supabase.rpc("change_seat_request", {
    p_action: action,
    p_request_id: requestId,
    p_ride_id: rideId,
  });
  if (error)
    throw new Error(
      error.code === "23505"
        ? "You already requested a seat on this ride."
        : error.message,
    );
}

export function useRequestSeat() {
  const pending = useRef<{ rideId: string; id: string } | null>(null);
  return useRideMutation(async (rideId: string) => {
    if (pending.current?.rideId !== rideId)
      pending.current = { rideId, id: crypto.randomUUID() };
    await changeRequest("request", pending.current.id, rideId);
    pending.current = null;
  });
}

export function useWithdrawSeatRequest() {
  return useRideMutation((id: string) => changeRequest("withdraw", id));
}

export function useRespondToSeatRequest() {
  return useRideMutation(
    ({ requestId, accept }: { requestId: string; accept: boolean }) =>
      changeRequest(accept ? "accept" : "decline", requestId),
  );
}
