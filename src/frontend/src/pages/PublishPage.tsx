import { useAuth } from "@/components/Auth";
import { pillButtonClass } from "@/components/Layout";
import { LocationAutocomplete } from "@/components/LocationAutocomplete";
import { RouteMap, RouteMapEmptyState } from "@/components/RouteMap";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useEditRide, usePublishRide, useRide } from "@/hooks/use-rides";
import { hasRoute } from "@/lib/maps";
import {
  dateToTimestamp,
  formatDepartureFull,
  formatPrice,
  timestampToDate,
} from "@/lib/ride-format";
import { type RideInput, type RideView, parseRideId } from "@/lib/rides";
import { cn } from "@/lib/utils";
import { Link, useRouterState } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Navigation,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

const PREVIEW_DEBOUNCE_MS = 700;

function RoutePreview({
  origin,
  destination,
  flushKey,
}: {
  origin: string;
  destination: string;
  /** Changes when a suggestion is chosen, so the preview updates without the debounce. */
  flushKey: number;
}) {
  const [settled, setSettled] = useState({ origin, destination });
  const flushedRef = useRef(flushKey);

  useEffect(() => {
    const next = { origin: origin.trim(), destination: destination.trim() };
    if (flushedRef.current !== flushKey) {
      flushedRef.current = flushKey;
      setSettled(next);
      return;
    }
    const timer = window.setTimeout(
      () => setSettled(next),
      PREVIEW_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [origin, destination, flushKey]);

  const ready = hasRoute({ origin, destination }) && hasRoute(settled);

  return (
    <div
      data-ocid="publish.route_preview.panel"
      aria-live="polite"
      className="md:col-span-2"
    >
      {ready ? (
        <RouteMap
          key={`${settled.origin}|${settled.destination}`}
          origin={settled.origin}
          destination={settled.destination}
          size="compact"
          overlayLabel={`${settled.origin} → ${settled.destination}`}
        />
      ) : (
        <RouteMapEmptyState size="compact" />
      )}
    </div>
  );
}

type Field = "origin" | "destination" | "date" | "time" | "seats" | "price";
type Errors = Partial<Record<Field, string>>;

const fieldClass =
  "h-12 rounded-xl border-input bg-background px-4 text-base shadow-none transition-smooth hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-0 aria-[invalid=true]:border-destructive";
const locationInputClass =
  "h-12 bg-background pl-4 shadow-none transition-smooth hover:border-foreground/30 md:text-base";
const surfaceClass =
  "rounded-3xl border border-border bg-card p-6 shadow-subtle md:p-10";
const secondaryLinkClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-border bg-background px-5 text-sm font-medium transition-smooth hover:bg-muted focus-ring";

function readEditId(search: Record<string, unknown>) {
  return parseRideId(search.edit);
}

function FieldShell({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
      </Label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          data-ocid={`publish.${id}.field_error`}
          className="text-sm text-destructive"
        >
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function RideForm({
  ride,
  onDone,
}: {
  ride: RideView | null;
  onDone: (ride: RideView, edited: boolean) => void;
}) {
  const departure = ride ? timestampToDate(ride.departureAt) : null;
  const [origin, setOrigin] = useState(ride?.origin ?? "");
  const [destination, setDestination] = useState(ride?.destination ?? "");
  const [date, setDate] = useState(
    departure ? format(departure, "yyyy-MM-dd") : "",
  );
  const [time, setTime] = useState(departure ? format(departure, "HH:mm") : "");
  const [seats, setSeats] = useState(ride ? ride.seatsOffered.toString() : "3");
  const [price, setPrice] = useState(ride ? ride.pricePerSeat.toString() : "");
  const [notes, setNotes] = useState(ride?.notes ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [previewFlush, setPreviewFlush] = useState(0);
  const [initialRevision] = useState(ride?.revision ?? 1);
  const publish = usePublishRide();
  const edit = useEditRide();
  const mutation = ride ? edit : publish;

  function validate(): { errors: Errors; departureAt: Date | null } {
    const next: Errors = {};
    if (!origin.trim()) next.origin = "Enter where you are leaving from.";
    if (!destination.trim()) next.destination = "Enter where you are heading.";
    if (origin.trim().length > 240)
      next.origin = "Shorten the pickup location to 240 characters.";
    if (destination.trim().length > 240)
      next.destination = "Shorten the destination to 240 characters.";
    if (!date) next.date = "Choose a departure date.";
    if (!time) next.time = "Choose a departure time.";
    const departureAt = date && time ? new Date(`${date}T${time}`) : null;
    if (departureAt && departureAt.getTime() <= Date.now())
      next.time = "Departure must be in the future.";
    if (!/^\d+$/.test(seats) || Number(seats) < 1 || Number(seats) > 8)
      next.seats = "Offer between 1 and 8 seats.";
    if (
      !/^\d+(?:\.\d{1,2})?$/.test(price.trim()) ||
      Number(price) > 21474836.47
    )
      next.price = "Enter a valid rupee fare with up to two decimal places.";
    return { errors: next, departureAt };
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validate();
    setErrors(result.errors);
    if (Object.keys(result.errors).length > 0 || !result.departureAt) return;
    const input: RideInput = {
      origin: origin.trim(),
      destination: destination.trim(),
      departureAt: dateToTimestamp(result.departureAt),
      seatsOffered: Number(seats),
      pricePerSeat: Number(price.trim()),
      notes: notes.trim() ? notes.trim() : undefined,
    };
    const onSuccess = (saved: RideView) => onDone(saved, !!ride);
    if (ride)
      edit.mutate(
        { id: ride.id, input, revision: initialRevision },
        { onSuccess },
      );
    else publish.mutate(input, { onSuccess });
  }

  const errorCount = Object.keys(errors).length;
  const invalid = (f: Field) => (errors[f] ? true : undefined);
  const describedBy = (f: Field) => (errors[f] ? `${f}-error` : undefined);

  const routeReady = origin.trim().length > 0 && destination.trim().length > 0;
  const scheduleReady =
    !!date && !!time && Number(seats) >= 1 && price.trim() !== "";
  const seatsNum = /^\d+$/.test(seats) ? Number(seats) : 0;
  const priceNum = /^\d+(?:\.\d{1,2})?$/.test(price.trim())
    ? Number(price.trim())
    : 0;
  const potentialTotal =
    seatsNum > 0 && priceNum > 0 ? seatsNum * priceNum : null;

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      data-ocid="publish.form"
      className={cn(surfaceClass, "flex flex-col gap-10")}
    >
      <ol
        aria-label="Publishing progress"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-6 text-xs font-medium"
      >
        {[
          { label: "1. Route", done: routeReady },
          { label: "2. Schedule & Pricing", done: scheduleReady },
          { label: "3. Review & Publish", done: routeReady && scheduleReady },
        ].map((step) => (
          <li
            key={step.label}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-smooth",
              step.done
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground",
            )}
          >
            {step.done && (
              <CheckCircle2 aria-hidden="true" className="size-3.5" />
            )}
            {step.label}
          </li>
        ))}
      </ol>
      {errorCount > 0 && (
        <div
          role="alert"
          data-ocid="publish.validation.error_state"
          className="flex items-start gap-3 rounded-2xl bg-destructive/10 px-5 py-4 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>
            {errorCount === 1
              ? "One detail needs your attention before publishing."
              : `${errorCount} details need your attention before publishing.`}
          </p>
        </div>
      )}

      <fieldset className="grid gap-6 md:grid-cols-2">
        <legend className="mb-5 flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
          <Navigation className="size-4 text-primary" /> Route
        </legend>
        <FieldShell id="origin" label="From" error={errors.origin}>
          <LocationAutocomplete
            variant="field"
            id="origin"
            data-ocid="publish.origin.input"
            placeholder="e.g. Sector 52, Noida"
            value={origin}
            onChange={setOrigin}
            onSelect={() => setPreviewFlush((n) => n + 1)}
            aria-invalid={invalid("origin")}
            aria-describedby={describedBy("origin")}
            inputClassName={locationInputClass}
          />
        </FieldShell>
        <FieldShell id="destination" label="To" error={errors.destination}>
          <LocationAutocomplete
            variant="field"
            id="destination"
            data-ocid="publish.destination.input"
            placeholder="e.g. Connaught Place, New Delhi"
            value={destination}
            onChange={setDestination}
            onSelect={() => setPreviewFlush((n) => n + 1)}
            aria-invalid={invalid("destination")}
            aria-describedby={describedBy("destination")}
            inputClassName={locationInputClass}
          />
        </FieldShell>
        <RoutePreview
          origin={origin}
          destination={destination}
          flushKey={previewFlush}
        />
      </fieldset>

      <fieldset className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="mb-5 flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
          <CalendarClock className="size-4 text-primary" /> Departure & seats
        </legend>
        <FieldShell id="date" label="Date" error={errors.date}>
          <Input
            id="date"
            type="date"
            data-ocid="publish.date.input"
            min={format(new Date(), "yyyy-MM-dd")}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={invalid("date")}
            aria-describedby={describedBy("date")}
            className={fieldClass}
          />
        </FieldShell>
        <FieldShell id="time" label="Time" error={errors.time}>
          <Input
            id="time"
            type="time"
            data-ocid="publish.time.input"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            aria-invalid={invalid("time")}
            aria-describedby={describedBy("time")}
            className={fieldClass}
          />
        </FieldShell>
        <FieldShell id="seats" label="Seats offered" error={errors.seats}>
          <Input
            id="seats"
            type="number"
            inputMode="numeric"
            min={1}
            max={8}
            step={1}
            data-ocid="publish.seats.input"
            value={seats}
            onChange={(e) => setSeats(e.target.value)}
            aria-invalid={invalid("seats")}
            aria-describedby={describedBy("seats")}
            className={fieldClass}
          />
        </FieldShell>
        <FieldShell
          id="price"
          label="Price per seat (₹)"
          error={errors.price}
          hint="Use 0 to offer free seats."
        >
          <Input
            id="price"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.01}
            placeholder="25"
            data-ocid="publish.price.input"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-invalid={invalid("price")}
            aria-describedby={describedBy("price")}
            className={fieldClass}
          />
        </FieldShell>
      </fieldset>

      <FieldShell
        id="notes"
        label="Notes for passengers (optional)"
        hint="Pickup spot, luggage space, stops along the way."
      >
        <Textarea
          id="notes"
          data-ocid="publish.notes.textarea"
          rows={4}
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Leaving from the Caltrain station, room for one suitcase each."
          className={cn(fieldClass, "h-auto min-h-28 py-3")}
        />
      </FieldShell>

      <div className="flex flex-col-reverse gap-4 border-t border-border pt-8 sm:flex-row sm:items-center sm:justify-between">
        {mutation.isError ? (
          <p
            role="alert"
            data-ocid="publish.submit.error_state"
            className="text-sm text-destructive"
          >
            {mutation.error.message}
          </p>
        ) : (
          <div className="space-y-1">
            {potentialTotal !== null && (
              <p className="font-mono text-sm font-medium text-foreground tabular-nums">
                Est. total if full: {formatPrice(potentialTotal)}
                <span className="ml-1.5 font-body text-xs font-normal text-muted-foreground">
                  ({seatsNum} × {formatPrice(priceNum)})
                </span>
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              {ride
                ? "Changes are visible to travellers right away."
                : "Your ride appears in browse results as soon as it is published."}
            </p>
          </div>
        )}
        <button
          type="submit"
          data-ocid="publish.submit_button"
          disabled={mutation.isPending}
          className={cn(pillButtonClass, "min-h-12 px-7 text-base")}
        >
          {mutation.isPending
            ? ride
              ? "Saving…"
              : "Publishing…"
            : ride
              ? "Save changes"
              : "Publish ride"}
        </button>
      </div>
    </form>
  );
}

function Confirmation({
  ride,
  edited,
  onReset,
}: {
  ride: RideView;
  edited: boolean;
  onReset: () => void;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={reduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduceMotion ? { duration: 0 } : { duration: 0.35, ease: "easeOut" }
      }
      data-ocid="publish.success_state"
      className={cn(surfaceClass, "flex flex-col items-start gap-6")}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <CheckCircle2 className="size-6" />
      </span>
      <div className="min-w-0">
        <h2 className="font-display text-3xl font-semibold tracking-tight">
          {edited ? "Your ride is updated." : "Your ride is live."}
        </h2>
        <p className="mt-2 text-muted-foreground">
          It now appears in browse results and in My trips.
        </p>
      </div>
      <div className="w-full overflow-hidden rounded-2xl border border-border bg-muted/50 p-5">
        <p className="flex min-w-0 items-center gap-2 font-display text-xl font-semibold tracking-tight">
          <MapPin className="size-4 shrink-0 text-primary" />
          <span className="truncate">
            {ride.origin} → {ride.destination}
          </span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/70 pt-3 font-mono text-xs text-muted-foreground tabular-nums">
          <span>{formatDepartureFull(ride.departureAt)}</span>
          <span>{ride.seatsOffered.toString()} seats</span>
          <span>{formatPrice(ride.pricePerSeat)} / seat</span>
          {ride.seatsOffered > 0 && ride.pricePerSeat > 0 && (
            <span className="text-primary">
              Up to {formatPrice(ride.seatsOffered * ride.pricePerSeat)} total
            </span>
          )}
        </div>
      </div>
      <div data-ocid="publish.confirmation.map_marker" className="w-full">
        {hasRoute(ride) ? (
          <RouteMap
            origin={ride.origin}
            destination={ride.destination}
            size="compact"
          />
        ) : (
          <RouteMapEmptyState size="compact" />
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <Link
          to="/rides/$rideId"
          params={{ rideId: ride.id.toString() }}
          data-ocid="publish.view_ride.link"
          className={pillButtonClass}
        >
          View ride <ArrowRight className="size-4" />
        </Link>
        <Link
          to="/trips"
          data-ocid="publish.trips.link"
          className={secondaryLinkClass}
        >
          Go to My trips
        </Link>
        {!edited && (
          <button
            type="button"
            data-ocid="publish.publish_another.secondary_button"
            onClick={onReset}
            className={secondaryLinkClass}
          >
            Publish another ride
          </button>
        )}
      </div>
    </motion.div>
  );
}

function EditNotice({ title, body }: { title: string; body: string }) {
  return (
    <div
      data-ocid="publish.edit.error_state"
      className={cn(surfaceClass, "flex flex-col items-start gap-4")}
    >
      <AlertCircle className="size-6 text-destructive" />
      <h2 className="font-display text-2xl font-semibold tracking-tight">
        {title}
      </h2>
      <p className="text-muted-foreground">{body}</p>
      <Link
        to="/publish"
        data-ocid="publish.new.link"
        className={pillButtonClass}
      >
        Publish a new ride
      </Link>
    </div>
  );
}

export default function PublishPage() {
  const search = useRouterState({
    select: (s) => s.location.search as Record<string, unknown>,
  });
  const editId = readEditId(search);
  const { user } = useAuth();
  const rideQuery = useRide(editId);
  const [done, setDone] = useState<{ ride: RideView; edited: boolean } | null>(
    null,
  );
  const [formKey, setFormKey] = useState(0);

  const ride = rideQuery.data ?? null;
  const isEditing = editId !== null;
  const ownsRide = ride && ride.publisher === user?.id;

  let body: ReactNode;
  if (done) {
    body = (
      <Confirmation
        ride={done.ride}
        edited={done.edited}
        onReset={() => {
          setDone(null);
          setFormKey((k) => k + 1);
        }}
      />
    );
  } else if (isEditing && (rideQuery.isLoading || rideQuery.isPending)) {
    body = (
      <div
        data-ocid="publish.loading_state"
        className={cn(surfaceClass, "space-y-6")}
      >
        {["a", "b", "c"].map((id) => (
          <Skeleton key={id} className="h-12 w-full rounded-xl" />
        ))}
      </div>
    );
  } else if (isEditing && !ride) {
    body = (
      <EditNotice
        title="We couldn't find that ride"
        body="It may have been removed. You can publish a new ride instead."
      />
    );
  } else if (isEditing && ride && (!ownsRide || ride.cancelled)) {
    body = (
      <EditNotice
        title={
          ride.cancelled ? "This ride was cancelled" : "This ride isn't yours"
        }
        body={
          ride.cancelled
            ? "Cancelled rides can no longer be edited."
            : "Only the driver who published a ride can edit it."
        }
      />
    );
  } else {
    body = (
      <RideForm
        key={ride ? `edit-${ride.id.toString()}` : `new-${formKey}`}
        ride={isEditing ? ride : null}
        onDone={(saved, edited) => setDone({ ride: saved, edited })}
      />
    );
  }

  return (
    <section
      data-ocid="publish.page"
      className="mx-auto max-w-3xl px-5 pb-24 pt-16 md:px-8 md:pt-16"
    >
      <header className="mb-12 text-center md:mb-16">
        <p className="text-sm font-medium uppercase tracking-wider text-primary">
          {isEditing ? "Edit ride" : "Offer a ride"}
        </p>
        <h1 className="mt-3 text-balance font-display text-4xl font-bold tracking-tighter md:text-6xl">
          {isEditing ? "Fine-tune your trip." : "Share the road ahead."}
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-pretty text-lg text-muted-foreground">
          {isEditing
            ? "Update the details and travellers see the change instantly."
            : "A few details and your empty seats are ready for travellers heading your way."}
        </p>
      </header>
      {body}
    </section>
  );
}
