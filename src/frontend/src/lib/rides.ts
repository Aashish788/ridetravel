import type { Tables } from "@/utils/database.types";

export const RequestStatus = {
  pending: "pending",
  accepted: "accepted",
  declined: "declined",
} as const;
export type RequestStatus = (typeof RequestStatus)[keyof typeof RequestStatus];

export type RideInput = {
  origin: string;
  destination: string;
  departureAt: string;
  seatsOffered: number;
  pricePerSeat: number;
  notes?: string;
};

export function rideFromRow(row: Tables<"rides">) {
  return {
    id: row.id,
    publisher: row.driver_id,
    origin: row.origin,
    destination: row.destination,
    departureAt: row.departure_at,
    seatsOffered: row.seats_offered,
    seatsLeft: row.seats_left ?? row.seats_offered - row.seats_booked,
    pricePerSeat: row.price_per_seat_paise / 100,
    notes: row.notes,
    cancelled: row.cancelled_at !== null,
    revision: row.revision,
  };
}

export function requestFromRow(row: Tables<"seat_requests">) {
  const status = row.status;
  if (status !== "accepted" && status !== "declined" && status !== "pending") {
    throw new Error("This request is no longer active.");
  }
  return {
    id: row.id,
    requester: row.requester_id,
    status: status as RequestStatus,
  };
}

export type RideView = ReturnType<typeof rideFromRow>;
export type SeatRequestView = ReturnType<typeof requestFromRow>;
export type RequestedTrip = { ride: RideView; request: SeatRequestView };

export function parseRideId(value: unknown) {
  return typeof value === "string" &&
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
    ? value.toLowerCase()
    : null;
}
