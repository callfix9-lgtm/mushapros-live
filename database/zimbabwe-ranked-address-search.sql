-- Public OSM catalog only. Never join customer addresses into this search.
create extension if not exists pg_trgm with schema extensions;
create index if not exists zw_location_catalog_trgm on public.zw_location_catalog using gin (lower(name) extensions.gin_trgm_ops);
grant select on public.zw_location_catalog to anon;
create policy zw_location_catalog_guest_read on public.zw_location_catalog for select to anon using (true);
create or replace function public.zw_search_locations(search_term text, near_lat double precision default null, near_lon double precision default null)
returns table(name text, kind text, locality text, province text, nearby_place text, latitude double precision, longitude double precision)
language sql stable security invoker set search_path='' as $$
 with q as (
 select lower(trim(left(search_term,100))) term,
 (select to_tsquery('simple'::regconfig,string_agg(quote_literal(t)||':*',' & '))
 from regexp_split_to_table(lower(trim(left(search_term,100))), '[^[:alnum:]]+') t where t<>'') ts
 ), candidates as (
 select l.*, (case when lower(l.name)=q.term then 10 when starts_with(lower(l.name),q.term) then 5 else 0 end)
 + coalesce(ts_rank(l.search_vector,q.ts),0)*2
 + extensions.similarity(lower(l.name),q.term)
 + case when near_lat between -90 and 90 and near_lon between -180 and 180 then
 2/(1+sqrt(power((l.latitude-near_lat)*111.32,2)+power((l.longitude-near_lon)*105,2))/10) else 0 end score
 from public.zw_location_catalog l cross join q
 where length(q.term)>=3 and (l.search_vector @@ q.ts or lower(l.name) OPERATOR(extensions.%) q.term)
 ), distinct_results as (
 select distinct on (lower(c.name),c.kind,coalesce(c.locality,c.nearby_place,'')) c.*
 from candidates c order by lower(c.name),c.kind,coalesce(c.locality,c.nearby_place,''),c.score desc,c.osm_id
 )
 select d.name,d.kind,d.locality,d.province,d.nearby_place,d.latitude,d.longitude
 from distinct_results d order by d.score desc,d.name,d.osm_id limit 8
$$;
revoke all on function public.zw_search_locations(text,double precision,double precision) from public;
grant execute on function public.zw_search_locations(text,double precision,double precision) to anon,authenticated;