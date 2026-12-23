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

export function isPastRide(timestamp: string): boolean {
  const date = timestampToDate(timestamp);
  return date !== null && date.getTime() <= Date.now();
}

/**
 * Splits a raw location or Google Places formatted address into a scannable
 * primary place name and a quiet secondary area subtitle.
 *
 * Example:
 * "Gaur City Mall, Greater Noida West Road, Gaur City 1, Sector 4, Greater Noida, Ghaziabad, India"
 * → { primary: "Gaur City Mall", secondary: "Greater Noida, Ghaziabad", full: "..." }
 */
export function splitPlaceLabel(raw: string): {
  primary: string;
  secondary: string | null;
  full: string;
} {
  const full = raw.trim();
  if (!full) return { primary: "", secondary: null, full: "" };

  const parts = full
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length <= 1) {
    return { primary: full, secondary: null, full };
  }

  // Drop trailing country names or pure 6-digit PIN tokens from the summary subtitle
  const cleaned = parts.filter((part, i) => {
    if (i === 0) return true;
    if (i === parts.length - 1 && /^india$/i.test(part)) return false;
    if (/^\d{5,6}$/.test(part)) return false;
    return true;
  });

  const primary = cleaned[0] ?? parts[0];
  const rest = cleaned.slice(1);
  if (rest.length === 0) {
    return { primary, secondary: null, full };
  }

  // For long Google Places addresses, show the first locality detail + last city/district
  // (skipping redundant road/sector/state noise) so it reads like Apple Maps.
  if (rest.length === 1) {
    return { primary, secondary: rest[0], full };
  }
  const withoutState =
    rest.length >= 3 &&
    /^(uttar pradesh|delhi|new delhi|haryana|maharashtra|karnataka|tamil nadu|telangana|rajasthan|gujarat|punjab|west bengal|kerala|madhya pradesh|bihar|odisha|assam|uttarakhand|himachal pradesh|goa|jharkhand|chhattisgarh)$/i.test(
      rest[rest.length - 1],
    )
      ? rest.slice(0, -1)
      : rest;

  const secondaryParts =
    withoutState.length <= 2
      ? withoutState
      : [
          withoutState[withoutState.length - 2],
          withoutState[withoutState.length - 1],
        ];

  // Avoid repeating the primary name inside the subtitle
  const deduped = secondaryParts.filter(
    (part) => part.toLowerCase() !== primary.toLowerCase(),
  );

  return {
    primary,
    secondary: deduped.length > 0 ? deduped.join(", ") : rest[0],
    full,
  };
}
