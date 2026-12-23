import { GOOGLE_MAPS_API_KEY } from "./maps";

/** How long the Maps JavaScript API / Places library may take to load or answer. */
export const PLACES_LOAD_TIMEOUT_MS = 8000;

/** Maximum suggestions shown in the dropdown. */
export const MAX_PLACE_SUGGESTIONS = 6;

export interface TextRange {
  start: number;
  end: number;
}

export interface PlaceSuggestion {
  placeId: string;
  /** Primary name, e.g. "Sector 52". */
  mainText: string;
  /** Context, e.g. "Noida, Uttar Pradesh, India". */
  secondaryText: string;
  /** Full readable place name used to fill the input. */
  fullText: string;
  /** Ranges of mainText that match the typed input. */
  mainTextMatches: TextRange[];
}

export type PlaceSuggestionsResult =
  | { status: "ok"; suggestions: PlaceSuggestion[] }
  | { status: "unavailable" };

/** Opaque Places API (New) AutocompleteSessionToken. */
export interface PlacesSessionToken {
  readonly __placesSessionToken?: never;
}

/* ---- Minimal local types for the Places API (New) surface we use ---- */

interface GStringRange {
  startOffset: number;
  endOffset: number;
}

interface GFormattableText {
  text: string;
  matches: GStringRange[];
}

interface GPlacePrediction {
  placeId: string;
  text: GFormattableText;
  mainText: GFormattableText | null;
  secondaryText: GFormattableText | null;
}

interface GAutocompleteSuggestion {
  placePrediction: GPlacePrediction | null;
}

interface GAutocompleteRequest {
  input: string;
  sessionToken?: PlacesSessionToken;
  includedRegionCodes?: string[];
  region?: string;
  language?: string;
}

interface GPlacesLibrary {
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions(
      request: GAutocompleteRequest,
    ): Promise<{ suggestions: GAutocompleteSuggestion[] }>;
  };
  AutocompleteSessionToken: new () => PlacesSessionToken;
}

interface GMapsNamespace {
  importLibrary?: (name: string) => Promise<unknown>;
}

declare global {
  interface Window {
    google?: { maps?: GMapsNamespace };
    gm_authFailure?: () => void;
    __caffeinePlacesReady?: () => void;
  }
}

let libraryPromise: Promise<GPlacesLibrary | null> | null = null;
/** Latched once the key is refused or a call errors: stay quiet for the session. */
let unavailable = false;

