import { pillButtonClass } from "@/components/Layout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCancelRide,
  useMyPublishedRides,
  useMyRequestedTrips,
  useRespondToSeatRequest,
  useRideRequests,
  useWithdrawSeatRequest,
} from "@/hooks/use-rides";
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
import {
  RequestStatus,
  type RequestedTrip,
  type RideView,
  type SeatRequestView,
} from "@/lib/rides";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Compass,
  Inbox,
  Link2,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";

const STATUS_STYLE: Record<
  RequestStatus,
  { label: string; className: string }
> = {
  [RequestStatus.pending]: {
    label: "Pending",
    className: "bg-secondary text-secondary-foreground",
  },
  [RequestStatus.accepted]: {
    label: "Accepted",
    className: "bg-primary/10 text-primary",
  },
  [RequestStatus.declined]: {
    label: "Declined",
    className: "bg-muted text-muted-foreground",
  },
};

const ghostButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-medium transition-smooth hover:-translate-y-px hover:bg-muted hover:shadow-subtle active:translate-y-0 focus-ring disabled:pointer-events-none disabled:opacity-60";
const dangerButtonClass =
  "inline-flex min-h-9 items-center justify-center rounded-full px-3 text-xs font-medium text-destructive transition-smooth hover:bg-destructive/10 focus-ring disabled:pointer-events-none disabled:opacity-60";

function StatusBadge({ status }: { status: RequestStatus }) {
  const style = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        "rounded-full px-3 py-1 text-xs font-medium",
        style.className,
      )}
    >
      {style.label}
    </span>
  );
}

function IncomingRequests({ ride, index }: { ride: RideView; index: number }) {
  const incoming = useRideRequests(ride.id);
  const { data, isLoading, isError, error, refetch } = incoming;
  const respond = useRespondToSeatRequest();

  const handleRespond = (requestId: string, accept: boolean) =>
    respond.mutate(
      { requestId, accept },
      {
        onSuccess: () =>
          toast.success(accept ? "Seat confirmed." : "Request declined."),
        onError: (e) => toast.error(e.message),
      },
    );

  if (isLoading)
    return (
      <Skeleton
        data-ocid={`published.requests.loading_state.${index}`}
        className="h-14 rounded-2xl"
      />
    );
  if (isError)
    return (
      <div
        data-ocid={`published.requests.error_state.${index}`}
        className="flex items-center justify-between gap-3 rounded-2xl bg-destructive/5 px-4 py-3 text-sm text-destructive"
      >
        <span>{error.message}</span>
        <button
          type="button"
          data-ocid={`published.requests.retry_button.${index}`}
          className={dangerButtonClass}
          onClick={() => void refetch()}
        >
          Retry
        </button>
      </div>
    );
  const requests = data ?? [];
  if (requests.length === 0)
    return (
      <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
        No seat requests yet.
      </p>
    );

  const pendingId = respond.isPending
    ? respond.variables?.requestId
    : undefined;
  return (
    <ul
      data-ocid={`published.requests.list.${index}`}
      className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-background/60"
    >
      {requests.map((request, i) => {
        const busy = pendingId === request.id;
        const canAccept = !ride.cancelled && ride.seatsLeft > 0;
        return (
          <li
            key={request.id.toString()}
            data-ocid={`published.request.item.${index}.${i + 1}`}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="truncate font-mono text-sm">
                {shortUserId(request.requester)}
              </span>
              <StatusBadge status={request.status} />
            </div>
            {request.status === RequestStatus.pending &&
              !ride.cancelled &&
              new Date(ride.departureAt).getTime() > Date.now() && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    data-ocid={`published.request.decline_button.${index}.${i + 1}`}
                    className={ghostButtonClass}
                    disabled={busy}
                    onClick={() => handleRespond(request.id, false)}
                  >
                    <X className="size-4" aria-hidden="true" /> Decline
                  </button>
                  <button
                    type="button"
                    data-ocid={`published.request.confirm_button.${index}.${i + 1}`}
                    className={pillButtonClass}
                    disabled={busy || !canAccept}
                    title={canAccept ? undefined : "No seats left to give"}
                    onClick={() => handleRespond(request.id, true)}
                  >
                    <Check className="size-4" aria-hidden="true" />{" "}
                    {busy ? "Saving…" : "Accept"}
                  </button>
                </div>
              )}
          </li>
        );
      })}
      {incoming.hasNextPage && (
        <li className="p-3">
          <button
            type="button"
            className={pillButtonClass}
            disabled={incoming.isFetchingNextPage}
            onClick={() => void incoming.fetchNextPage()}
          >
            {incoming.isFetchingNextPage ? "Loading…" : "Load more"}
          </button>
        </li>
      )}
    </ul>
  );
}

