import { geocodeAddress } from "./places";

/** [lng, lat] coordinate pair. */
export type LngLat = [number, number];

export type MatchType = "exact" | "along_route" | "nearby";

export interface MatchMeta {
  /** Distance from rider's pickup to ride's origin/route, in km. */
  pickupDistanceKm: number | null;
  /** Distance from rider's drop-off to ride's destination/route, in km. */
  dropoffDistanceKm: number | null;
  /** Match classification used for subtle transparency pills. */
  matchType: MatchType;
  /** Composite BlaBlaCar-style relevance score (lower = better match). */
  matchScore: number;
}

const EARTH_RADIUS_KM = 6371;
const GEO_CACHE_KEY = "pool.geo_cache.v1";
const GEO_CACHE_LIMIT = 200;

const memoryCache = new Map<string, LngLat | null>();
let cacheHydrated = false;

function hydrateCache() {
  if (cacheHydrated || typeof window === "undefined") return;
  cacheHydrated = true;
  try {
    const raw = window.localStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, LngLat>;
    for (const [k, v] of Object.entries(parsed)) {
      if (
        Array.isArray(v) &&
        v.length === 2 &&
        typeof v[0] === "number" &&
        typeof v[1] === "number"
      ) {
        memoryCache.set(k, v);
      }
    }
  } catch {
    // ignore corrupted cache
  }
}

function persistCache() {
  if (typeof window === "undefined") return;
  try {
    const entries: [string, LngLat][] = [];
    for (const [k, v] of memoryCache.entries()) {
      if (v) entries.push([k, v]);
    }
    const trimmed = entries.slice(-GEO_CACHE_LIMIT);
    window.localStorage.setItem(
      GEO_CACHE_KEY,
      JSON.stringify(Object.fromEntries(trimmed)),
    );
  } catch {
    // ignore quota errors
  }
}

/** Geocodes an address with in-memory + localStorage caching. */
export async function geocodeCached(address: string): Promise<LngLat | null> {
  hydrateCache();
  const key = address.trim().toLowerCase();
  if (!key) return null;
  if (memoryCache.has(key)) return memoryCache.get(key) ?? null;
  const point = await geocodeAddress(address);
  memoryCache.set(key, point);
  if (point) persistCache();
  return point;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Great-circle distance between two [lng, lat] coordinates in km. */
export function haversineKm(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Projects point `p` onto the segment `a -> b` in local equirectangular km space.
 * Returns the clamped fraction `t` in [0, 1] and distance in km.
 */
export function projectPointToSegment(
  p: LngLat,
  a: LngLat,
  b: LngLat,
): { t: number; distanceKm: number } {
  const midLat = toRad((a[1] + b[1]) / 2);
  const cosLat = Math.cos(midLat);
  const ax = a[0] * cosLat * 111.32;
  const ay = a[1] * 111.32;
  const bx = b[0] * cosLat * 111.32;
  const by = b[1] * 111.32;
  const px = p[0] * cosLat * 111.32;
  const py = p[1] * 111.32;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return { t: 0, distanceKm: haversineKm(p, a) };
  }
  const rawT = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const closestLng = a[0] + t * (b[0] - a[0]);
  const closestLat = a[1] + t * (b[1] - a[1]);
  return { t, distanceKm: haversineKm(p, [closestLng, closestLat]) };
}

/**
 * Evaluates a candidate ride against a rider's pickup & drop-off points,
 * matching endpoints OR along-the-corridor stops in the same forward direction.
 */
export function evaluateProximityMatch(params: {
  searchPickup: LngLat;
  searchDropoff: LngLat;
  rideOrigin: LngLat;
  rideDestination: LngLat;
  radiusKm: number;
  departureAt: string;
  targetTime?: string | null;
}): MatchMeta | null {
  const {
    searchPickup,
    searchDropoff,
    rideOrigin,
    rideDestination,
    radiusKm,
    departureAt,
    targetTime,
  } = params;

  const startDist = haversineKm(searchPickup, rideOrigin);
  const endDist = haversineKm(searchDropoff, rideDestination);
  const pProj = projectPointToSegment(
    searchPickup,
    rideOrigin,
    rideDestination,
  );
  const dProj = projectPointToSegment(
    searchDropoff,
    rideOrigin,
    rideDestination,
  );

  const forwardCorridor = pProj.t < dProj.t;
  const clearlyReverse = pProj.t > dProj.t + 0.05;
  const pickupDist = forwardCorridor
    ? Math.min(startDist, pProj.distanceKm)
    : startDist;
  const dropoffDist = forwardCorridor
    ? Math.min(endDist, dProj.distanceKm)
    : endDist;

  // Reject if either stop is outside the search radius
  if (pickupDist > radiusKm || dropoffDist > radiusKm) return null;

  // Reject clearly reverse-direction trips
  if (clearlyReverse) return null;

  const timeDiffHours = targetTime
    ? Math.abs(
        new Date(departureAt).getTime() - new Date(targetTime).getTime(),
      ) / 3_600_000
    : 0;

  const matchType: MatchType =
    pickupDist <= 2 && dropoffDist <= 2
      ? "exact"
      : pickupDist + 0.5 < startDist || dropoffDist + 0.5 < endDist
        ? "along_route"
        : "nearby";

  // BlaBlaCar / Hoppr-style balanced relevance score (lower is better)
  const matchScore = pickupDist * 1.2 + dropoffDist * 1.2 + timeDiffHours * 0.8;

  return {
    pickupDistanceKm: Math.round(pickupDist * 10) / 10,
    dropoffDistanceKm: Math.round(dropoffDist * 10) / 10,
    matchType,
    matchScore,
  };
}

export function formatMatchSummary(meta?: MatchMeta | null): string | null {
  if (!meta) return null;
  if (meta.matchType === "exact") return null;
  const p = meta.pickupDistanceKm;
  const d = meta.dropoffDistanceKm;
  if (p === null && d === null) return null;

  const parts: string[] = [];
  if (p !== null && p > 1.5) parts.push(`Pickup ~${p.toFixed(1)} km`);
  if (d !== null && d > 1.5) parts.push(`Drop ~${d.toFixed(1)} km`);
  if (parts.length === 0) return null;

  const prefix = meta.matchType === "along_route" ? "Along route · " : "";
  return `${prefix}${parts.join(" · ")}`;
}
