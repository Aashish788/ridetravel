/** User-supplied Google Maps browser key (restricted by HTTP referrer in Google Cloud). */
export const GOOGLE_MAPS_API_KEY = "AIzaSyCChr8VaJR0F3NMWZQZsr54GDSSot3MkGY";

/** How long the keyed embed may take before RouteMap switches to the keyless view. */
export const MAP_LOAD_TIMEOUT_MS = 8000;

export interface RouteEndpoints {
  origin: string;
  destination: string;
}

function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function hasRoute({ origin, destination }: RouteEndpoints): boolean {
  return clean(origin).length > 0 && clean(destination).length > 0;
}

/** Google Maps Embed API (keyed) driving directions URL. */
export function buildEmbedDirectionsUrl({
  origin,
  destination,
}: RouteEndpoints): string {
  const params = new URLSearchParams({
    key: GOOGLE_MAPS_API_KEY,
    origin: clean(origin),
    destination: clean(destination),
    mode: "driving",
  });
  return `https://www.google.com/maps/embed/v1/directions?${params.toString()}`;
}

/** Keyless Google Maps embed showing the same origin and destination places. */
export function buildFallbackEmbedUrl({
  origin,
  destination,
}: RouteEndpoints): string {
  const params = new URLSearchParams({
    saddr: clean(origin),
    daddr: clean(destination),
    output: "embed",
  });
  return `https://maps.google.com/maps?${params.toString()}`;
}

/** Google Maps directions link for opening in a new tab. */
export function buildDirectionsUrl({
  origin,
  destination,
}: RouteEndpoints): string {
  const params = new URLSearchParams({
    api: "1",
    origin: clean(origin),
    destination: clean(destination),
    travelmode: "driving",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

let keyProbe: Promise<boolean> | null = null;

/**
 * Cross-origin iframes cannot report in-frame errors (e.g. billing not enabled),
 * so probe the same key with a 1x1 Static Maps image: Google answers a refused
 * key with a non-image error body, which fires the image error handler.
 * Result is cached for the session.
 */
export function probeMapsKey(): Promise<boolean> {
  if (keyProbe) return keyProbe;
  keyProbe = new Promise<boolean>((resolve) => {
    if (typeof Image === "undefined") {
      resolve(true);
      return;
    }
    const img = new Image();
    const timer = window.setTimeout(() => resolve(false), MAP_LOAD_TIMEOUT_MS);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    const params = new URLSearchParams({
      size: "1x1",
      center: "0,0",
      zoom: "1",
      key: GOOGLE_MAPS_API_KEY,
    });
    img.src = `https://maps.googleapis.com/maps/api/staticmap?${params.toString()}`;
  });
  return keyProbe;
}