function CancelRideButton({ ride, index }: { ride: RideView; index: number }) {
  const cancel = useCancelRide();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          data-ocid={`published.delete_button.${index}`}
          className={dangerButtonClass}
          disabled={cancel.isPending}
        >
          {cancel.isPending ? "Cancelling…" : "Cancel ride"}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent
        data-ocid="published.cancel.dialog"
        className="rounded-3xl"
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl tracking-tight">
            Cancel this ride?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {ride.origin} → {ride.destination},{" "}
            {formatDepartureFull(ride.departureAt)}. Passengers will see it as
            cancelled. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel
            data-ocid="published.cancel.cancel_button"
            className="rounded-full"
          >
            Keep ride
          </AlertDialogCancel>
          <AlertDialogAction
            data-ocid="published.cancel.confirm_button"
            className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() =>
              cancel.mutate(ride.id, {
                onSuccess: () => toast.success("Ride cancelled."),
                onError: (e) => toast.error(e.message),
              })
            }
          >
            Cancel ride
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function WithdrawButton({
  trip,
  index,
}: { trip: RequestedTrip; index: number }) {
  const withdraw = useWithdrawSeatRequest();
  return (
    <button
      type="button"
      data-ocid={`requested.withdraw_button.${index}`}
      className={dangerButtonClass}
      disabled={withdraw.isPending}
      onClick={() =>
        withdraw.mutate(trip.request.id, {
          onSuccess: () => toast.success("Request withdrawn."),
          onError: (e) => toast.error(e.message),
        })
      }
    >
      {withdraw.isPending ? "Withdrawing…" : "Withdraw request"}
    </button>
  );
}

function EmptyState({
  ocid,
  icon,
  title,
  body,
  to,
  cta,
}: {
  ocid: string;
  icon: ReactNode;
  title: string;
  body: string;
  to: "/" | "/publish";
  cta: string;
}) {
  return (
    <div
      data-ocid={ocid}
      className="flex flex-col items-center rounded-3xl border border-dashed border-border bg-card/60 px-6 py-16 text-center"
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </span>
      <h3 className="mt-5 font-display text-2xl font-semibold tracking-tight">
        {title}
      </h3>
      <p className="mt-2 max-w-sm text-muted-foreground">{body}</p>
      <Link
        to={to}
        data-ocid={`${ocid}.link`}
        className={cn(pillButtonClass, "mt-6")}
      >
        {cta}
      </Link>
    </div>
  );
}

