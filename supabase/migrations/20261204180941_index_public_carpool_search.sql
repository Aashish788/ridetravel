-- Public browse only returns upcoming, uncancelled rides. Its explicit visibility
-- predicate allows trigram predicates to use indexes without crossing an RLS barrier.
grant usage on schema carpool_private to anon;

create function carpool_private.search_rides(
  p_origin text default null, p_destination text default null,
  p_from timestamptz default null, p_until timestamptz default null,
  p_after_departure timestamptz default null, p_after_id uuid default null,
  p_limit integer default 25
) returns setof public.rides
language plpgsql stable security definer set search_path = '' as $function$
begin
  return query execute $search$
  select r.*
  from public.rides r
  where r.cancelled_at is null and r.departure_at > now()
    and ($3 is null or r.departure_at >= $3)
    and ($4 is null or r.departure_at < $4)
    and (nullif(btrim($1), '') is null or
      lower(r.origin) like '%' || replace(replace(replace(lower(btrim($1)), chr(92), chr(92)||chr(92)), '%', chr(92)||'%'), '_', chr(92)||'_') || '%')
    and (nullif(btrim($2), '') is null or
      lower(r.destination) like '%' || replace(replace(replace(lower(btrim($2)), chr(92), chr(92)||chr(92)), '%', chr(92)||'%'), '_', chr(92)||'_') || '%')
    and (($5 is null and $6 is null) or
      (r.departure_at, r.id) > ($5, $6))
  order by r.departure_at, r.id
  limit least(greatest(coalesce($7, 25), 1), 50)
  $search$ using p_origin, p_destination, p_from, p_until, p_after_departure, p_after_id, p_limit;
end;
$function$;

revoke all on function carpool_private.search_rides(text, text, timestamptz, timestamptz, timestamptz, uuid, integer)
  from public, anon, authenticated, service_role;
grant execute on function carpool_private.search_rides(text, text, timestamptz, timestamptz, timestamptz, uuid, integer)
  to anon, authenticated;

create or replace function public.search_rides(
  p_origin text default null, p_destination text default null,
  p_from timestamptz default null, p_until timestamptz default null,
  p_after_departure timestamptz default null, p_after_id uuid default null,
  p_limit integer default 25
) returns setof public.rides
language sql stable security invoker set search_path = '' as $$
  select * from carpool_private.search_rides($1, $2, $3, $4, $5, $6, $7)
$$;
