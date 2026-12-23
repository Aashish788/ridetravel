import {
  driverInitials,
  driverLabel,
  formatDepartureDate,
  formatDepartureTime,
  formatPrice,
  formatSeatsLeft,
} from "@/lib/ride-format";
import type { RideView } from "@/lib/rides";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

interface RideCardProps {
  ride: RideView;
  /** 1-based list position for deterministic markers. */
  index: number;
  /** Extra content (status chips, actions) rendered below the link area. */
  children?: ReactNode;
  className?: string;
}

export function RideCard({ ride, index, children, className }: RideCardProps) {
  const soldOut = ride.seatsLeft === 0;
  return (
    <article
      data-ocid={`ride.item.${index}`}
      className={cn(
        "group relative flex flex-col rounded-3xl border border-border bg-card p-6 shadow-subtle transition-smooth md:p-7",
        "hover:-translate-y-0.5 hover:shadow-elevated focus-within:shadow-elevated",
        ride.cancelled && "opacity-70",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {formatDepartureDate(ride.departureAt)}
        </p>
        {ride.cancelled ? (
          <span className="rounded-full bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive">
            Cancelled
          </span>
        ) : (
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium tabular-nums",
              soldOut
                ? "bg-muted text-muted-foreground"
                : "bg-secondary text-secondary-foreground",
            )}
          >
            {formatSeatsLeft(ride.seatsLeft)}
          </span>
        )}
      </div>

      <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4">
        <div
          className="flex flex-col items-center pb-2 pt-1"
          aria-hidden="true"
        >
          <span className="size-2.5 rounded-full border-2 border-foreground" />
          <span className="my-1 w-px flex-1 bg-border" />
          <span className="size-2.5 rounded-full bg-primary" />
        </div>
        <div className="min-w-0 space-y-4">
          <div className="min-w-0">
            <p className="text-xs font-medium tabular-nums text-muted-foreground">
              {formatDepartureTime(ride.departureAt)}
            </p>
            <h3 className="truncate font-display text-xl font-semibold tracking-tight">
              <Link
                to="/rides/$rideId"
                params={{ rideId: ride.id.toString() }}
                data-ocid={`ride.link.${index}`}
                className="outline-none after:absolute after:inset-0 after:rounded-3xl after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-background"
              >
                {ride.origin}
              </Link>
            </h3>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Arrives</p>
            <p className="line-clamp-2 break-words font-display text-xl font-semibold leading-tight tracking-tight">
              {ride.destination}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-display text-sm font-semibold text-primary">
            {driverInitials(ride.publisher)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {driverLabel(ride.publisher)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <p className="font-display text-2xl font-semibold tracking-tight tabular-nums">
            {formatPrice(ride.pricePerSeat)}
            <span className="ml-1 font-body text-xs font-normal text-muted-foreground">
              / seat
            </span>
          </p>
          <ArrowUpRight
            aria-hidden="true"
            className="size-5 text-muted-foreground transition-smooth group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
          />
        </div>
      </div>

      {children && <div className="relative z-10 mt-5">{children}</div>}
    </article>
  );
}
