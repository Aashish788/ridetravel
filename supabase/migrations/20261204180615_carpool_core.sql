create schema carpool_private;
revoke all on schema carpool_private from public, anon, authenticated;
grant usage on schema carpool_private to authenticated;

create extension if not exists pg_trgm with schema extensions;

create table public.rides (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references auth.users(id) on delete restrict,
  origin text not null check (char_length(btrim(origin)) between 1 and 240),
  destination text not null check (char_length(btrim(destination)) between 1 and 240),
  departure_at timestamptz not null check (isfinite(departure_at)),
  seats_offered smallint not null check (seats_offered between 1 and 8),
  seats_booked smallint not null default 0 check (seats_booked between 0 and seats_offered),
  seats_left smallint generated always as (seats_offered - seats_booked) stored,
  price_per_seat_paise integer not null check (price_per_seat_paise >= 0),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  revision integer not null default 1,
  unique (id, driver_id)
);

create table public.seat_requests (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null,
  driver_id uuid not null,
  requester_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key (ride_id, driver_id) references public.rides(id, driver_id) on delete restrict,
  check (driver_id <> requester_id),
  check ((status = 'pending') = (resolved_at is null))
);

create index rides_upcoming_idx on public.rides (departure_at, id) where cancelled_at is null;
create index rides_driver_idx on public.rides (driver_id, departure_at desc, id desc);
create index rides_origin_trgm_idx on public.rides using gin (lower(origin) extensions.gin_trgm_ops) where cancelled_at is null;
create index rides_destination_trgm_idx on public.rides using gin (lower(destination) extensions.gin_trgm_ops) where cancelled_at is null;

create unique index seat_requests_one_per_rider_idx on public.seat_requests (ride_id, requester_id) where status <> 'withdrawn';
create index seat_requests_by_ride_idx on public.seat_requests (ride_id, driver_id, created_at desc, id desc);
create index seat_requests_by_requester_idx on public.seat_requests (requester_id, created_at desc, id desc);
create index seat_requests_by_driver_idx on public.seat_requests (driver_id, created_at desc, id desc);

alter table public.rides enable row level security;
alter table public.seat_requests enable row level security;
revoke all on public.rides, public.seat_requests from public, anon, authenticated;
grant select on public.rides to anon, authenticated;
grant select on public.seat_requests to authenticated;

create policy rides_public_upcoming on public.rides for select to anon, authenticated
  using (cancelled_at is null and departure_at > now());

create policy rides_participant_history on public.rides for select to authenticated
  using (
    driver_id = (select auth.uid())
    or id in (select s.ride_id from public.seat_requests s where s.requester_id = (select auth.uid()))
  );

create policy seat_requests_participants on public.seat_requests for select to authenticated
  using (requester_id = (select auth.uid()) or driver_id = (select auth.uid()));

-- Literal substring search. Escape wildcard characters supplied by the caller.
create function public.search_rides(
  p_origin text default null, p_destination text default null,
  p_from timestamptz default null, p_until timestamptz default null,
  p_after_departure timestamptz default null, p_after_id uuid default null,
  p_limit integer default 25
) returns setof public.rides
language sql stable security invoker set search_path = '' as $$
  select r.*
  from public.rides r
  where r.cancelled_at is null and r.departure_at > now()
    and (p_from is null or r.departure_at >= p_from)
    and (p_until is null or r.departure_at < p_until)
    and (nullif(btrim(p_origin), '') is null or
      lower(r.origin) like '%' || replace(replace(replace(lower(btrim(p_origin)), chr(92), chr(92)||chr(92)), '%', chr(92)||'%'), '_', chr(92)||'_') || '%')
    and (nullif(btrim(p_destination), '') is null or
      lower(r.destination) like '%' || replace(replace(replace(lower(btrim(p_destination)), chr(92), chr(92)||chr(92)), '%', chr(92)||'%'), '_', chr(92)||'_') || '%')
    and ((p_after_departure is null and p_after_id is null) or
      (r.departure_at, r.id) > (p_after_departure, p_after_id))
  order by r.departure_at, r.id
  limit least(greatest(coalesce(p_limit, 25), 1), 50)
$$;

-- Mutations run through narrow functions in a schema that is not exposed by PostgREST.
create function carpool_private.save_ride(
  p_id uuid, p_origin text, p_destination text, p_departure_at timestamptz,
  p_seats_offered integer, p_price_per_seat_paise integer, p_notes text,
  p_expected_revision integer
) returns public.rides
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  ride public.rides;
begin
  if caller is null then raise insufficient_privilege using message = 'Sign in required'; end if;
  if p_id is null or p_departure_at is null or not isfinite(p_departure_at)
    or p_departure_at <= clock_timestamp() or p_seats_offered not between 1 and 8
  then raise invalid_parameter_value using message = 'Provide a ride ID, future departure, and 1 to 8 seats'; end if;

  if p_expected_revision is null then
    insert into public.rides (id, driver_id, origin, destination, departure_at, seats_offered, price_per_seat_paise, notes)
      values (p_id, caller, btrim(p_origin), btrim(p_destination), p_departure_at, p_seats_offered, p_price_per_seat_paise, p_notes)
      on conflict (id) do nothing returning * into ride;
    if found then return ride; end if;

    select * into ride from public.rides where id = p_id and driver_id = caller;
    if not found or ride.cancelled_at is not null or
      (ride.origin, ride.destination, ride.departure_at, ride.seats_offered, ride.price_per_seat_paise, ride.notes)
      is distinct from (btrim(p_origin), btrim(p_destination), p_departure_at, p_seats_offered, p_price_per_seat_paise, p_notes)
    then raise unique_violation using message = 'Ride ID already in use'; end if;
    return ride;
  end if;

  update public.rides set origin = btrim(p_origin), destination = btrim(p_destination),
    departure_at = p_departure_at, seats_offered = p_seats_offered,
    price_per_seat_paise = p_price_per_seat_paise, notes = p_notes,
    updated_at = clock_timestamp(), revision = revision + 1
  where id = p_id and driver_id = caller and revision = p_expected_revision
    and cancelled_at is null and departure_at > clock_timestamp()
    and p_departure_at > clock_timestamp() and seats_booked <= p_seats_offered
  returning * into ride;
  if not found then raise check_violation using message = 'Ride cannot be edited with this revision or seat capacity'; end if;
  return ride;
