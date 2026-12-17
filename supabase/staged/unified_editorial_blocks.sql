-- Candidate draft validation. Install after batches 1-4, before any enabled editor.
-- Content is deliberately not publishable until all translation/search/projection paths are ready.
begin;
create function newsroom_private.valid_editorial_blocks(p_body jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare a jsonb:=p_body->'attrs'->'editorialBlocks'; b jsonb; fields jsonb; schema jsonb; item record; ids text[]:='{}';
begin
 if not coalesce((p_body->'attrs')?'editorialBlocks',false) then return true;end if;
 if p_body->>'type' is distinct from 'doc' or jsonb_typeof(a) is distinct from 'object' or a->'version' is distinct from '1'::jsonb or jsonb_typeof(a->'items') is distinct from 'array' or (select count(*) from pg_catalog.jsonb_object_keys(a))<>2 then return false;end if;
 if jsonb_array_length(a->'items') not between 1 and 80 or octet_length(a::text)>640000 then return false;end if;
 for b in select value from pg_catalog.jsonb_array_elements(a->'items') loop
  if jsonb_typeof(b) is distinct from 'object' or (select count(*) from pg_catalog.jsonb_object_keys(b))<>3 or coalesce(b->>'id','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or b->>'id'=any(ids) then return false;end if;
  ids:=array_append(ids,b->>'id');
  schema:=case b->>'kind'
  when 'qa' then '{"question":500,"speaker":180,"answer":8000}'::jsonb
  when 'speaker' then '{"name":180,"role":300,"bio":2000}'::jsonb
  when 'timeline' then '{"date":120,"title":300,"detail":4000}'::jsonb
  when 'live_update' then '{"date":120,"title":300,"detail":8000}'::jsonb
  when 'claim' then '{"claim":2000,"attribution":500}'::jsonb
  when 'evidence' then '{"title":300,"detail":4000,"source":1000}'::jsonb
  when 'verdict' then '{"verdict":180,"reason":4000}'::jsonb
  when 'list' then '{"title":300,"detail":4000}'::jsonb
  when 'source' then '{"name":300,"citation":1000}'::jsonb
  when 'correction' then '{"date":120,"detail":4000}'::jsonb
  when 'transcript' then '{"speaker":180,"time":30,"text":8000}'::jsonb
  when 'table' then '{"label":180,"value":180,"unit":180}'::jsonb
  when 'chart' then '{"label":180,"value":40,"unit":80}'::jsonb end;
  fields:=b->'fields';
  if schema is null or jsonb_typeof(fields) is distinct from 'object' or (select count(*) from pg_catalog.jsonb_object_keys(fields))<>(select count(*) from pg_catalog.jsonb_object_keys(schema)) then return false;end if;
  for item in select key,value from pg_catalog.jsonb_each_text(schema) loop
   if jsonb_typeof(fields->item.key) is distinct from 'string' or char_length(fields->>item.key)>item.value::integer then return false;end if;
  end loop;
 end loop;
 return true;
end $$;
revoke all on function newsroom_private.valid_editorial_blocks(jsonb) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.valid_editorial_blocks(jsonb) to authenticated,service_role;
alter table public.stories add constraint unified_editorial_blocks_check check(newsroom_private.valid_editorial_blocks(body)) not valid;
alter table public.story_revisions add constraint unified_editorial_blocks_check check(newsroom_private.valid_editorial_blocks(body)) not valid;
alter table public.story_versions add constraint unified_editorial_blocks_check check(newsroom_private.valid_editorial_blocks(body)) not valid;
alter table public.stories add constraint unified_editorial_blocks_draft_only check(status::text not in ('published','scheduled') or not coalesce((body->'attrs')?'editorialBlocks',false)) not valid;
-- Separate opt-in only after isolated integration acceptance.
create table newsroom_private.unified_structured_publication_settings(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into newsroom_private.unified_structured_publication_settings(singleton) values(true);
alter table newsroom_private.unified_structured_publication_settings enable row level security;
revoke all on newsroom_private.unified_structured_publication_settings from public,anon,authenticated,service_role;
create function newsroom_private.structured_content_ready(p_body jsonb) returns boolean
language plpgsql immutable security invoker set search_path='' as $fn$
declare b jsonb; field text; required_fields text[]; treatment text:=coalesce(p_body->'attrs'->'editorial'->>'treatment','article'); fmt text:=coalesce(p_body->'attrs'->'editorial'->>'format','written'); kinds text[]:='{}'; n text;
begin
 if not newsroom_private.valid_editorial_spec(p_body) or not newsroom_private.valid_editorial_blocks(p_body) or fmt in ('photo','live') then return false;end if;
 for b in select value from pg_catalog.jsonb_array_elements(coalesce(p_body->'attrs'->'editorialBlocks'->'items','[]'::jsonb)) loop
  kinds:=array_append(kinds,b->>'kind');
  required_fields:=case b->>'kind'
   when 'qa' then array['question','answer'] when 'speaker' then array['name']
   when 'timeline' then array['date','title','detail'] when 'claim' then array['claim']
   when 'evidence' then array['title','detail','source'] when 'verdict' then array['verdict','reason']
   when 'list' then array['title','detail'] when 'source' then array['name','citation']
   when 'correction' then array['date','detail'] when 'transcript' then array['text']
   when 'table' then array['label','value'] when 'chart' then array['label','value']
   else null end;
  if required_fields is null then return false;end if;
  foreach field in array required_fields loop
   if coalesce(b->'fields'->>field,'')!~'[^[:space:]]' then return false;end if;
  end loop;
  if b->>'kind'='chart' then
   n:=regexp_replace(b->'fields'->>'value','^[[:space:]]+|[[:space:]]+$','','g');
   if n!~'^-?([0-9]+([.][0-9]+)?|[.][0-9]+)$' then return false;end if;
   if abs(n::numeric)>1000000000000000 then return false;end if;
  end if;
 end loop;
 return case treatment when 'qa' then 'qa'=any(kinds)
  when 'timeline' then 'timeline'=any(kinds)
  when 'fact_check' then 'claim'=any(kinds) and 'evidence'=any(kinds) and cardinality(array_positions(kinds,'verdict'))=1
  else true end;
end $fn$;
revoke all on function newsroom_private.structured_content_ready(jsonb) from public,anon,authenticated,service_role;
-- Internal authorization helper; use only under trusted definer context.
create function newsroom_private.structured_publication_ready(p_body jsonb) returns boolean
language sql stable security invoker set search_path='' as $fn$
 select newsroom_private.structured_content_ready(p_body)
 and (not coalesce((p_body->'attrs')?'editorialBlocks',false)
      and not (coalesce(p_body->'attrs'->'editorial'->>'format','written')='written' and coalesce(p_body->'attrs'->'editorial'->>'treatment','article')<>'article')
      or exists(select 1 from newsroom_private.unified_structured_publication_settings where singleton and enabled))
$fn$;
revoke all on function newsroom_private.structured_publication_ready(jsonb) from public,anon,authenticated,service_role;
commit;
