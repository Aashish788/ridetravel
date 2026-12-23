import { pillButtonClass } from "@/components/Layout";
import { RideCard } from "@/components/RideCard";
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
import { formatDepartureFull, shortUserId } from "@/lib/ride-format";
import {
  RequestStatus,
  type RequestedTrip,
  type RideView,
  type SeatRequestView,
} from "@/lib/rides";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { Check, Compass, Inbox, Pencil, Plus, X } from "lucide-react";
import type { ReactNode } from "react";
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
  "inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-medium text-destructive transition-smooth hover:bg-destructive/10 focus-ring disabled:pointer-events-none disabled:opacity-60";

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
      className="mt-20"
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
    <div data-ocid={ocid} className="grid gap-6 md:grid-cols-2">
      {skeletonIds.map((id) => (
        <Skeleton key={id} className="h-80 rounded-3xl" />
      ))}
    </div>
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
          <div className="grid gap-6 md:grid-cols-2">
            {published.data.map((ride, i) => (
              <RideCard key={ride.id.toString()} ride={ride} index={i + 1}>
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="flex items-center gap-2 text-sm font-semibold">
                      <Inbox
                        className="size-4 text-muted-foreground"
                        aria-hidden="true"
                      />{" "}
                      Seat requests
                    </h4>
                    {!ride.cancelled &&
                      new Date(ride.departureAt).getTime() > Date.now() && (
                        <div className="flex items-center gap-1">
                          <Link
                            to="/publish"
                            search={{ edit: ride.id.toString() }}
                            data-ocid={`published.edit_button.${i + 1}`}
                            className={ghostButtonClass}
                          >
                            <Pencil className="size-4" aria-hidden="true" />{" "}
                            Edit
                          </Link>
                          <CancelRideButton ride={ride} index={i + 1} />
                        </div>
                      )}
                  </div>
                  {ride.requestCount > 0 ? (
                    <IncomingRequests ride={ride} index={i + 1} />
                  ) : (
                    <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
                      No seat requests yet.
                    </p>
                  )}
                </div>
              </RideCard>
            ))}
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
          <div className="grid gap-6 md:grid-cols-2">
            {requested.data.map((trip, i) => (
              <RideCard
                key={trip.request.id.toString()}
                ride={trip.ride}
                index={100 + i + 1}
              >
                <div
                  data-ocid={`requested.item.${i + 1}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted/60 px-4 py-3"
                >
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Your request</span>
                    <StatusBadge status={trip.request.status} />
                  </div>
                  {trip.request.status === RequestStatus.pending &&
                    !trip.ride.cancelled && (
                      <WithdrawButton trip={trip} index={i + 1} />
                    )}
                </div>
              </RideCard>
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
  );
}
