import { useAuth } from "@/components/Auth";
import { pillButtonClass } from "@/components/Layout";
import { RouteMap, RouteMapEmptyState } from "@/components/RouteMap";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyRequest, useRequestSeat, useRide } from "@/hooks/use-rides";
import { hasRoute } from "@/lib/maps";
import {
  driverInitials,
  driverLabel,
  formatDepartureFull,
  formatPrice,
  formatSeatsLeft,
  shortUserId,
} from "@/lib/ride-format";
import { RequestStatus, type RideView, parseRideId } from "@/lib/rides";
import { cn } from "@/lib/utils";
import { Link, useParams } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPinOff,
  Navigation,
  Users,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

const panelClass =
  "rounded-3xl border border-border bg-card p-6 shadow-subtle md:p-8";
const backLinkClass =
  "inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-muted-foreground transition-smooth hover:bg-muted hover:text-foreground focus-ring";

function Notice({
  ocid,
  tone,
  title,
  body,
}: {
  ocid: string;
  tone: "success" | "muted" | "error";
  title: string;
  body?: string;
}) {
  const Icon = tone === "success" ? CheckCircle2 : Clock;
  return (
    <div
      data-ocid={ocid}
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-3 rounded-2xl p-4 text-sm",
        tone === "success" && "bg-primary/10 text-foreground",
        tone === "muted" && "bg-muted text-foreground",
        tone === "error" && "bg-destructive/10 text-destructive",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "success" && "text-primary",
        )}
      />
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        {body && <p className="mt-1 text-muted-foreground">{body}</p>}
      </div>
    </div>
  );
}

const STATUS_COPY: Record<RequestStatus, { title: string; body: string }> = {
  [RequestStatus.pending]: {
    title: "Your request is pending",
    body: "The driver will confirm or decline. Track it in My trips.",
  },
  [RequestStatus.accepted]: {
    title: "You're confirmed on this ride",
    body: "Your seat is reserved. See the details in My trips.",
  },
  [RequestStatus.declined]: {
    title: "The driver declined your request",
    body: "Browse other rides heading the same way.",
  },
};

function SignedInRequest({ ride }: { ride: RideView }) {
  const {
    data: existing,
    isPending: tripsLoading,
    isError,
  } = useMyRequest(ride.id);
  const requestSeat = useRequestSeat();
  if (isError)
    return (
      <Notice
        ocid="ride_detail.request.error_state"
        tone="error"
        title="Couldn’t check your request. Refresh to try again."
      />
    );

  if (tripsLoading) {
    return (
      <Skeleton
        data-ocid="ride_detail.request.loading_state"
        className="h-12 w-full rounded-full"
      />
    );
  }
  if (existing) {
    const copy = STATUS_COPY[existing.status];
    return (
      <Notice
        ocid="ride_detail.request.success_state"
        tone={existing.status === RequestStatus.declined ? "muted" : "success"}
        title={copy.title}
        body={copy.body}
      />
    );
  }
  if (ride.seatsLeft === 0) {
    return (
      <Notice
        ocid="ride_detail.request.full_state"
        tone="muted"
        title="No seats remain"
        body="This ride is fully booked. Try another departure."
      />
    );
  }
  return (
    <div className="space-y-3">
      <button
        type="button"
        data-ocid="ride_detail.request.primary_button"
        className={cn(pillButtonClass, "min-h-12 w-full text-base")}
        disabled={requestSeat.isPending}
        onClick={() => requestSeat.mutate(ride.id)}
      >
        {requestSeat.isPending ? "Sending request…" : "Request a seat"}
      </button>
      {requestSeat.isError && (
        <Notice
          ocid="ride_detail.request.error_state"
          tone="error"
          title={requestSeat.error.message}
        />
      )}
    </div>
  );
}

function RequestPanel({ ride }: { ride: RideView }) {
  const { user, login } = useAuth();
  if (new Date(ride.departureAt).getTime() <= Date.now())
    return (
      <Notice
        tone="muted"
        ocid="ride_detail.departed"
        title="This ride has departed"
      />
    );
  if (user?.id === ride.publisher) {
    return (
      <Notice
        ocid="ride_detail.request.own_ride_state"
        tone="muted"
        title="This is your ride"
        body="Manage incoming seat requests from My trips."
      />
    );
  }
  if (user) return <SignedInRequest ride={ride} />;
  return (
    <div data-ocid="ride_detail.sign_in.panel" className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Sign in to request a seat. It only takes a moment.
      </p>
      <button
        type="button"
        data-ocid="ride_detail.sign_in.primary_button"
        className={cn(pillButtonClass, "min-h-12 w-full text-base")}
        onClick={() => login()}
      >
        Sign in to request a seat
      </button>
    </div>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
}: { icon: typeof Users; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {label}
        </p>
        <p className="mt-1 break-words font-medium">{value}</p>
      </div>
    </div>
  );
}