function SectionShell({
  id,
  title,
  count,
  children,
}: { id: string; title: string; count?: number; children: ReactNode }) {
  return (
    <section
      data-ocid={`${id}.section`}
      aria-labelledby={`${id}-heading`}
      className="mt-10"
    >
      <div className="mb-8 flex items-baseline justify-between gap-4 border-b border-border pb-4">
        <h2
          id={`${id}-heading`}
          className="font-display text-3xl font-semibold tracking-tight md:text-4xl"
        >
          {title}
        </h2>
        {count !== undefined && (
          <span className="font-mono text-sm text-muted-foreground">
            {count}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

const skeletonIds = ["sk-1", "sk-2"];
function GridSkeleton({ ocid }: { ocid: string }) {
  return (
    <div data-ocid={ocid} className="grid items-start gap-4 md:grid-cols-2">
      {skeletonIds.map((id) => (
        <div
          key={id}
          className="rounded-[24px] border border-border/80 bg-card px-5 py-4 shadow-subtle md:px-6 md:py-5"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-3 w-32 rounded-full" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <div className="mt-3 flex items-center justify-between gap-4">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-44 rounded-lg" />
              <Skeleton className="h-3 w-28 rounded-full" />
            </div>
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-6 w-14 rounded-full" />
              <Skeleton className="size-8 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

const compactActionClass =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-smooth hover:-translate-y-px hover:bg-muted focus-ring disabled:pointer-events-none disabled:opacity-60";

function CopySharePill({ rideId }: { rideId: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    const url = `${window.location.origin}/rides/${rideId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Ride link copied to share.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy ride link.");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void onCopy()}
      className={compactActionClass}
    >
      {copied ? (
        <Check aria-hidden="true" className="size-3.5 text-primary" />
      ) : (
        <Link2 aria-hidden="true" className="size-3.5" />
      )}
      {copied ? "Copied" : "Share"}
    </button>
  );
}

function FoldableTripCard({
  ride,
  index,
  headerBadge,
  defaultOpen = false,
  children,
}: {
  ride: RideView;
  index: number;
  headerBadge?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const origin = splitPlaceLabel(ride.origin);
  const destination = splitPlaceLabel(ride.destination);
  const past = isPastRide(ride.departureAt);
  const panelId = `trip-panel-${index}`;
  const subtitle = [origin.secondary, destination.secondary]
    .filter(Boolean)
    .join(" · ");

  return (
    <article
      data-ocid={`ride.item.${index}`}
      className={cn(
        "overflow-hidden rounded-[24px] border bg-card transition-smooth",
        open
          ? "border-primary/25 shadow-elevated"
          : "border-border/90 shadow-subtle hover:border-primary/25 hover:shadow-elevated",
        ride.cancelled && "opacity-75",
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="group/fold flex w-full flex-col gap-3 px-5 py-4 text-left transition-colors hover:bg-muted/30 focus-ring md:px-6 md:py-5"
      >
        {/* Top micro-row: date/time + compact status pills */}
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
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
          <div className="flex shrink-0 items-center gap-1.5">
            {headerBadge}
            {ride.cancelled ? (
              <span className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-[11px] font-medium text-destructive">
                Cancelled
              </span>
            ) : past ? (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                Departed
              </span>
            ) : (
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums",
                  ride.seatsLeft === 0
                    ? "bg-muted text-muted-foreground"
                    : ride.seatsLeft === 1
                      ? "bg-primary/10 text-primary"
                      : "bg-secondary/80 text-secondary-foreground",
                )}
              >
                {formatSeatsLeft(ride.seatsLeft)}
              </span>
            )}
          </div>
        </div>

        {/* Compact route + fare + chevron */}
        <div className="flex w-full items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 items-center gap-1.5 font-display text-lg font-semibold leading-snug tracking-tight text-foreground md:text-[19px]">
              <span className="truncate">{origin.primary}</span>
              <ArrowRight
                aria-hidden="true"
                className="size-4 shrink-0 text-primary/70"
              />
              <span className="truncate">{destination.primary}</span>
            </p>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="font-display text-lg font-semibold tabular-nums tracking-tight text-foreground md:text-xl">
              {formatPrice(ride.pricePerSeat)}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "flex size-8 items-center justify-center rounded-full transition-smooth",
                open
                  ? "bg-primary/10 text-primary"
                  : "bg-muted/80 text-muted-foreground group-hover/fold:bg-muted group-hover/fold:text-foreground",
              )}
            >
              <ChevronDown
                className={cn(
                  "size-4 transition-transform duration-300 ease-out motion-reduce:transition-none",
                  open && "rotate-180",
                )}
              />
            </span>
          </div>
        </div>
      </button>

      {/* Smoothly unfolding pass interior */}
      <div
        id={panelId}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="mx-5 border-t border-border/80 pb-5 pt-4 md:mx-6 md:pb-6">
            {/* Compact aligned itinerary */}
            <div className="grid grid-cols-[12px_minmax(0,1fr)] gap-x-3.5 text-sm">
              <div
                className="flex flex-col items-center self-stretch"
                aria-hidden="true"
              >
                <span className="mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-foreground bg-card" />
                <span className="my-1 w-px flex-1 bg-border" />
              </div>
              <div className="min-w-0 pb-3">
                <p className="font-medium text-foreground">{origin.primary}</p>
                {origin.full !== origin.primary && (
                  <p className="mt-0.5 break-words text-xs text-muted-foreground">
                    {origin.full}
                  </p>
                )}
              </div>

              <div className="flex flex-col items-center" aria-hidden="true">
                <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary shadow-[0_0_0_3px_oklch(var(--primary)/0.14)]" />
              </div>
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {destination.primary}
                </p>
                {destination.full !== destination.primary && (
                  <p className="mt-0.5 break-words text-xs text-muted-foreground">
                    {destination.full}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-4 border-t border-border/70 pt-4">
              {children}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function ErrorBlock({
  ocid,
  message,
  onRetry,
}: { ocid: string; message: string; onRetry: () => void }) {
  return (
    <div
      data-ocid={ocid}
      className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-destructive/5 p-6 text-destructive"
    >
      <p>{message}</p>
      <button type="button" className={ghostButtonClass} onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

export default function TripsPage() {
  const published = useMyPublishedRides();
  const requested = useMyRequestedTrips();
  const [tab, setTab] = useState<"published" | "requested">("published");

  const pendingIncoming = (published.data ?? []).reduce(
    (sum, ride) => sum + (ride.requestCount > 0 ? ride.requestCount : 0),
    0,
  );
  const pendingOutgoing = (requested.data ?? []).filter(
    (trip) => trip.request.status === RequestStatus.pending,
  ).length;

  return (
    <div
      data-ocid="trips.page"
      className="mx-auto max-w-[1120px] px-5 py-16 md:px-8 md:py-16"
    >
      <header className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Dashboard
        </p>
        <h1 className="mt-3 font-display text-5xl font-bold tracking-tighter md:text-7xl">
          My trips
        </h1>
        <p className="mt-5 text-lg text-muted-foreground md:text-xl">
          Your published rides and seat requests, all in one place.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Trip views"
        className="mt-10 inline-flex rounded-full border border-border bg-muted/70 p-1"
      >
        {(
          [
            {
              id: "published",
              label: "Published",
              badge: pendingIncoming,
            },
            {
              id: "requested",
              label: "Requested",
              badge: pendingOutgoing,
            },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={cn(
                "relative inline-flex min-h-10 items-center gap-2 rounded-full px-5 text-sm font-medium transition-smooth focus-ring",
                active
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {active && (
                <motion.span
                  layoutId="trips-tab-pill"
                  transition={{ type: "spring", stiffness: 450, damping: 35 }}
                  className="absolute inset-0 rounded-full bg-card shadow-subtle"
                />
              )}
              <span className="relative z-10">{item.label}</span>
              {item.badge > 0 && (
                <span className="relative z-10 inline-flex min-w-5 items-center justify-center rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className={cn(tab !== "published" && "hidden")}>
        <SectionShell
          id="published"
          title="Rides you published"
          count={published.data?.length}
        >
          {published.isLoading ? (
            <GridSkeleton ocid="published.loading_state" />
          ) : published.isError ? (
            <ErrorBlock
              ocid="published.error_state"
              message="We couldn't load your rides."
              onRetry={() => void published.refetch()}
            />
          ) : !published.data?.length ? (
            <EmptyState
              ocid="published.empty_state"
              icon={<Plus className="size-6" />}
              title="No rides published yet"
              body="Heading somewhere with empty seats? Share them with travellers going your way."
              to="/publish"
              cta="Publish a ride"
            />
          ) : (
            <div className="grid items-start gap-4 md:grid-cols-2">
              {published.data.map((ride, i) => {
                const upcoming =
                  !ride.cancelled && !isPastRide(ride.departureAt);
                return (
                  <FoldableTripCard
                    key={ride.id.toString()}
                    ride={ride}
                    index={i + 1}
                    defaultOpen={ride.requestCount > 0}
                    headerBadge={
                      ride.requestCount > 0 && !ride.cancelled ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary tabular-nums">
                          {ride.requestCount}{" "}
                          {ride.requestCount === 1 ? "request" : "requests"}
                        </span>
                      ) : undefined
                    }
                  >
                    {/* Compact action bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to="/rides/$rideId"
                          params={{ rideId: ride.id.toString() }}
                          data-ocid={`ride.link.${i + 1}`}
                          className={compactActionClass}
                        >
                          View ride
                          <ArrowUpRight
                            aria-hidden="true"
                            className="size-3.5"
                          />
                        </Link>
                        {upcoming && (
                          <CopySharePill rideId={ride.id.toString()} />
                        )}
                      </div>
                      {upcoming && (
                        <div className="flex items-center gap-1">
                          <Link
                            to="/publish"
                            search={{ edit: ride.id.toString() }}
                            data-ocid={`published.edit_button.${i + 1}`}
                            className={compactActionClass}
                          >
                            <Pencil aria-hidden="true" className="size-3.5" />
                            Edit
                          </Link>
                          <CancelRideButton ride={ride} index={i + 1} />
                        </div>
                      )}
                    </div>

                    {/* Incoming requests */}
                    <div className="space-y-2.5">
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        <Inbox className="size-3.5" aria-hidden="true" />
                        Seat requests
                      </h4>
                      {ride.requestCount > 0 ? (
                        <IncomingRequests ride={ride} index={i + 1} />
                      ) : (
                        <p className="rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
                          {isPastRide(ride.departureAt)
                            ? "No seat requests were received."
                            : "No requests yet — share the link to fill seats."}
                        </p>
                      )}
                    </div>
                  </FoldableTripCard>
                );
              })}
              {published.hasNextPage && (
                <button
                  type="button"
                  className={pillButtonClass}
                  disabled={published.isFetchingNextPage}
                  onClick={() => void published.fetchNextPage()}
                >
                  {published.isFetchingNextPage ? "Loading…" : "Load more"}
                </button>
              )}
            </div>
          )}
        </SectionShell>
      </div>

      <div className={cn(tab !== "requested" && "hidden")}>
        <SectionShell
          id="requested"
          title="Trips you requested"
          count={requested.data?.length}
        >
          {requested.isLoading ? (
            <GridSkeleton ocid="requested.loading_state" />
          ) : requested.isError ? (
            <ErrorBlock
              ocid="requested.error_state"
              message="We couldn't load your requests."
              onRetry={() => void requested.refetch()}
            />
          ) : !requested.data?.length ? (
            <EmptyState
              ocid="requested.empty_state"
              icon={<Compass className="size-6" />}
              title="No trips requested yet"
              body="Find a ride heading your way and request a seat in seconds."
              to="/"
              cta="Browse rides"
            />
          ) : (
            <div className="grid items-start gap-4 md:grid-cols-2">
              {requested.data.map((trip, i) => (
                <FoldableTripCard
                  key={trip.request.id.toString()}
                  ride={trip.ride}
                  index={100 + i + 1}
                  headerBadge={<StatusBadge status={trip.request.status} />}
                >
                  <div
                    data-ocid={`requested.item.${i + 1}`}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-display text-xs font-semibold text-primary">
                        {driverInitials(trip.ride.publisher)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-foreground">
                          {driverLabel(trip.ride.publisher)}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {formatPrice(trip.ride.pricePerSeat)} / seat
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to="/rides/$rideId"
                        params={{ rideId: trip.ride.id.toString() }}
                        data-ocid={`ride.link.${100 + i + 1}`}
                        className={compactActionClass}
                      >
                        View ride
                        <ArrowUpRight aria-hidden="true" className="size-3.5" />
                      </Link>
                      {trip.request.status === RequestStatus.pending &&
                        !trip.ride.cancelled && (
                          <WithdrawButton trip={trip} index={i + 1} />
                        )}
                    </div>
                  </div>
                </FoldableTripCard>
              ))}
              {requested.hasNextPage && (
                <button
                  type="button"
                  className={pillButtonClass}
                  disabled={requested.isFetchingNextPage}
                  onClick={() => void requested.fetchNextPage()}
                >
                  {requested.isFetchingNextPage ? "Loading…" : "Load more"}
                </button>
              )}
            </div>
          )}
        </SectionShell>
      </div>
    </div>
  );
}
