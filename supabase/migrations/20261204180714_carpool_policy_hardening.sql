alter policy rides_public_upcoming on public.rides to anon;
alter policy rides_participant_history on public.rides to authenticated
  using (
    (cancelled_at is null and departure_at > now())
    or driver_id = (select auth.uid())
    or id in (select s.ride_id from public.seat_requests s where s.requester_id = (select auth.uid()))
  );

do $$
begin
  if exists (
    select 1 from pg_catalog.pg_event_trigger
    where evtname = 'ensure_rls' and evtfoid = to_regprocedure('public.rls_auto_enable()')
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
