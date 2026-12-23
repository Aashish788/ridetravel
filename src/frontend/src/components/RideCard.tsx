import { type MatchMeta, formatMatchSummary } from "@/lib/geo";
import {
  driverInitials,
  driverLabel,
  formatDepartureDate,
  formatDepartureTime,
  formatPrice,
  formatSeatsLeft,
  isPastRide,
  splitPlaceLabel,
} from "@/lib/ride-format";
import type { RideView } from "@/lib/rides";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Route } from "lucide-react";
import type { ReactNode } from "react";

interface RideCardProps {
  ride: RideView & { match?: MatchMeta };
  /** 1-based list position for deterministic markers. */
  index: number;
  /** Extra content (status chips, actions) rendered below the link area. */
  children?: ReactNode;
  className?: string;
}

const SEAT_DOT_KEYS = ["s1", "s2", "s3", "s4", "s5", "s6"] as const;

export function RideCard({ ride, index, children, className }: RideCardProps) {
  const soldOut = ride.seatsLeft === 0;
  const past = isPastRide(ride.departureAt);
  const lastSeat = ride.seatsLeft === 1 && !ride.cancelled && !past;
  const origin = splitPlaceLabel(ride.origin);
  const destination = splitPlaceLabel(ride.destination);
  const seatDotsTotal = Math.min(Math.max(ride.seatsOffered, 1), 6);
  const seatDotsOpen = Math.min(Math.max(ride.seatsLeft, 0), seatDotsTotal);
  const matchSummary = formatMatchSummary(ride.match);

  return (
    <article
      data-ocid={`ride.item.${index}`}
      className={cn(
        "group relative flex h-full flex-col rounded-[28px] border border-border/90 bg-card p-6 shadow-subtle transition-smooth md:p-7",
        "hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-elevated focus-within:border-primary/30 focus-within:shadow-elevated",
        (ride.cancelled || past) && "bg-card/90",
        ride.cancelled && "opacity-70",
        className,
      )}
    >
      {/* Top schedule & availability bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className="font-semibold uppercase tracking-[0.14em] text-foreground/80">
            {formatDepartureDate(ride.departureAt)}
          </span>
          <span
            aria-hidden="true"
            className="size-1 shrink-0 rounded-full bg-border"
          />
          <span className="font-mono font-medium tabular-nums text-muted-foreground">
            {formatDepartureTime(ride.departureAt)}
          </span>
        </div>

        {ride.cancelled ? (
          <span className="shrink-0 rounded-full bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive">
            Cancelled
          </span>
        ) : past ? (
          <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
            Departed
          </span>
        ) : (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium tabular-nums",
              soldOut
                ? "bg-muted text-muted-foreground"
                : lastSeat
                  ? "bg-primary/10 text-primary ring-1 ring-inset ring-primary/20"
                  : "bg-secondary/80 text-secondary-foreground",
            )}
          >
            {lastSeat ? (
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-primary"
              />
            ) : (
              !soldOut && (
                <span
                  aria-hidden="true"
                  className="inline-flex items-center gap-0.5"
                >
                  {SEAT_DOT_KEYS.slice(0, seatDotsTotal).map((dotKey, idx) => (
                    <span
                      key={dotKey}
                      className={cn(
                        "size-1 rounded-full",
                        idx < seatDotsOpen
                          ? "bg-primary/80"
                          : "bg-foreground/15",
                      )}
                    />
                  ))}
                </span>
              )
            )}
            {formatSeatsLeft(ride.seatsLeft)}
          </span>
        )}
      </div>

      {/* Optically-aligned 2-row route timeline */}
      <div className="mt-6 grid grid-cols-[14px_minmax(0,1fr)] gap-x-4">
        {/* Origin marker + connector */}
        <div
          className="flex flex-col items-center self-stretch"
          aria-hidden="true"
        >
          <span className="mt-1.5 flex size-3 shrink-0 items-center justify-center rounded-full border-2 border-foreground bg-card" />
          <span className="my-1.5 w-px flex-1 bg-border" />
        </div>
        <div className="min-w-0 pb-5">
          <h3
            title={origin.full}
            className="truncate font-display text-[20px] font-semibold leading-snug tracking-tight text-foreground"
          >
            <Link
              to="/rides/$rideId"
              params={{ rideId: ride.id.toString() }}
              data-ocid={`ride.link.${index}`}
              className="outline-none after:absolute after:inset-0 after:rounded-[28px] after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-background"
            >
              {origin.primary}
            </Link>
          </h3>
          {origin.secondary && (
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {origin.secondary}
            </p>
          )}
        </div>

        {/* Destination marker */}
        <div className="flex flex-col items-center" aria-hidden="true">
          <span className="mt-1.5 size-3 shrink-0 rounded-full bg-primary shadow-[0_0_0_3px_oklch(var(--primary)/0.14)]" />
        </div>
        <div className="min-w-0">
          <p
            title={destination.full}
            className="truncate font-display text-[20px] font-semibold leading-snug tracking-tight text-foreground"
          >
            {destination.primary}
          </p>
          {destination.secondary && (
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {destination.secondary}
            </p>
          )}
        </div>
      </div>

      {/* Footer: Driver & Price */}
      {matchSummary && (
        <p className="mt-4 inline-flex w-fit max-w-full items-center gap-1.5 rounded-full bg-primary/8 px-3 py-1 font-mono text-[11px] font-medium text-primary tabular-nums">
          <Route aria-hidden="true" className="size-3 shrink-0" />
          <span className="truncate">{matchSummary}</span>
        </p>
      )}
      <div className="mt-6 flex items-center justify-between gap-3 border-t border-border/80 pt-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-display text-xs font-semibold text-primary ring-1 ring-inset ring-primary/15">
            {driverInitials(ride.publisher)}
          </span>
          <p className="truncate text-sm font-medium text-foreground/90">
            {driverLabel(ride.publisher)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <p className="font-display text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {formatPrice(ride.pricePerSeat)}
            {ride.pricePerSeat > 0 && (
              <span className="ml-1 font-body text-xs font-normal text-muted-foreground">
                / seat
              </span>
            )}
          </p>
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-full bg-muted/80 text-muted-foreground transition-smooth group-hover:bg-primary group-hover:text-primary-foreground"
          >
            <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:-translate-y-px group-hover:translate-x-px" />
          </span>
        </div>
      </div>

      {children && <div className="relative z-10 mt-5">{children}</div>}
    </article>
  );
}