function withTimeout<T>(promise: Promise<T>): Promise<T | null> {
  return new Promise<T | null>((resolve) => {
    const timer = window.setTimeout(
      () => resolve(null),
      PLACES_LOAD_TIMEOUT_MS,
    );
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      () => {
        window.clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

function injectMapsScript(): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (window.google?.maps?.importLibrary) {
      resolve(true);
      return;
    }
    window.__caffeinePlacesReady = () => resolve(true);
    const previousAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      unavailable = true;
      previousAuthFailure?.();
    };
    const params = new URLSearchParams({
      key: GOOGLE_MAPS_API_KEY,
      v: "weekly",
      libraries: "places",
      loading: "async",
      region: "IN",
      language: "en",
      callback: "__caffeinePlacesReady",
    });
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    script.async = true;
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

/** Loads the Maps JavaScript API with the Places library once per session. */
function loadPlacesLibrary(): Promise<GPlacesLibrary | null> {
  if (libraryPromise) return libraryPromise;
  libraryPromise = (async () => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return null;
    }
    const loaded = await withTimeout(injectMapsScript());
    const importLibrary = window.google?.maps?.importLibrary;
    if (!loaded || !importLibrary) return null;
    const lib = (await withTimeout(
      importLibrary("places"),
    )) as GPlacesLibrary | null;
    if (
      !lib?.AutocompleteSuggestion?.fetchAutocompleteSuggestions ||
      !lib.AutocompleteSessionToken
    ) {
      return null;
    }
    return lib;
  })();
  return libraryPromise;
}

/** Starts a new autocomplete session; null when Places is unavailable. */
export async function createPlacesSessionToken(): Promise<PlacesSessionToken | null> {
  if (unavailable) return null;
  const lib = await loadPlacesLibrary();
  if (!lib) return null;
  try {
    return new lib.AutocompleteSessionToken();
  } catch {
    return null;
  }
}

function toRanges(matches: GStringRange[] | undefined): TextRange[] {
  return (matches ?? [])
    .map((m) => ({ start: m.startOffset ?? 0, end: m.endOffset ?? 0 }))
    .filter((r) => r.end > r.start);
}

function toSuggestion(prediction: GPlacePrediction): PlaceSuggestion {
  const fullText = prediction.text?.text ?? "";
  const main = prediction.mainText;
  return {
    placeId: prediction.placeId,
    mainText: main?.text ?? fullText,
    secondaryText: prediction.secondaryText?.text ?? "",
    fullText,
    mainTextMatches: toRanges(main ? main.matches : prediction.text?.matches),
  };
}

/**
 * Google Maps style place suggestions biased to India. Never throws: any load
 * failure or API error resolves to `{ status: "unavailable" }` so callers fall
 * back to free text.
 */
export async function fetchPlaceSuggestions(
  input: string,
  sessionToken: PlacesSessionToken | null,
): Promise<PlaceSuggestionsResult> {
  const query = input.trim();
  if (unavailable) return { status: "unavailable" };
  if (!query) return { status: "ok", suggestions: [] };
  const lib = await loadPlacesLibrary();
  if (!lib || unavailable) return { status: "unavailable" };
  try {
    const request: GAutocompleteRequest = {
      input: query,
      includedRegionCodes: ["in"],
      region: "in",
      language: "en",
    };
    if (sessionToken) request.sessionToken = sessionToken;
    const response = await withTimeout(
      lib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request),
    );
    if (!response) {
      unavailable = true;
      return { status: "unavailable" };
    }
    const suggestions = (response.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p): p is GPlacePrediction => !!p?.placeId && !!p.text?.text)
      .slice(0, MAX_PLACE_SUGGESTIONS)
      .map(toSuggestion);
    return { status: "ok", suggestions };
  } catch {
    unavailable = true;
    return { status: "unavailable" };
  }
}

type MapPoint = { lat(): number; lng(): number };
type RouteLibrary = {
  Route: {
    computeRoutes(options: object): Promise<{ routes: { path: MapPoint[] }[] }>;
  };
};
type GeocodingLibrary = {
  Geocoder: new () => {
    geocode(
      options: object,
    ): Promise<{ results: { geometry: { location: MapPoint } }[] }>;
  };
};

export async function geocodeAddress(
  address: string,
): Promise<[number, number] | null> {
  const query = address.trim();
  if (!query || unavailable) return null;
  try {
    await loadPlacesLibrary();
    const load = window.google?.maps?.importLibrary;
    if (!load) return null;
    const library = (await withTimeout(
      load("geocoding"),
    )) as GeocodingLibrary | null;
    if (!library) return null;
    const geocoder = new library.Geocoder();
    const result = await withTimeout(
      geocoder.geocode({ address: query, region: "IN" }),
    );
    const point = result?.results[0]?.geometry.location;
    return point ? [point.lng(), point.lat()] : null;
  } catch {
    return null;
  }
}

export async function locateRoute(
  origin: string,
  destination: string,
  driving = false,
) {
  try {
    await loadPlacesLibrary();
    const load = window.google?.maps?.importLibrary;
    if (!load) return undefined;
    if (driving) {
      const routes = (await withTimeout(load("routes"))) as RouteLibrary | null;
      const trip = await withTimeout(
        routes?.Route?.computeRoutes({
          origin,
          destination,
          travelMode: "DRIVING",
          fields: ["path"],
        }) ?? Promise.resolve(null),
      ).catch(() => null);
      const path = trip?.routes[0]?.path;
      if (path && path.length > 1 && path.length <= 10000)
        return path.map((point) => [point.lng(), point.lat()]);
    }
    const library = (await withTimeout(
      load("geocoding"),
    )) as GeocodingLibrary | null;
    if (!library) return undefined;
    const geocoder = new library.Geocoder();
    const points = await Promise.all(
      [origin, destination].map(async (address) => {
        const result = await withTimeout(
          geocoder.geocode({ address, region: "IN" }),
        );
        const point = result?.results[0]?.geometry.location;
        return point ? [point.lng(), point.lat()] : undefined;
      }),
    );
    if (points[0] && points[1]) return [points[0], points[1]];
  } catch {
    return undefined;
  }
}
