import { pillButtonClass } from "@/components/Layout";
import { LocationAutocomplete } from "@/components/LocationAutocomplete";
import { RideCard } from "@/components/RideCard";
import { Skeleton } from "@/components/ui/skeleton";
import { type RideSearch, useSearchRides } from "@/hooks/use-rides";
import { dateToTimestamp } from "@/lib/ride-format";
import { cn } from "@/lib/utils";

import {
  CalendarDays,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
} from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";

const EMPTY_SEARCH: RideSearch = { origin: "", destination: "", date: null };
const SKELETON_IDS = Array.from({ length: 6 }, (_, i) => `ride-skeleton-${i}`);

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
  const [search, setSearch] = useState<RideSearch>(EMPTY_SEARCH);

  const results = useSearchRides(search);
  const { data: rides = [], isPending: isLoading, isError, refetch } = results;
  const filtered = !!search.origin && !!search.destination;
  const [validation, setValidation] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      origin.trim().length < 2 ||
      destination.trim().length < 2 ||
      origin.trim().toLowerCase() === destination.trim().toLowerCase()
    ) {
      setSearch(EMPTY_SEARCH);
      setValidation("Enter a different pickup and drop location to search.");
      return;
    }
    setValidation("");
    setSearch({
      origin: origin.trim(),
      destination: destination.trim(),
      date: day ? dayStartTimestamp(day) : null,
    });
  }

  function resetSearch() {
    setOrigin("");
    setDestination("");
    setDay("");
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
            <span
              className="mx-0.5 hidden h-6 w-px bg-border md:block"
              aria-hidden="true"
            />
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
          <p className="mt-4 text-sm text-muted-foreground">
            Search within 2 km of both stops where map data is available.
          </p>
        </div>
      </section>

      {filtered && (
        <section
          aria-labelledby="rides-heading"
          className={cn(
            "mx-auto px-5 pb-20 pt-6 md:px-8 md:pt-8",
            rides.length < 2 ? "max-w-[704px]" : "max-w-[1120px]",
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
                  : `${rides.length} ${rides.length === 1 ? "ride" : "rides"}, soonest first`}
              </p>
            </div>
            {filtered && (
              <button
                type="button"
                data-ocid="search.reset.secondary_button"
                onClick={resetSearch}
                className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium transition-smooth hover:bg-muted focus-ring"
              >
                <RotateCcw className="size-4" aria-hidden="true" /> Clear search
              </button>
            )}
          </div>

          {isLoading ? (
            <div
              data-ocid="browse.loading_state"
              className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
            >
              {SKELETON_IDS.map((id) => (
                <Skeleton key={id} className="h-[300px] rounded-3xl" />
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
          ) : rides.length === 0 ? (
            <EmptyState
              ocid="browse.no_results.empty_state"
              icon={<Search className="size-7" />}
              title="No rides match"
              body="Try nearby stops or a different day."
              action={
                <button
                  type="button"
                  data-ocid="browse.reset_button"
                  className={pillButtonClass}
                  onClick={resetSearch}
                >
                  <RotateCcw className="size-4" aria-hidden="true" /> Reset
                  search
                </button>
              }
            />
          ) : (
            <div
              data-ocid="browse.list"
              className={cn(
                "grid gap-6",
                rides.length > 1 && "md:grid-cols-2",
                rides.length > 2 && "lg:grid-cols-3",
              )}
            >
              {rides.map((ride, i) => (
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
