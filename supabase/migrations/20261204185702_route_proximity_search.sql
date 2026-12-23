create schema if not exists carpool_geo;
create extension if not exists postgis with schema carpool_geo;
create table carpool_private.paths (
 ride_id uuid primary key references public.rides on delete cascade,
 origin text not null, destination text not null,
 path carpool_geo.geometry(LineString,4326) not null,
 routed boolean not null
);
create index paths_geography on carpool_private.paths using gist ((path::carpool_geo.geography));
revoke all on carpool_private.paths from public, anon, authenticated;

create function carpool_private.save_route(p_input jsonb) returns public.rides
language plpgsql security definer set search_path = pg_catalog, carpool_geo as $$
declare r public.rides; line geometry;
begin
 r := carpool_private.save_ride((p_input->>'id')::uuid,p_input->>'origin',p_input->>'destination',
 (p_input->>'departure')::timestamptz,(p_input->>'seats')::integer,(p_input->>'price')::integer,p_input->>'notes',(p_input->>'revision')::integer);
 if p_input->'points' is not null then
   if jsonb_array_length(p_input->'points') not between 2 and 10000 then raise exception 'Invalid route length'; end if;
   line := st_setsrid(st_geomfromgeojson(jsonb_build_object('type','LineString','coordinates',p_input->'points')),4326);
   if st_xmin(line)< -180 or st_xmax(line)>180 or st_ymin(line)< -90 or st_ymax(line)>90 then raise exception 'Invalid coordinates'; end if;
   insert into carpool_private.paths values(r.id,r.origin,r.destination,line,st_npoints(line)>2)
   on conflict(ride_id) do update set origin=excluded.origin,destination=excluded.destination,path=excluded.path,routed=excluded.routed;
 end if;
 return r;
end $$;
create function public.save_route(p_input jsonb) returns public.rides language sql security invoker set search_path='' as $$
 select carpool_private.save_route(p_input)
$$;
revoke execute on function public.save_route(jsonb),carpool_private.save_route(jsonb) from public,anon;
grant execute on function public.save_route(jsonb),carpool_private.save_route(jsonb) to authenticated;

create function carpool_private.match_rides(q jsonb) returns setof public.rides
language plpgsql stable security definer set search_path=pg_catalog,carpool_geo as $$
declare
 a text:=lower(btrim(q->>'origin')); b text:=lower(btrim(q->>'destination'));
 pickup geometry:=st_setsrid(st_makepoint((q->'points'->0->>0)::float8,(q->'points'->0->>1)::float8),4326);
 dropoff geometry:=st_setsrid(st_makepoint((q->'points'->1->>0)::float8,(q->'points'->1->>1)::float8),4326);
begin
 if coalesce(length(a),0)<2 or coalesce(length(b),0)<2 or a=b then return; end if;
 return query select r.* from public.rides r left join carpool_private.paths p
 on p.ride_id=r.id and p.origin=r.origin and p.destination=r.destination
 where r.cancelled_at is null and r.seats_left>0 and r.departure_at>now()
 and r.departure_at>=coalesce((q->>'from')::timestamptz,now())
 and r.departure_at<coalesce((q->>'until')::timestamptz,'infinity'::timestamptz)
 and (not (q ? 'after') or (r.departure_at,r.id)>((q->>'after')::timestamptz,(q->>'id')::uuid))
 and case when p.path is null or pickup is null or dropoff is null then
 (strpos(lower(r.origin),a)>0 or strpos(a,lower(r.origin))>0) and (strpos(lower(r.destination),b)>0 or strpos(b,lower(r.destination))>0)
 when p.routed then st_dwithin(p.path::geography,pickup::geography,2000) and st_dwithin(p.path::geography,dropoff::geography,2000)
 and st_linelocatepoint(p.path,pickup)<st_linelocatepoint(p.path,dropoff)
 else st_dwithin(st_startpoint(p.path)::geography,pickup::geography,2000) and st_dwithin(st_endpoint(p.path)::geography,dropoff::geography,2000)
 and st_linelocatepoint(p.path,pickup)<st_linelocatepoint(p.path,dropoff) end
 order by r.departure_at,r.id limit 25;
end $$;
create function public.match_rides(q jsonb) returns setof public.rides language sql stable security invoker set search_path='' as $$
 select * from carpool_private.match_rides(q)
$$;
grant execute on function public.match_rides(jsonb),carpool_private.match_rides(jsonb) to anon,authenticated;
