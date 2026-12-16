-- Candidate after unified_editorial_blocks and unified_multimedia_library.
-- Do not enable until owner permission, revision, restore and projection tests pass.
begin;
create function newsroom_private.valid_editorial_relationships(p_body jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare r jsonb:=p_body->'attrs'->'editorialRelationships'; s jsonb; v jsonb; ids text[]:='{}'; n text;
begin
 if not coalesce((p_body->'attrs')?'editorialRelationships',false) then return true; end if;
 if p_body->>'type' is distinct from 'doc' or jsonb_typeof(r) is distinct from 'object' or r->'version' is distinct from '1'::jsonb then return false; end if;
 if (select count(*) from pg_catalog.jsonb_object_keys(r))<2 or exists(select 1 from pg_catalog.jsonb_object_keys(r) k where k not in ('version','series','related')) then return false; end if;
 if r?'series' then
  s:=r->'series';
  if jsonb_typeof(s) is distinct from 'object' or p_body->'attrs'->'editorial'->>'format' is distinct from 'audio' or p_body->'attrs'->'editorial'->>'treatment' is distinct from 'episode' then return false; end if;
  if jsonb_typeof(s->'showId') is distinct from 'string' or coalesce(s->>'showId','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or exists(select 1 from pg_catalog.jsonb_object_keys(s) k where k not in ('showId','season','episode')) then return false; end if;
  foreach n in array array['season','episode'] loop
   if s?n then
    if jsonb_typeof(s->n) is distinct from 'number' or (s->>n)!~'^[1-9][0-9]{0,3}$' then return false; end if;
    if (s->>n)::integer>(case when n='season' then 999 else 9999 end) then return false; end if;
   end if;
  end loop;
 end if;
 if r?'related' then
  if jsonb_typeof(r->'related') is distinct from 'array' then return false; end if;
  if jsonb_array_length(r->'related') not between 1 and 12 then return false; end if;
  for v in select value from pg_catalog.jsonb_array_elements(r->'related') loop
   if jsonb_typeof(v) is distinct from 'object' then return false; end if;
   if (select count(*) from pg_catalog.jsonb_object_keys(v))<>2 or jsonb_typeof(v->'storyId') is distinct from 'string' or coalesce(v->>'storyId','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(v->>'kind','') not in ('related','coverage') or v->>'storyId'=any(ids) then return false; end if;
   ids:=array_append(ids,v->>'storyId');
  end loop;
 end if;
 return true;
end $$;
revoke all on function newsroom_private.valid_editorial_relationships(jsonb) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.valid_editorial_relationships(jsonb) to authenticated,service_role;
alter table public.stories add constraint unified_relationships_shape check(newsroom_private.valid_editorial_relationships(body)) not valid;
alter table public.story_revisions add constraint unified_relationships_shape check(newsroom_private.valid_editorial_relationships(body)) not valid;
alter table public.story_versions add constraint unified_relationships_shape check(newsroom_private.valid_editorial_relationships(body)) not valid;
alter table public.stories add constraint unified_relationships_draft_only check(status::text not in ('published','scheduled') or not coalesce((body->'attrs')?'editorialRelationships',false)) not valid;
create function newsroom_private.guard_editorial_relationships() returns trigger language plpgsql security definer set search_path='' as $$
declare r jsonb:=new.body->'attrs'->'editorialRelationships'; sid uuid; target uuid; v jsonb;
begin
 if tg_op='UPDATE' then
  if r is not distinct from old.body->'attrs'->'editorialRelationships' then return new; end if;
 end if;
 if r is null and tg_op='INSERT' then return new; end if;
 if not coalesce(newsroom_private.multimedia_owner(),false) then raise exception 'Owner relationship permission required' using errcode='42501'; end if;
 if r is null then return new; end if;
 if not newsroom_private.valid_editorial_relationships(new.body) then raise exception 'Invalid relationships' using errcode='22023'; end if;
 if tg_table_name='stories' then sid:=new.id; else sid:=new.story_id; end if;
 if r?'series' and not exists(select 1 from newsroom_private.podcast_shows where id=(r->'series'->>'showId')::uuid and state='draft') then raise exception 'Select an active show' using errcode='22023'; end if;
 for v in select value from pg_catalog.jsonb_array_elements(coalesce(r->'related','[]'::jsonb)) loop
  target:=(v->>'storyId')::uuid;
  if target=sid or not exists(select 1 from public.stories where id=target) then raise exception 'Invalid related story' using errcode='22023'; end if;
 end loop;
 return new;
end $$;
revoke all on function newsroom_private.guard_editorial_relationships() from public,anon,authenticated,service_role;
create trigger unified_story_relationships before insert or update of body on public.stories for each row execute function newsroom_private.guard_editorial_relationships();
create trigger unified_revision_relationships before insert or update of body on public.story_revisions for each row execute function newsroom_private.guard_editorial_relationships();
create function newsroom_private.unified_relationship_choices(p_story uuid,p_query text,p_selected uuid[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(newsroom_private.multimedia_owner(),false) then raise exception 'Owner relationship permission required' using errcode='42501'; end if;
 if p_story is null or p_query is null or char_length(p_query)>120 or p_selected is null or cardinality(p_selected)>12 then raise exception 'Invalid query' using errcode='22023'; end if;
 return jsonb_build_object('shows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title) order by title,id) from newsroom_private.podcast_shows where state='draft'),'[]'::jsonb),
 'stories',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',headline) order by headline,id) from (select id,headline from public.stories where id<>p_story and (id=any(p_selected) or p_query='' or strpos(lower(headline),lower(p_query))>0) order by (id=any(p_selected)) desc,updated_at desc,id limit 42) q),'[]'::jsonb));
end $$;
create function public.staff_unified_relationship_choices(p_story uuid,p_query text,p_selected uuid[]) returns jsonb language sql stable security invoker set search_path='' return newsroom_private.unified_relationship_choices(p_story,p_query,p_selected);
revoke all on function newsroom_private.unified_relationship_choices(uuid,text,uuid[]),public.staff_unified_relationship_choices(uuid,text,uuid[]) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.unified_relationship_choices(uuid,text,uuid[]),public.staff_unified_relationship_choices(uuid,text,uuid[]) to authenticated;
commit;
