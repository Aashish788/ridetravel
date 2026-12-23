import { pillButtonClass } from "@/components/Layout";
import { LocationAutocomplete } from "@/components/LocationAutocomplete";
import { RideCard } from "@/components/RideCard";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type RadiusKm,
  type RideSearch,
  useSearchRides,
} from "@/hooks/use-rides";
import { dateToTimestamp } from "@/lib/ride-format";
import { cn } from "@/lib/utils";

import {
  ArrowLeftRight,
  CalendarDays,
  Clock,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
} from "lucide-react";
import { type FormEvent, type ReactNode, useMemo, useState } from "react";

const RADIUS_OPTIONS: RadiusKm[] = [5, 15, 30, 50];
const DEFAULT_RADIUS: RadiusKm = 15;
const EMPTY_SEARCH: RideSearch = {
  origin: "",
  destination: "",
  date: null,
  radiusKm: DEFAULT_RADIUS,
  flexibleTime: true,
};
const SKELETON_IDS = Array.from({ length: 6 }, (_, i) => `ride-skeleton-${i}`);
const RECENT_SEARCHES_KEY = "pool.recent_searches.v1";

type SortMode = "best" | "soonest" | "price" | "seats";
type StoredRoute = { origin: string; destination: string };

const POPULAR_CORRIDORS: StoredRoute[] = [
  { origin: "Delhi", destination: "Noida" },
  { origin: "Gurgaon", destination: "Delhi" },
  { origin: "Noida", destination: "Agra" },
];

function loadRecentSearches(): StoredRoute[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is StoredRoute =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as StoredRoute).origin === "string" &&
          typeof (item as StoredRoute).destination === "string",
      )
      .slice(0, 3);
  } catch {
    return [];
  }
}

