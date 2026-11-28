-- Candidate 57. Resource-scoped read-only Colombian editorial guidance.
-- No whole glossary management, provider call or replacement of article copy.
begin;
create function newsroom_private.read_translation_terminology_guidance(p_kind text,p_id uuid,p_expected text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); src jsonb; copy jsonb; poll newsroom_private.polls%rowtype; words text; locale text; rev integer; items jsonb; matched jsonb;
begin
 if p_kind is null or p_kind not in('story','poll') or p_id is null or p_expected is null or p_expected!~'^[a-f0-9]{64}$' then raise exception 'Invalid terminology guidance' using errcode='22023';end if;
 if not coalesce(public.staff_invite_verified_identity(actor),false) then raise exception 'Terminology guidance unavailable' using errcode='42501';end if;
 if p_kind='story' then
  -- Existing auth-derived source scope, both linked permissions and exact fingerprint.
  src:=newsroom_private.read_translation_preview(p_id,p_expected);
  locale:=src->>'sourceLocale';copy:=src->'copy';
  if octet_length(copy::text)>524288 then raise exception 'Source copy too large' using errcode='22023';end if;
  select string_agg(v,E'\n') into words from (
   select value#>>'{}' v from jsonb_each(copy) where key<>'body' and jsonb_typeof(value)='string'
   union all
   select value#>>'{}' from jsonb_path_query(copy->'body','lax $.** ? (@.type == "text").text') value where jsonb_typeof(value)='string'
  ) vals;
 else
  -- Existing current verified poll edit permission + published source fingerprint.
  perform newsroom_private.poll_proposal_version(actor,p_id,p_expected);
  select * into poll from newsroom_private.polls where id=p_id;
  locale:=poll.language;words:=poll.question||E'\n'||array_to_string(poll.options,E'\n');
 end if;
 select revision,entries into rev,items from newsroom_private.translation_terminology_versions order by revision desc limit 1;
 rev:=coalesce(rev,0);items:=coalesce(items,'[]'::jsonb);
 -- Preferred Colombian vocabulary applies only when translating to Spanish.
 -- Protected names are relevant in either direction. Matching is literal,
 -- case-insensitive advisory substring matching, not morphological replacement.
 select coalesce(jsonb_agg(entry order by ord),'[]'::jsonb) into matched
 from (select entry,ord from jsonb_array_elements(items) with ordinality as e(entry,ord)
  where (locale='en' or entry->>'kind'='protected') and position(lower(btrim(entry->>'term')) in lower(coalesce(words,'')))>0 order by ord limit 101) m;
 return jsonb_build_object('revision',rev,'sourceFingerprint',p_expected,'truncated',jsonb_array_length(matched)>100,'entries',coalesce((select jsonb_agg(entry order by ord) from (select entry,ord from jsonb_array_elements(matched) with ordinality as e(entry,ord) order by ord limit 100) lim),'[]'::jsonb));
end;$fn$;
create function public.staff_read_translation_terminology_guidance(p_kind text,p_id uuid,p_expected text)
returns jsonb language sql security invoker set search_path='' RETURN newsroom_private.read_translation_terminology_guidance(p_kind,p_id,p_expected);
revoke all on function newsroom_private.read_translation_terminology_guidance(text,uuid,text),public.staff_read_translation_terminology_guidance(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_translation_terminology_guidance(text,uuid,text),public.staff_read_translation_terminology_guidance(text,uuid,text) to authenticated;
commit;