function RideDetail({ ride }: { ride: RideView }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px] lg:gap-12"
    >
      <div className="min-w-0 space-y-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Ride
          </p>
          <h1 className="mt-3 break-words font-display text-4xl font-bold tracking-tighter md:text-6xl">
            {ride.origin}
            <span className="text-muted-foreground"> to </span>
            {ride.destination}
          </h1>
        </header>
        <div data-ocid="ride_detail.map.section">
          {hasRoute(ride) ? (
            <RouteMap
              origin={ride.origin}
              destination={ride.destination}
              size="large"
              className="shadow-elevated"
              overlayLabel={
                <span className="flex items-center gap-2">
                  <Navigation
                    aria-hidden="true"
                    className="size-3.5 text-primary"
                  />
                  Driving route
                </span>
              }
            />
          ) : (
            <RouteMapEmptyState
              size="large"
              message="The route for this ride isn't available on the map."
            />
          )}
        </div>
        <section
          data-ocid="ride_detail.route.section"
          aria-label="Route"
          className={panelClass}
        >
          <div className="grid grid-cols-[auto_1fr] gap-x-5">
            <div className="flex flex-col items-center pt-2" aria-hidden="true">
              <span className="size-3 rounded-full border-2 border-foreground" />
              <span className="my-1.5 w-px flex-1 bg-border" />
              <span className="size-3 rounded-full bg-primary" />
            </div>
            <div className="min-w-0 space-y-8">
              <div>
                <p className="text-xs text-muted-foreground">Departs from</p>
                <p className="break-words font-display text-2xl font-semibold tracking-tight">
                  {ride.origin}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Arrives at</p>
                <p className="break-words font-display text-2xl font-semibold tracking-tight">
                  {ride.destination}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-8 grid gap-6 border-t border-border pt-6 sm:grid-cols-2">
            <Fact
              icon={CalendarClock}
              label="Departure"
              value={formatDepartureFull(ride.departureAt)}
            />
            <Fact
              icon={Users}
              label="Seats"
              value={`${formatSeatsLeft(ride.seatsLeft)} of ${ride.seatsOffered.toString()}`}
            />
          </div>
        </section>
        {ride.notes && (
          <section
            data-ocid="ride_detail.notes.section"
            aria-label="Driver notes"
            className={panelClass}
          >
            <h2 className="font-display text-lg font-semibold tracking-tight">
              Notes from the driver
            </h2>
            <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-muted-foreground">
              {ride.notes}
            </p>
          </section>
        )}
      </div>
      <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
        <div
          data-ocid="ride_detail.booking.panel"
          className={cn(panelClass, "shadow-elevated")}
        >
          <p className="font-display text-5xl font-bold tracking-tighter">
            {formatPrice(ride.pricePerSeat)}
            <span className="ml-2 font-body text-sm font-normal text-muted-foreground">
              per seat
            </span>
          </p>
          <p className="mt-2 font-mono text-sm text-muted-foreground">
            {formatSeatsLeft(ride.seatsLeft)}
          </p>
          <div className="mt-6">
            <RequestPanel ride={ride} />
          </div>
        </div>
        <div
          data-ocid="ride_detail.driver.panel"
          className={cn(panelClass, "flex items-center gap-4")}
        >
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-muted font-display text-lg font-semibold">
            {driverInitials(ride.publisher)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold">
              {driverLabel(ride.publisher)}
            </p>
            <p className="truncate font-mono text-xs text-muted-foreground">
              {shortUserId(ride.publisher)}
            </p>
          </div>
        </div>
      </aside>
    </motion.div>
  );
}

export default function RideDetailPage() {
  const { rideId } = useParams({ from: "/rides/$rideId" });
  const id = parseRideId(rideId);
  const { data: ride, isPending, isError, refetch } = useRide(id);
  const loading = id !== null && isPending;

  return (
    <section
      data-ocid="ride_detail.page"
      className="mx-auto max-w-[1120px] px-5 py-12 md:px-8 md:py-14"
    >
      <Link to="/" data-ocid="ride_detail.back.link" className={backLinkClass}>
        <ArrowLeft aria-hidden="true" className="size-4" /> All rides
      </Link>
      {isError ? (
        <button
          type="button"
          className={pillButtonClass}
          onClick={() => void refetch()}
        >
          Couldn’t load ride. Try again
        </button>
      ) : loading ? (
        <div
          data-ocid="ride_detail.loading_state"
          className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px] lg:gap-12"
        >
          <div className="space-y-8">
            <Skeleton className="h-16 w-3/4 rounded-2xl" />
            <Skeleton className="h-80 w-full rounded-3xl" />
          </div>
          <Skeleton className="h-72 w-full rounded-3xl" />
        </div>
      ) : ride && !ride.cancelled ? (
        <RideDetail ride={ride} />
      ) : (
        <div
          data-ocid="ride_detail.empty_state"
          className="mx-auto flex max-w-lg flex-col items-center py-24 text-center"
        >
          <span className="flex size-16 items-center justify-center rounded-full bg-muted">
            <MapPinOff
              aria-hidden="true"
              className="size-7 text-muted-foreground"
            />
          </span>
          <h1 className="mt-6 font-display text-3xl font-bold tracking-tighter md:text-4xl">
            {ride?.cancelled ? "This ride was cancelled" : "Ride not found"}
          </h1>
          <p className="mt-3 text-muted-foreground">
            {ride?.cancelled
              ? "The driver cancelled this trip. There are plenty of other rides heading your way."
              : "This ride doesn't exist or is no longer available."}
          </p>
          <Link
            to="/"
            data-ocid="ride_detail.empty_state.primary_button"
            className={cn(pillButtonClass, "mt-8 min-h-12 px-6")}
          >
            Browse rides
          </Link>
        </div>
      )}
    </section>
  );
}
