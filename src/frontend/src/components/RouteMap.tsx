import {
  MAP_LOAD_TIMEOUT_MS,
  buildDirectionsUrl,
  buildEmbedDirectionsUrl,
  buildFallbackEmbedUrl,
  probeMapsKey,
} from "@/lib/maps";
import { cn } from "@/lib/utils";
import { ArrowUpRight, MapPin, Route } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

export type RouteMapSize = "large" | "compact";

const SIZE_CLASSES: Record<RouteMapSize, string> = {
  large: "h-[300px] sm:h-[420px] lg:h-[500px]",
  compact: "h-[200px] sm:h-[240px]",
};

export interface RouteMapProps {
  origin: string;
  destination: string;
  size?: RouteMapSize;
  className?: string;
  /** Skip the keyed Embed API and show the keyless Google Maps view directly. */
  forceFallback?: boolean;
  /** Show the floating "Open in Google Maps" pill (default true). */
  showOpenButton?: boolean;
  /** Optional content for the top-left overlay pill. */
  overlayLabel?: ReactNode;
}

export function RouteMap({
  origin,
  destination,
  size = "large",
  className,
  forceFallback = false,
  showOpenButton = true,
  overlayLabel,
}: RouteMapProps) {
  const route = { origin, destination };
  const keyedSrc = buildEmbedDirectionsUrl(route);
  const fallbackSrc = buildFallbackEmbedUrl(route);

  const [keyRefused, setKeyRefused] = useState(false);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const usingFallback = forceFallback || keyRefused || failedSrc === keyedSrc;
  const src = usingFallback ? fallbackSrc : keyedSrc;
  const loaded = loadedSrc === src;

  useEffect(() => {
    if (forceFallback) return;
    let active = true;
    void probeMapsKey().then((ok) => {
      if (active && !ok) setKeyRefused(true);
    });
    return () => {
      active = false;
    };
  }, [forceFallback]);

  useEffect(() => {
    if (usingFallback || loaded) return;
    const timer = window.setTimeout(
      () => setFailedSrc(keyedSrc),
      MAP_LOAD_TIMEOUT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [usingFallback, loaded, keyedSrc]);

  const title = `Route map from ${origin.trim()} to ${destination.trim()}`;

  return (
    <div
      className={cn(
        "map-frame w-full animate-map-reveal motion-reduce:animate-none",
        SIZE_CLASSES[size],
        className,
      )}
      data-ocid="route_map.frame"
      data-map-source={usingFallback ? "fallback" : "embed"}
    >
      <iframe
        key={src}
        src={src}
        title={title}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        onLoad={() => setLoadedSrc(src)}
        onError={() => {
          if (!usingFallback) setFailedSrc(keyedSrc);
        }}
        className={cn(
          "transition-opacity duration-500 ease-out",
          loaded ? "opacity-100" : "opacity-0",
        )}
      />

      <div
        aria-hidden={loaded}
        className={cn(
          "map-placeholder pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-500 ease-out",
          loaded ? "opacity-0" : "opacity-100",
        )}
        data-ocid="route_map.placeholder"
      >
        {!loaded && (
          <span className="map-overlay-pill flex items-center gap-2 text-muted-foreground">
            <Route className="h-4 w-4 text-primary" aria-hidden="true" />
            <span aria-live="polite">Loading route…</span>
          </span>
        )}
      </div>

      {overlayLabel && (
        <div className="map-overlay-pill absolute left-4 top-4 max-w-[calc(100%-2rem)] truncate font-medium text-foreground">
          {overlayLabel}
        </div>
      )}

      {showOpenButton && (
        <div className="absolute bottom-4 right-4">
          <OpenInGoogleMapsButton
            origin={origin}
            destination={destination}
            variant="overlay"
          />
        </div>
      )}
    </div>
  );
}

export interface OpenInGoogleMapsButtonProps {
  origin: string;
  destination: string;
  variant?: "overlay" | "outline";
  className?: string;
}

export function OpenInGoogleMapsButton({
  origin,
  destination,
  variant = "outline",
  className,
}: OpenInGoogleMapsButtonProps) {
  return (
    <a
      href={buildDirectionsUrl({ origin, destination })}
      target="_blank"
      rel="noopener noreferrer"
      data-ocid="route_map.open_button"
      className={cn(
        "focus-ring group inline-flex min-h-11 items-center gap-1.5 rounded-full text-sm font-medium text-foreground transition-all duration-200 ease-out hover:-translate-y-px active:translate-y-0 sm:min-h-9",
        variant === "overlay"
          ? "map-overlay-pill hover:shadow-md"
          : "border border-border bg-card px-4 py-2 hover:border-primary/40 hover:text-primary",
        className,
      )}
    >
      Open in Google Maps
      <ArrowUpRight
        className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
        aria-hidden="true"
      />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export interface RouteMapEmptyStateProps {
  size?: RouteMapSize;
  className?: string;
  message?: string;
}

export function RouteMapEmptyState({
  size = "compact",
  className,
  message = "Enter both an origin and a destination to preview your route.",
}: RouteMapEmptyStateProps) {
  return (
    <div
      className={cn(
        "map-frame map-grid flex w-full flex-col items-center justify-center gap-3 px-6 text-center",
        SIZE_CLASSES[size],
        className,
      )}
      data-ocid="route_map.empty_state"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card shadow-subtle">
        <MapPin className="h-5 w-5 text-primary" aria-hidden="true" />
      </span>
      <div className="space-y-1">
        <p className="font-display text-base font-semibold text-foreground">
          Where are you headed?
        </p>
        <p className="max-w-xs text-sm text-muted-foreground text-pretty">
          {message}
        </p>
      </div>
    </div>
  );
}
