import { useAuth } from "@/components/Auth";
import {
  type MatchMeta,
  type MatchType,
  evaluateProximityMatch,
  geocodeCached,
} from "@/lib/geo";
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

export type RadiusKm = 5 | 15 | 30 | 50;

export interface RideSearch {
  origin: string;
  destination: string;
  date: string | null;
  radiusKm: RadiusKm;
  flexibleTime: boolean;
}

export type MatchedRideView = RideView & { match?: MatchMeta };

type RankedRow = Parameters<typeof rideFromRow>[0] & {
  pickup_distance_m?: number | null;
  dropoff_distance_m?: number | null;
  match_type?: string | null;
  match_score?: number | null;
};

const pageSize = 24;
const ridesKey = ["rides"] as const;

function buildTimeBounds(date: string | null, flexibleTime: boolean) {
  if (!date) return { from: undefined, until: undefined, targetTime: null };
  const base = new Date(date);
  const targetTime = base.toISOString();
  if (flexibleTime) {
    // ±12h around the selected day so late-night/early-morning rides still surface
    const fromDate = new Date(base.getTime() - 12 * 3_600_000);
    const untilDate = new Date(base.getTime() + 36 * 3_600_000);
    return {
      from: fromDate.toISOString(),
      until: untilDate.toISOString(),
      targetTime,
    };
  }
  const untilDate = new Date(base);
  untilDate.setDate(untilDate.getDate() + 1);
  return {
    from: base.toISOString(),
    until: untilDate.toISOString(),
    targetTime,
  };
}

function toMatchType(raw: string | null | undefined): MatchType {
  if (raw === "exact" || raw === "along_route" || raw === "nearby") return raw;
  return "nearby";
}

function rowToMatchedRide(row: RankedRow): MatchedRideView {
  const ride = rideFromRow(row);
  const hasDistance =
    typeof row.pickup_distance_m === "number" ||
    typeof row.dropoff_distance_m === "number";
  if (!hasDistance) return ride;
  return {
    ...ride,
    match: {
      pickupDistanceKm:
        typeof row.pickup_distance_m === "number"
          ? Math.round((row.pickup_distance_m / 1000) * 10) / 10
          : null,
      dropoffDistanceKm:
        typeof row.dropoff_distance_m === "number"
          ? Math.round((row.dropoff_distance_m / 1000) * 10) / 10
          : null,
      matchType: toMatchType(row.match_type),
      matchScore: typeof row.match_score === "number" ? row.match_score : 999,
    },
  };
}

async function clientProximitySearch(
  params: {
    origin: string;
    destination: string;
    radiusKm: number;
    from?: string;
    until?: string;
    targetTime: string | null;
  },
  signal: AbortSignal,
): Promise<MatchedRideView[]> {
  const nowIso = new Date().toISOString();
  let query = supabase
    .from("rides")
    .select("*")
    .is("cancelled_at", null)
    .gt(
      "departure_at",
      params.from && params.from > nowIso ? params.from : nowIso,
    )
    .order("departure_at", { ascending: true })
    .limit(150);

  if (params.until) {
    query = query.lt("departure_at", params.until);
  }

  const { data } = await query.abortSignal(signal).throwOnError();
  const openRides = data.map(rideFromRow).filter((r) => r.seatsLeft > 0);

  if (openRides.length === 0) return [];

  const [searchPickup, searchDropoff] = await Promise.all([
    geocodeCached(params.origin),
    geocodeCached(params.destination),
  ]);

  // If geocoding is unavailable, fall back gracefully to bidirectional text matching
  if (!searchPickup || !searchDropoff) {
    const a = params.origin.trim().toLowerCase();
    const b = params.destination.trim().toLowerCase();
    return openRides.filter((r) => {
      const ro = r.origin.toLowerCase();
      const rd = r.destination.toLowerCase();
      return (
        (ro.includes(a) || a.includes(ro)) && (rd.includes(b) || b.includes(rd))
      );
    });
  }

  // Deduplicate geocoding requests across candidate rides
  const uniqueAddresses = Array.from(
    new Set(openRides.flatMap((r) => [r.origin, r.destination])),
  );
  const coordEntries = await Promise.all(
    uniqueAddresses.map(
      async (addr) => [addr, await geocodeCached(addr)] as const,
    ),
  );
  const coordMap = new Map(coordEntries);

  const a = params.origin.trim().toLowerCase();
  const b = params.destination.trim().toLowerCase();
  const matched: MatchedRideView[] = [];

  for (const ride of openRides) {
    const rideOrigin = coordMap.get(ride.origin);
    const rideDestination = coordMap.get(ride.destination);

    if (rideOrigin && rideDestination) {
      const match = evaluateProximityMatch({
        searchPickup,
        searchDropoff,
        rideOrigin,
        rideDestination,
        radiusKm: params.radiusKm,
        departureAt: ride.departureAt,
        targetTime: params.targetTime,
      });
      if (match) matched.push({ ...ride, match });
      continue;
    }

    // Fallback when a candidate ride's address couldn't be geocoded
    const ro = ride.origin.toLowerCase();
    const rd = ride.destination.toLowerCase();
    if (
      (ro.includes(a) || a.includes(ro)) &&
      (rd.includes(b) || b.includes(rd))
    ) {
      matched.push(ride);
    }
  }

  matched.sort((x, y) => {
    const sx = x.match?.matchScore ?? 999;
    const sy = y.match?.matchScore ?? 999;
    if (sx !== sy) return sx - sy;
    return (
      new Date(x.departureAt).getTime() - new Date(y.departureAt).getTime()
    );
  });

  return matched;
}

export function useSearchRides({
  origin,
  destination,
  date,
  radiusKm,
  flexibleTime,
}: RideSearch) {
  const { from, until, targetTime } = buildTimeBounds(date, flexibleTime);
  const query = useInfiniteQuery({
    enabled: !!origin.trim() && !!destination.trim(),
    queryKey: [
      ...ridesKey,
      "search",
      origin,
      destination,
      date,
      radiusKm,
      flexibleTime,
    ],
    initialPageParam: null as Pick<RideView, "id" | "departureAt"> | null,
    queryFn: async ({ pageParam, signal }) => {
      const payload = {
        origin,
        destination,
        points: await locateRoute(origin, destination),
        radius_m: radiusKm * 1000,
        from,
        until,
        target_time: targetTime ?? undefined,
        after: pageParam?.departureAt,
        id: pageParam?.id,
      };

      // Prefer the upgraded PostGIS ranked RPC when the migration is deployed.
      const rpc = supabase.rpc as unknown as (
        fn: string,
        args: { q: Record<string, unknown> },
      ) => {
        abortSignal: (s: AbortSignal) => Promise<{
          data: unknown;
          error: unknown;
        }>;
      };
      const ranked = await rpc("match_rides_ranked", {
        q: payload,
      }).abortSignal(signal);

      if (!ranked.error && Array.isArray(ranked.data)) {
        return (ranked.data as RankedRow[]).map(rowToMatchedRide);
      }

      // Seamless fallback: run the BlaBlaCar-style proximity & corridor matcher
      // directly over active public rides so up-to-50 km matching works immediately.
      return clientProximitySearch(
        { origin, destination, radiusKm, from, until, targetTime },
        signal,
      );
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