end;
$$;

create function carpool_private.cancel_ride(p_id uuid) returns public.rides
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  ride public.rides;
begin
  if caller is null then raise insufficient_privilege using message = 'Sign in required'; end if;

  update public.rides set cancelled_at = clock_timestamp(), updated_at = clock_timestamp(), revision = revision + 1
  where id = p_id and driver_id = caller and cancelled_at is null and departure_at > clock_timestamp()
  returning * into ride;
  if found then return ride; end if;

  select * into ride from public.rides where id = p_id and driver_id = caller and cancelled_at is not null;
  if not found then raise insufficient_privilege using message = 'Ride is unavailable for cancellation'; end if;
  return ride;
end;
$$;

create function carpool_private.change_seat_request(p_action text, p_ride_id uuid, p_request_id uuid)
returns public.seat_requests
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  ride public.rides;
  request_row public.seat_requests;
  target_ride uuid;
  target_status text;
begin
  if caller is null then raise insufficient_privilege using message = 'Sign in required'; end if;
  if p_action is null or p_action not in ('request', 'accept', 'decline', 'withdraw') then
    raise invalid_parameter_value using message = 'Unknown seat request action';
  end if;

  if p_action = 'request' then
    target_ride := p_ride_id;
    if p_request_id is null then raise invalid_parameter_value using message = 'Request ID required'; end if;
  else
    select s.ride_id into target_ride from public.seat_requests s where s.id = p_request_id
      and case when p_action = 'withdraw' then s.requester_id = caller else s.driver_id = caller end;
    if not found then raise insufficient_privilege using message = 'Seat request unavailable'; end if;
  end if;

  -- Acquire the ride lock before changing any request. Edits and cancellations use the same row lock.
  select * into ride from public.rides r where r.id = target_ride
    and (p_action <> 'request' or r.driver_id <> caller)
    for no key update;
  if not found then raise insufficient_privilege using message = 'Ride unavailable'; end if;

  if p_action = 'request' then
    select * into request_row from public.seat_requests
      where id = p_request_id and ride_id = target_ride and requester_id = caller;
    if found then return request_row; end if;
    if ride.cancelled_at is not null or ride.departure_at <= clock_timestamp() or ride.seats_left = 0 then
      raise check_violation using message = 'Ride is unavailable or full';
    end if;
    insert into public.seat_requests (id, ride_id, driver_id, requester_id)
      values (p_request_id, target_ride, ride.driver_id, caller) returning * into request_row;
    return request_row;
  end if;

  select * into strict request_row from public.seat_requests where id = p_request_id;
  target_status := case p_action when 'accept' then 'accepted' when 'decline' then 'declined' else 'withdrawn' end;

  if request_row.status = target_status then return request_row; end if;
  if request_row.status <> 'pending' then raise check_violation using message = 'Request has already been resolved'; end if;
  if p_action <> 'withdraw' and (ride.cancelled_at is not null or ride.departure_at <= clock_timestamp()) then
    raise check_violation using message = 'Ride is unavailable';
  end if;

  if p_action = 'accept' then
    if ride.seats_left = 0 then raise check_violation using message = 'No seats left'; end if;
    update public.rides set seats_booked = seats_booked + 1, updated_at = clock_timestamp()
      where id = target_ride;
  end if;

  update public.seat_requests set status = target_status, resolved_at = clock_timestamp()
    where id = p_request_id returning * into request_row;
  return request_row;
end;
$$;

create function public.save_ride(
  p_id uuid, p_origin text, p_destination text, p_departure_at timestamptz,
  p_seats_offered integer, p_price_per_seat_paise integer, p_notes text default null,
  p_expected_revision integer default null
) returns public.rides
language sql security invoker set search_path = '' as $$
  select carpool_private.save_ride($1, $2, $3, $4, $5, $6, $7, $8)
$$;

create function public.cancel_ride(p_id uuid) returns public.rides
language sql security invoker set search_path = '' as $$
  select carpool_private.cancel_ride($1)
$$;

create function public.change_seat_request(p_action text, p_request_id uuid, p_ride_id uuid default null)
returns public.seat_requests
language sql security invoker set search_path = '' as $$
  select carpool_private.change_seat_request($1, $3, $2)
$$;

revoke all on all functions in schema carpool_private from public, anon, authenticated, service_role;
grant execute on all functions in schema carpool_private to authenticated;

revoke all on function public.search_rides(text, text, timestamptz, timestamptz, timestamptz, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.search_rides(text, text, timestamptz, timestamptz, timestamptz, uuid, integer)
  to anon, authenticated;

revoke all on function public.save_ride(uuid, text, text, timestamptz, integer, integer, text, integer),
  public.cancel_ride(uuid), public.change_seat_request(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.save_ride(uuid, text, text, timestamptz, integer, integer, text, integer),
  public.cancel_ride(uuid), public.change_seat_request(text, uuid, uuid) to authenticated;
