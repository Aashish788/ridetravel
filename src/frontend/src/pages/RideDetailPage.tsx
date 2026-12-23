import { useAuth } from "@/components/Auth";
import { pillButtonClass } from "@/components/Layout";
import { RouteMap, RouteMapEmptyState } from "@/components/RouteMap";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyRequest, useRequestSeat, useRide } from "@/hooks/use-rides";
import { hasRoute } from "@/lib/maps";
import {
  driverInitials,
  driverLabel,
  formatDepartureDate,
  formatDepartureFull,
  formatDepartureTime,
  formatPrice,
  formatSeatsLeft,
  isPastRide,
  shortUserId,
  splitPlaceLabel,
} from "@/lib/ride-format";
import { RequestStatus, type RideView, parseRideId } from "@/lib/rides";
import { cn } from "@/lib/utils";
import { Link, useParams } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Leaf,
  MapPinOff,
  Navigation,
  Pencil,
  Share2,
  Users,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";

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
  if (isPastRide(ride.departureAt))
    return (
      <Notice
        tone="muted"
        ocid="ride_detail.departed"
        title="This ride has departed"
        body="Browse upcoming departures heading along a similar route."
      />
    );
  if (user?.id === ride.publisher) {
    return (
      <div data-ocid="ride_detail.request.own_ride_state" className="space-y-3">
        <Notice
          ocid="ride_detail.request.own_ride_notice"
          tone="muted"
          title="This is your ride"
          body="Manage incoming seat requests or update details anytime."
        />
        <div className="flex gap-2">
          <Link
            to="/publish"
            search={{ edit: ride.id.toString() }}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-medium transition-smooth hover:bg-muted focus-ring"
          >
            <Pencil aria-hidden="true" className="size-3.5" /> Edit
          </Link>
          <Link
            to="/trips"
            className={cn(pillButtonClass, "min-h-11 flex-1 px-4")}
          >
            My trips
          </Link>
        </div>
      </div>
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

function CopyStopButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label} copied.`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy address.");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void onCopy()}
      aria-label={`Copy ${label.toLowerCase()}`}
      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border/80 bg-background text-muted-foreground transition-smooth hover:border-primary/30 hover:bg-muted hover:text-primary focus-ring"
    >
      {copied ? (
        <Check aria-hidden="true" className="size-3.5 text-primary" />
      ) : (
        <Copy aria-hidden="true" className="size-3.5" />
      )}
    </button>
  );
}

const SEAT_METER_KEYS = [
  "m1",
  "m2",
  "m3",
  "m4",
  "m5",
  "m6",
  "m7",
  "m8",
] as const;

function SeatMeter({
  seatsLeft,
  seatsOffered,
}: { seatsLeft: number; seatsOffered: number }) {
  const total = Math.min(Math.max(seatsOffered, 1), 8);
  const open = Math.min(Math.max(seatsLeft, 0), total);
  return (
    <div
      className="flex items-center gap-1.5"
      aria-label={`${seatsLeft} of ${seatsOffered} seats available`}
    >
      {SEAT_METER_KEYS.slice(0, total).map((dotKey, idx) => (
        <span
          key={dotKey}
          className={cn(
            "h-1.5 w-4 rounded-full transition-colors",
            idx < open ? "bg-primary" : "bg-foreground/12",
          )}
        />
      ))}
    </div>
  );
}

function RideDetail({ ride }: { ride: RideView }) {
  const reduce = useReducedMotion();
  const { user } = useAuth();
  const origin = splitPlaceLabel(ride.origin);
  const destination = splitPlaceLabel(ride.destination);
  const past = isPastRide(ride.departureAt);
  const isOwner = user?.id === ride.publisher;
  const [linkCopied, setLinkCopied] = useState(false);

  async function handleShare() {
    const url = window.location.href;
    const text = `${origin.primary} → ${destination.primary} · ${formatDepartureFull(ride.departureAt)} · ${formatPrice(ride.pricePerSeat)}/seat`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Pool ride: ${origin.primary} to ${destination.primary}`,
          text,
          url,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back silently to copy
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      toast.success("Ride link copied to clipboard.");
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy link.");
    }
  }

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10"
    >
      <div className="min-w-0 space-y-6 md:space-y-8">
        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium",
                past
                  ? "bg-muted text-muted-foreground"
                  : ride.seatsLeft === 0
                    ? "bg-muted text-muted-foreground"
                    : "bg-primary/10 text-primary",
              )}
            >
              {past ? "Departed" : formatSeatsLeft(ride.seatsLeft)}
            </span>
            <span className="rounded-full bg-card px-3 py-1 font-mono text-xs text-muted-foreground ring-1 ring-inset ring-border">
              {formatDepartureDate(ride.departureAt)} ·{" "}
              {formatDepartureTime(ride.departureAt)}
            </span>
            {isOwner && (
              <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                Your ride
              </span>
            )}
          </div>

          <h1 className="text-balance font-display text-4xl font-bold leading-[1.06] tracking-tighter md:text-5xl">
            <span>{origin.primary}</span>
            <ArrowRight
              aria-hidden="true"
              className="mx-2.5 inline-block size-7 -translate-y-0.5 text-primary/70 md:mx-3 md:size-8"
            />
            <span>{destination.primary}</span>
          </h1>

          {(origin.secondary || destination.secondary) && (
            <p className="text-base text-muted-foreground md:text-lg">
              {[origin.secondary, destination.secondary]
                .filter(Boolean)
                .join("  ·  ")}
            </p>
          )}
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
                    className="size-3.5 shrink-0 text-primary"
                  />
                  <span className="truncate">
                    {origin.primary} → {destination.primary}
                  </span>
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

        {/* Ticket-grade Route Itinerary */}
        <section
          data-ocid="ride_detail.route.section"
          aria-label="Route"
          className={panelClass}
        >
          <p className="mb-6 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Itinerary
          </p>

          <div className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-5">
            {/* Origin */}
            <div
              className="flex flex-col items-center self-stretch"
              aria-hidden="true"
            >
              <span className="mt-1.5 size-3.5 shrink-0 rounded-full border-2 border-foreground bg-card" />
              <span className="my-2 w-px flex-1 bg-border" />
            </div>
            <div className="flex min-w-0 items-start justify-between gap-4 pb-8">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">
                  Pickup · {formatDepartureTime(ride.departureAt)}
                </p>
                <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-foreground">
                  {origin.primary}
                </p>
                {origin.full !== origin.primary && (
                  <p className="mt-1 break-words text-sm leading-relaxed text-muted-foreground">
                    {origin.full}
                  </p>
                )}
              </div>
              <CopyStopButton value={origin.full} label="Pickup address" />
            </div>

            {/* Destination */}
            <div className="flex flex-col items-center" aria-hidden="true">
              <span className="mt-1.5 size-3.5 shrink-0 rounded-full bg-primary shadow-[0_0_0_4px_oklch(var(--primary)/0.14)]" />
            </div>
            <div className="flex min-w-0 items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">
                  Drop-off
                </p>
                <p className="mt-1 font-display text-2xl font-semibold tracking-tight text-foreground">
                  {destination.primary}
                </p>
                {destination.full !== destination.primary && (
                  <p className="mt-1 break-words text-sm leading-relaxed text-muted-foreground">
                    {destination.full}
                  </p>
                )}
              </div>
              <CopyStopButton
                value={destination.full}
                label="Drop-off address"
              />
            </div>
          </div>

          <div className="mt-8 grid gap-6 border-t border-border/80 pt-6 sm:grid-cols-2">
            <Fact
              icon={CalendarClock}
              label="Departure"
              value={formatDepartureFull(ride.departureAt)}
            />
            <Fact
              icon={Users}
              label="Seats"
              value={`${ride.seatsLeft} of ${ride.seatsOffered} open`}
            />
          </div>
        </section>

        {ride.notes && (
          <section
            data-ocid="ride_detail.notes.section"
            aria-label="Driver notes"
            className={panelClass}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Notes from the driver
            </p>
            <p className="mt-3 whitespace-pre-line break-words text-base leading-relaxed text-foreground/85">
              {ride.notes}
            </p>
          </section>
        )}
      </div>

      <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <div
          data-ocid="ride_detail.booking.panel"
          className={cn(panelClass, "shadow-elevated")}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-5xl font-bold tracking-tighter tabular-nums">
                {formatPrice(ride.pricePerSeat)}
                {ride.pricePerSeat > 0 && (
                  <span className="ml-2 font-body text-sm font-normal text-muted-foreground">
                    per seat
                  </span>
                )}
              </p>
              <div className="mt-3 flex flex-col gap-2">
                {!past && (
                  <SeatMeter
                    seatsLeft={ride.seatsLeft}
                    seatsOffered={ride.seatsOffered}
                  />
                )}
                <p className="text-xs font-medium text-muted-foreground">
                  {past
                    ? "Trip departed"
                    : `${formatSeatsLeft(ride.seatsLeft)} of ${ride.seatsOffered}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label="Share this ride"
              data-ocid="ride_detail.share_button"
              className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-smooth hover:border-primary/30 hover:bg-muted hover:text-primary focus-ring"
            >
              {linkCopied ? (
                <Check aria-hidden="true" className="size-4 text-primary" />
              ) : (
                <Share2 aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>

          <dl className="mt-6 space-y-2.5 border-t border-border/80 pt-5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Date</dt>
              <dd className="font-medium text-foreground">
                {formatDepartureDate(ride.departureAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">Time</dt>
              <dd className="font-mono text-xs font-medium tabular-nums text-foreground">
                {formatDepartureTime(ride.departureAt)}
              </dd>
            </div>
          </dl>

          <div className="mt-6">
            <RequestPanel ride={ride} />
          </div>

          <p className="mt-5 flex items-center gap-2 border-t border-border/80 pt-4 text-xs text-muted-foreground">
            <Leaf
              aria-hidden="true"
              className="size-3.5 shrink-0 text-primary"
            />
            Sharing this ride cuts solo car emissions along the route.
          </p>
        </div>

        <div
          data-ocid="ride_detail.driver.panel"
          className={cn(panelClass, "flex items-center gap-4 p-5 md:p-6")}
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 font-display text-base font-semibold text-primary ring-1 ring-inset ring-primary/15">
            {driverInitials(ride.publisher)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-base font-semibold">
              {isOwner ? "You (Host)" : driverLabel(ride.publisher)}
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
