-- Public OSM location catalog. This table contains no customer job addresses.
create table if not exists public.zw_location_catalog (
 osm_type text not null, osm_id text not null, kind text not null check(kind in ('address','street','settlement','landmark')), name text not null, street text, house_number text, locality text, district text, province text, postcode text, latitude double precision not null check(latitude between -90 and 90), longitude double precision not null check(longitude between -180 and 180), search_text text not null, nearby_place text, nearby_distance_km double precision, search_vector tsvector generated always as (to_tsvector('simple'::regconfig, search_text)) stored, primary key(osm_type,osm_id,kind));
create index if not exists zw_location_catalog_fts on public.zw_location_catalog using gin(search_vector);
create index if not exists zw_location_catalog_name on public.zw_location_catalog (lower(name) text_pattern_ops);
alter table public.zw_location_catalog enable row level security;
revoke all on public.zw_location_catalog from public,anon,authenticated;
grant select on public.zw_location_catalog to authenticated;
drop policy if exists zw_location_catalog_read on public.zw_location_catalog;
create policy zw_location_catalog_read on public.zw_location_catalog for select to authenticated using (true);
