-- Flexible proximity + along-the-route ride matching (up to 50 km) with
-- BlaBlaCar / Hoppr-style composite relevance scoring.

create or replace function carpool_private.match_rides_ranked(q jsonb)
returns table (
  id uuid,
  driver_id uuid,
  origin text,
  destination text,
  departure_at timestamptz,
  seats_offered integer,
  seats_booked integer,
  seats_left integer,
  price_per_seat_paise integer,
  notes text,
  revision integer,
  cancelled_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  pickup_distance_m double precision,
  dropoff_distance_m double precision,
  match_type text,
  match_score double precision
)
language plpgsql
stable
security definer
set search_path = pg_catalog, carpool_geo
as $$
declare
  a text := lower(btrim(coalesce(q->>'origin', '')));
  b text := lower(btrim(coalesce(q->>'destination', '')));
  pickup geometry := case
    when jsonb_typeof(q->'points'->0) = 'array'
      then st_setsrid(st_makepoint((q->'points'->0->>0)::float8, (q->'points'->0->>1)::float8), 4326)
    else null
  end;
  dropoff geometry := case
    when jsonb_typeof(q->'points'->1) = 'array'
      then st_setsrid(st_makepoint((q->'points'->1->>0)::float8, (q->'points'->1->>1)::float8), 4326)
    else null
  end;
  base_radius_m double precision := least(50000, greatest(2000, coalesce((q->>'radius_m')::float8, 15000)));
  pickup_radius_m double precision := least(50000, greatest(2000, coalesce((q->>'pickup_radius_m')::float8, base_radius_m)));
  dropoff_radius_m double precision := least(50000, greatest(2000, coalesce((q->>'dropoff_radius_m')::float8, base_radius_m)));
  from_ts timestamptz := coalesce((q->>'from')::timestamptz, now());
  until_ts timestamptz := coalesce((q->>'until')::timestamptz, 'infinity'::timestamptz);
  target_ts timestamptz := coalesce((q->>'target_time')::timestamptz, (q->>'from')::timestamptz);
begin
  if length(a) < 2 or length(b) < 2 or a = b then
    return;
  end if;

  return query
  with candidates as (
    select
      r.*,
      p.path,
      p.routed,
      case
        when p.path is not null and pickup is not null
          then st_distance(p.path::geography, pickup::geography)
        else null
      end as p_route_dist,
      case
        when p.path is not null and dropoff is not null
          then st_distance(p.path::geography, dropoff::geography)
        else null
      end as d_route_dist,
      case
        when p.path is not null and pickup is not null
          then st_distance(st_startpoint(p.path)::geography, pickup::geography)
        else null
      end as p_start_dist,
      case
        when p.path is not null and dropoff is not null
          then st_distance(st_endpoint(p.path)::geography, dropoff::geography)
        else null
      end as d_end_dist,
      case
        when p.path is not null and pickup is not null
          then st_linelocatepoint(p.path, pickup)
        else null
      end as p_frac,
      case
        when p.path is not null and dropoff is not null
          then st_linelocatepoint(p.path, dropoff)
        else null
      end as d_frac,
      case
        when target_ts is not null
          then abs(extract(epoch from (r.departure_at - target_ts))) / 60.0
        else 0.0
      end as time_diff_min,
      (
        (strpos(lower(r.origin), a) > 0 or strpos(a, lower(r.origin)) > 0)
        and (strpos(lower(r.destination), b) > 0 or strpos(b, lower(r.destination)) > 0)
      ) as text_match
    from public.rides r
    left join carpool_private.paths p
      on p.ride_id = r.id
      and p.origin = r.origin
      and p.destination = r.destination
    where r.cancelled_at is null
      and r.seats_left > 0
      and r.departure_at > now()
      and r.departure_at >= greatest(from_ts, now())
      and r.departure_at < until_ts
  ),
  scored as (
    select
      c.*,
      coalesce(
        case when c.routed then c.p_route_dist else least(c.p_start_dist, c.p_route_dist) end,
        null
      ) as eff_pickup_m,
      coalesce(
        case when c.routed then c.d_route_dist else least(c.d_end_dist, c.d_route_dist) end,
        null
      ) as eff_dropoff_m
    from candidates c
    where
      case
        when c.path is null or pickup is null or dropoff is null
          then c.text_match
        else (
          st_dwithin(c.path::geography, pickup::geography, pickup_radius_m)
          and st_dwithin(c.path::geography, dropoff::geography, dropoff_radius_m)
          and c.p_frac < c.d_frac
        )
        or (
          st_dwithin(st_startpoint(c.path)::geography, pickup::geography, pickup_radius_m)
          and st_dwithin(st_endpoint(c.path)::geography, dropoff::geography, dropoff_radius_m)
        )
      end
  )
  select
    s.id,
    s.driver_id,
    s.origin,
    s.destination,
    s.departure_at,
    s.seats_offered,
    s.seats_booked,
    s.seats_left,
    s.price_per_seat_paise,
    s.notes,
    s.revision,
    s.cancelled_at,
    s.created_at,
    s.updated_at,
    s.eff_pickup_m as pickup_distance_m,
    s.eff_dropoff_m as dropoff_distance_m,
    case
      when s.eff_pickup_m is not null and s.eff_dropoff_m is not null
        and s.eff_pickup_m <= 2000 and s.eff_dropoff_m <= 2000
        then 'exact'
      when s.p_start_dist is not null and s.eff_pickup_m is not null
        and s.eff_pickup_m + 500 < s.p_start_dist
        then 'along_route'
      else 'nearby'
    end as match_type,
    (
      coalesce(s.eff_pickup_m / 1000.0, 25.0) * 1.2
      + coalesce(s.eff_dropoff_m / 1000.0, 25.0) * 1.2
      + (s.time_diff_min / 60.0) * 0.8
    ) as match_score
  from scored s
  order by match_score asc, s.departure_at asc, s.id asc
  limit 40;
end $$;

create or replace function public.match_rides_ranked(q jsonb)
returns table (
  id uuid,
  driver_id uuid,
  origin text,
  destination text,
  departure_at timestamptz,
  seats_offered integer,
  seats_booked integer,
  seats_left integer,
  price_per_seat_paise integer,
  notes text,
  revision integer,
  cancelled_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  pickup_distance_m double precision,
  dropoff_distance_m double precision,
  match_type text,
  match_score double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from carpool_private.match_rides_ranked(q)
$$;

grant execute on function public.match_rides_ranked(jsonb), carpool_private.match_rides_ranked(jsonb) to anon, authenticated;

-- Upgrade existing match_rides(jsonb) in place so older callers benefit from
-- the flexible radius (default 15 km, up to 50 km) and relevance ranking too.
create or replace function carpool_private.match_rides(q jsonb)
returns setof public.rides
language sql
stable
security definer
set search_path = pg_catalog, carpool_geo
as $$
  select
    m.id, m.driver_id, m.origin, m.destination, m.departure_at,
    m.seats_offered, m.seats_booked, m.seats_left, m.price_per_seat_paise,
    m.notes, m.revision, m.cancelled_at, m.created_at, m.updated_at
  from carpool_private.match_rides_ranked(q) m
  limit 25;
$$;