function saveRecentSearch(route: StoredRoute): StoredRoute[] {
  const existing = loadRecentSearches().filter(
    (item) =>
      !(
        item.origin.toLowerCase() === route.origin.toLowerCase() &&
        item.destination.toLowerCase() === route.destination.toLowerCase()
      ),
  );
  const next = [route, ...existing].slice(0, 3);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

function RideCardSkeleton() {
  return (
    <div className="flex flex-col rounded-3xl border border-border bg-card p-6 shadow-subtle md:p-7">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-3.5 w-24 rounded-full" />
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <div className="mt-5 grid grid-cols-[auto_1fr] gap-x-4">
        <div className="flex flex-col items-center pb-2 pt-1">
          <Skeleton className="size-2.5 rounded-full" />
          <Skeleton className="my-1 h-10 w-px" />
          <Skeleton className="size-2.5 rounded-full" />
        </div>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-12 rounded-full" />
            <Skeleton className="h-6 w-3/4 rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14 rounded-full" />
            <Skeleton className="h-6 w-2/3 rounded-lg" />
          </div>
        </div>
      </div>
      <div className="mt-6 flex items-center justify-between gap-2 border-t border-border pt-5">
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-4 w-24 rounded-full" />
        </div>
        <Skeleton className="h-7 w-20 rounded-full" />
      </div>
    </div>
  );
}

const fieldClass =
  "w-full min-w-0 bg-transparent text-base md:text-sm font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground";
const locationInputClass =
  "font-medium md:text-sm placeholder:font-normal placeholder:text-muted-foreground";
const segmentClass =
  "flex min-w-0 flex-1 items-center gap-2 rounded-full px-3 py-2 md:py-1.5 transition-smooth hover:bg-muted/70 focus-within:bg-muted/70";

/** "YYYY-MM-DD" → start of that local day as a backend timestamp. */
function dayStartTimestamp(value: string): string | null {
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return null;
  return dateToTimestamp(new Date(y, m - 1, d));
}

function SearchSegment({
  id,
  label,
  icon,
  children,
}: {
  id: string;
  label: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={segmentClass}>
      <span className="text-muted-foreground" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <label
          htmlFor={id}
          className="block text-[10px] font-semibold uppercase leading-3 tracking-[0.13em] text-muted-foreground"
        >
          {label}
        </label>
        {children}
      </div>
    </div>
  );
}

function EmptyState({
  ocid,
  icon,
  title,
  body,
  action,
}: {
  ocid: string;
  icon: ReactNode;
  title: string;
  body: string;
  action: ReactNode;
}) {
  return (
    <div
      data-ocid={ocid}
      className="mx-auto flex max-w-lg flex-col items-center rounded-[2rem] border border-border bg-card px-8 py-16 text-center shadow-subtle"
    >
      <span className="flex size-16 items-center justify-center rounded-full bg-secondary text-primary">
        {icon}
      </span>
      <h2 className="mt-6 text-3xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-3 text-pretty text-muted-foreground">{body}</p>
      <div className="mt-8">{action}</div>
    </div>
  );
}

export default function BrowsePage() {
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [day, setDay] = useState("");
  const [radiusKm, setRadiusKm] = useState<RadiusKm>(DEFAULT_RADIUS);
  const [flexibleTime, setFlexibleTime] = useState(true);
  const [search, setSearch] = useState<RideSearch>(EMPTY_SEARCH);
  const [swapped, setSwapped] = useState(false);
  const [recent, setRecent] = useState<StoredRoute[]>(() =>
    loadRecentSearches(),
  );
  const [sortMode, setSortMode] = useState<SortMode>("best");
  const [availableOnly, setAvailableOnly] = useState(false);

  const results = useSearchRides(search);
  const { data: rides = [], isPending: isLoading, isError, refetch } = results;
  const filtered = !!search.origin && !!search.destination;
  const [validation, setValidation] = useState("");

  const visibleRides = useMemo(() => {
    const list = availableOnly ? rides.filter((r) => r.seatsLeft > 0) : rides;
    const copy = [...list];
    if (sortMode === "price") {
      copy.sort((a, b) => a.pricePerSeat - b.pricePerSeat);
    } else if (sortMode === "seats") {
      copy.sort((a, b) => b.seatsLeft - a.seatsLeft);
    } else if (sortMode === "soonest") {
      copy.sort(
        (a, b) =>
          new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime(),
      );
    } else {
      copy.sort((a, b) => {
        const sa = a.match?.matchScore ?? 999;
        const sb = b.match?.matchScore ?? 999;
        if (sa !== sb) return sa - sb;
        return (
          new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime()
        );
      });
    }
    return copy;
  }, [rides, sortMode, availableOnly]);

  function runSearch(
    nextOrigin: string,
    nextDestination: string,
    nextRadius: RadiusKm = radiusKm,
    nextFlexible: boolean = flexibleTime,
  ) {
    const o = nextOrigin.trim();
    const d = nextDestination.trim();
    if (o.length < 2 || d.length < 2 || o.toLowerCase() === d.toLowerCase()) {
      setSearch(EMPTY_SEARCH);
      setValidation("Enter a different pickup and drop location to search.");
      return;
    }
    setValidation("");
    setOrigin(o);
    setDestination(d);
    setRadiusKm(nextRadius);
    setFlexibleTime(nextFlexible);
    setRecent(saveRecentSearch({ origin: o, destination: d }));
    setSearch({
      origin: o,
      destination: d,
      date: day ? dayStartTimestamp(day) : null,
      radiusKm: nextRadius,
      flexibleTime: nextFlexible,
    });
  }

  function handleRadiusChange(nextRadius: RadiusKm) {
    setRadiusKm(nextRadius);
    if (filtered) {
      setSearch((prev) => ({ ...prev, radiusKm: nextRadius }));
    }
  }

  function handleFlexibleToggle() {
    const next = !flexibleTime;
    setFlexibleTime(next);
    if (filtered) {
      setSearch((prev) => ({ ...prev, flexibleTime: next }));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runSearch(origin, destination);
  }

  function handleSwap() {
    setOrigin(destination);
    setDestination(origin);
    setSwapped((s) => !s);
  }

  function resetSearch() {
    setOrigin("");
    setDestination("");
    setDay("");
    setValidation("");
    setAvailableOnly(false);
    setSortMode("best");
    setRadiusKm(DEFAULT_RADIUS);
    setFlexibleTime(true);
    setSearch(EMPTY_SEARCH);
  }

  return (
    <div data-ocid="browse.page">
      <section className="relative overflow-hidden bg-gradient-subtle">
        <div className="mx-auto max-w-[1120px] px-5 pb-10 pt-14 text-center md:px-8 md:pb-14 md:pt-20">
          <h1 className="mx-auto max-w-4xl text-[clamp(2rem,10.5vw,4.75rem)] font-semibold leading-[1.04] tracking-[-0.055em]">
            Travel together.
            <span className="block text-primary">Arrive lighter.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-md text-balance text-base leading-relaxed text-muted-foreground md:text-lg">
            Find a ride or share your spare seats with people going your way.
          </p>

          <form
            onSubmit={handleSubmit}
            aria-label="Search rides"
            data-ocid="search.panel"
            className="mx-auto mt-8 flex max-w-[640px] flex-col gap-1 rounded-[2rem] border border-border bg-card p-1.5 text-left shadow-[0_6px_20px_rgba(42,38,31,0.07),0_1px_3px_rgba(42,38,31,0.04)] md:flex-row md:items-center md:rounded-full"
          >
            <SearchSegment
              id="search-origin"
              label="From"
              icon={<MapPin className="size-4" />}
            >
              <LocationAutocomplete
                id="search-origin"
                data-ocid="search.origin.search_input"
                variant="pill"
                inputClassName={locationInputClass}
                placeholder="Leaving from"
                value={origin}
                onChange={setOrigin}
              />
            </SearchSegment>
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap pickup and drop locations"
              data-ocid="search.swap_button"
              className="mx-auto my-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-smooth hover:border-primary/30 hover:bg-muted hover:text-primary focus-ring md:mx-0 md:my-0"
            >
              <ArrowLeftRight
                aria-hidden="true"
                className={cn(
                  "size-3.5 transition-transform duration-300 motion-reduce:transition-none",
                  swapped && "rotate-180",
                )}
              />
            </button>
            <SearchSegment
              id="search-destination"
              label="To"
              icon={<Navigation className="size-4" />}
            >
              <LocationAutocomplete
                id="search-destination"
                data-ocid="search.destination.search_input"
                variant="pill"
                inputClassName={locationInputClass}
                placeholder="Going to"
                value={destination}
                onChange={setDestination}
              />
            </SearchSegment>
            <span
              className="mx-0.5 hidden h-6 w-px bg-border md:block"
              aria-hidden="true"
            />
            <SearchSegment
              id="search-date"
              label="Date"
              icon={<CalendarDays className="size-4" />}
            >
              <input
                id="search-date"
                type="date"
                data-ocid="search.date.input"
                className={cn(
                  fieldClass,
                  "[&::-webkit-calendar-picker-indicator]:opacity-50",
                  !day && "text-muted-foreground",
                )}
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </SearchSegment>
            <button
              type="submit"
              data-ocid="search.submit_button"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-smooth hover:-translate-y-px hover:shadow-elevated active:translate-y-0 focus-ring"
            >
              <Search className="size-4" aria-hidden="true" />
              Search
            </button>
          </form>
          {validation && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {validation}
            </p>
          )}
          <div className="mx-auto mt-5 flex max-w-[680px] flex-wrap items-center justify-center gap-2">
            {(recent.length > 0 ? recent : POPULAR_CORRIDORS).map((route) => {
              const isRecent = recent.length > 0;
              return (
                <button
                  key={`${route.origin}-${route.destination}`}
                  type="button"
                  onClick={() => runSearch(route.origin, route.destination)}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-card/80 px-3.5 py-1 text-xs font-medium text-muted-foreground shadow-subtle transition-smooth hover:-translate-y-px hover:border-primary/30 hover:bg-card hover:text-foreground focus-ring"
                >
                  {isRecent && (
                    <Clock
                      className="size-3 text-primary/70"
                      aria-hidden="true"
                    />
                  )}
                  <span>{route.origin}</span>
                  <span aria-hidden="true" className="text-border">
                    →
                  </span>
                  <span>{route.destination}</span>
                </button>
              );
            })}
          </div>
          <div className="mx-auto mt-3 flex flex-wrap items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <span className="mr-1">Radius:</span>
            {RADIUS_OPTIONS.map((km) => (
              <button
                key={km}
                type="button"
                aria-pressed={radiusKm === km}
                onClick={() => handleRadiusChange(km)}
                className={cn(
                  "rounded-full px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums transition-smooth focus-ring",
                  radiusKm === km
                    ? "bg-primary/12 text-primary ring-1 ring-inset ring-primary/25"
                    : "bg-card/70 text-muted-foreground ring-1 ring-inset ring-border hover:bg-card hover:text-foreground",
                )}
              >
                {km} km
              </button>
            ))}
            {day && (
              <button
                type="button"
                aria-pressed={flexibleTime}
                onClick={handleFlexibleToggle}
                className={cn(
                  "ml-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-smooth focus-ring",
                  flexibleTime
                    ? "bg-primary/12 text-primary ring-1 ring-inset ring-primary/25"
                    : "bg-card/70 text-muted-foreground ring-1 ring-inset ring-border hover:bg-card hover:text-foreground",
                )}
              >
                ±12h flexible
              </button>
            )}
          </div>
          <p className="mt-2.5 text-xs text-muted-foreground">
            Matches nearby pickups, drops, and along-the-route stops within{" "}
            {search.radiusKm || radiusKm} km.
          </p>
        </div>
      </section>

      {filtered && (
        <section
          aria-labelledby="rides-heading"
          className={cn(
            "mx-auto px-5 pb-20 pt-6 md:px-8 md:pt-8",
            visibleRides.length < 2 ? "max-w-[704px]" : "max-w-[1120px]",
          )}
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="rides-heading"
                className="text-2xl font-semibold tracking-tight md:text-3xl"
              >
                Matching rides
              </h2>
              <p
                className="mt-1 text-sm text-muted-foreground"
                aria-live="polite"
              >
                {isLoading
                  ? "Finding rides…"
                  : `${visibleRides.length} ${visibleRides.length === 1 ? "ride" : "rides"} within ${search.radiusKm} km${
                      sortMode === "best"
                        ? ", best match first"
                        : sortMode === "soonest"
                          ? ", soonest first"
                          : sortMode === "price"
                            ? ", lowest price first"
                            : ", most seats first"
                    }`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {rides.length > 0 && (
                <>
                  {(
                    [
                      ["best", "Best match"],
                      ["soonest", "Soonest"],
                      ["price", "Lowest price"],
                      ["seats", "Most seats"],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSortMode(mode)}
                      className={cn(
                        "inline-flex min-h-9 items-center rounded-full border px-3.5 text-xs font-medium transition-smooth focus-ring",
                        sortMode === mode
                          ? "border-primary/30 bg-primary/10 text-primary"
                          : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={availableOnly}
                    onClick={() => setAvailableOnly((v) => !v)}
                    className={cn(
                      "inline-flex min-h-9 items-center rounded-full border px-3.5 text-xs font-medium transition-smooth focus-ring",
                      availableOnly
                        ? "border-primary/30 bg-primary/10 text-primary"
                        : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    Available only
                  </button>
                </>
              )}
              {filtered && (
                <button
                  type="button"
                  data-ocid="search.reset.secondary_button"
                  onClick={resetSearch}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-medium transition-smooth hover:bg-muted focus-ring"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" /> Clear
                </button>
              )}
            </div>
          </div>

          {isLoading ? (
            <div
              data-ocid="browse.loading_state"
              className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
            >
              {SKELETON_IDS.map((id) => (
                <RideCardSkeleton key={id} />
              ))}
            </div>
          ) : isError ? (
            <EmptyState
              ocid="browse.error_state"
              icon={<RotateCcw className="size-7" />}
              title="Rides didn’t load"
              body="We couldn’t reach the ride board just now. Check your connection and try again."
              action={
                <button
                  type="button"
                  data-ocid="browse.retry_button"
                  className={pillButtonClass}
                  onClick={() => void refetch()}
                >
                  Try again
                </button>
              }
            />
          ) : visibleRides.length === 0 ? (
            <EmptyState
              ocid="browse.no_results.empty_state"
              icon={<Search className="size-7" />}
              title={
                availableOnly && rides.length > 0
                  ? "No open seats right now"
                  : `No rides within ${search.radiusKm} km`
              }
              body={
                availableOnly && rides.length > 0
                  ? "Show all matching rides to see waitlisted departures."
                  : search.radiusKm < 50
                    ? "Try expanding your search up to 50 km to catch nearby stops and along-the-route drivers."
                    : "Try a different day or nearby area."
              }
              action={
                availableOnly && rides.length > 0 ? (
                  <button
                    type="button"
                    className={pillButtonClass}
                    onClick={() => setAvailableOnly(false)}
                  >
                    Show all rides
                  </button>
                ) : search.radiusKm < 50 ? (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      className={pillButtonClass}
                      onClick={() => handleRadiusChange(50)}
                    >
                      Search within 50 km
                    </button>
                    <button
                      type="button"
                      data-ocid="browse.reset_button"
                      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-medium transition-smooth hover:bg-muted focus-ring"
                      onClick={resetSearch}
                    >
                      <RotateCcw className="size-4" aria-hidden="true" /> Reset
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-ocid="browse.reset_button"
                    className={pillButtonClass}
                    onClick={resetSearch}
                  >
                    <RotateCcw className="size-4" aria-hidden="true" /> Reset
                    search
                  </button>
                )
              }
            />
          ) : (
            <div
              data-ocid="browse.list"
              className={cn(
                "grid gap-6",
                visibleRides.length > 1 && "md:grid-cols-2",
                visibleRides.length > 2 && "lg:grid-cols-3",
              )}
            >
              {visibleRides.map((ride, i) => (
                <RideCard key={ride.id.toString()} ride={ride} index={i + 1} />
              ))}
              {results.hasNextPage && (
                <button
                  type="button"
                  className={pillButtonClass}
                  disabled={results.isFetchingNextPage}
                  onClick={() => void results.fetchNextPage()}
                >
                  {results.isFetchingNextPage ? "Loading…" : "Load more"}
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
