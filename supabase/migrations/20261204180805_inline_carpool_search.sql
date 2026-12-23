-- Permit PostgreSQL to inline the read-only SQL function and optimize caller predicates.
-- The only referenced relation is schema-qualified, and built-ins resolve in pg_catalog.
alter function public.search_rides(text, text, timestamptz, timestamptz, timestamptz, uuid, integer) reset search_path;
