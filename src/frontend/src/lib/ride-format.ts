import { format, isToday, isTomorrow } from "date-fns";

export function timestampToDate(timestamp: string): Date | null {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function dateToTimestamp(date: Date): string {
  return date.toISOString();
}

/** "Today", "Tomorrow" or "Tue, Oct 24". */
export function formatDepartureDate(timestamp: string): string {
  const date = timestampToDate(timestamp);
  if (!date) return "Date unavailable";
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  return format(date, "EEE, MMM d");
}

/** "08:30 AM". */
export function formatDepartureTime(timestamp: string): string {
  const date = timestampToDate(timestamp);
  if (!date) return "--:--";
  return format(date, "hh:mm a");
}

/** "Tuesday, October 24, 2026 · 08:30 AM". */
export function formatDepartureFull(timestamp: string): string {
  const date = timestampToDate(timestamp);
  if (!date) return "Departure time unavailable";
  return `${format(date, "EEEE, MMMM d, yyyy")} · ${format(date, "hh:mm a")}`;
}

const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatPrice(pricePerSeat: number): string {
  if (pricePerSeat === 0) return "Free";
  return priceFormatter.format(Number(pricePerSeat));
}

export function formatSeatsLeft(seatsLeft: number): string {
  if (seatsLeft === 0) return "Fully booked";
  if (seatsLeft === 1) return "1 seat left";
  return `${seatsLeft.toString()} seats left`;
}

export function shortUserId(id: string) {
  return `${id.slice(0, 5)}…${id.slice(-5)}`;
}

export function driverLabel(id: string) {
  return `Driver ${id.slice(0, 5)}`;
}

export function driverInitials(id: string) {
  return id.slice(0, 2).toUpperCase();
}
