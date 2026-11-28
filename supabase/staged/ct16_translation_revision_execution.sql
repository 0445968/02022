-- Candidate 55: trusted worker-only current revision snapshot and version token.
-- No API or service_role execution grant, credentials, queue or provider activation.
begin;
create function newsroom_private.load_revision_translation_execution(p_actor uuid,p_source uuid,p_expected text)
returns jsonb language plpgsql security invoker set search_path='' set timezone='UTC' as $fn$
declare v jsonb;l newsroom_private.story_translation_links%rowtype;s public.stories%rowtype;t public.stories%rowtype;w public.story_revisions%rowtype;b newsroom_private.translation_memory_baselines%rowtype;a newsroom_private.translation_memory_alignments%rowtype;sc jsonb;tc jsonb;rows jsonb:='[]'::jsonb;old_source text;old_target text;new_source text;new_target text;
begin
 -- Existing version function locks link, both live stories and working revision,
 -- validates current identity/scoped edit rights, review and scheduling gates.
 v:=newsroom_private.translation_revision_version(p_actor,p_source,p_expected);
 if not exists(select 1 from newsroom_private.translation_budget_settings where singleton and enabled) then raise exception 'Translation budget disabled' using errcode='42501';end if;
 select * into l from newsroom_private.story_translation_links where source_id=p_source;
 select * into s from public.stories where id=p_source;
 select * into t from public.stories where id=l.target_id;
 select * into w from public.story_revisions where id=(v->>'revisionId')::uuid;
 sc:=jsonb_build_object('headline',s.headline,'shortTitle',s.short_title,'subheadline',s.subheadline,'summary',s.summary,'seoTitle',s.seo_title,'seoDescription',s.seo_description,'imageCaption',s.image_caption,'body',s.body);
 tc:=jsonb_build_object('headline',w.headline,'shortTitle',w.short_title,'subheadline',w.subheadline,'summary',w.summary,'seoTitle',w.seo_title,'seoDescription',w.seo_description,'imageCaption',w.image_caption,'body',w.body);
 if octet_length(sc::text)>524288 or octet_length(tc::text)>524288 then raise exception 'Translation copy too large' using errcode='22023';end if;
 -- Restrict memory to the exact independently published target baseline.
 -- A working revision may reuse a block only while its text is still identical
 -- to the approved target; changed human edits are deliberately excluded.
 select * into b from newsroom_private.translation_memory_baselines where source_id=l.source_id and target_id=l.target_id and source_fingerprint=l.published_fingerprint and target_fingerprint=newsroom_private.translation_source_fingerprint(t.id) and link_revision=l.revision order by captured_at desc limit 1;
 if found then
  for a in select * from newsroom_private.translation_memory_alignments where baseline_id=b.id order by block_id limit 100 loop
   if a.source_path is distinct from a.target_path then continue;end if;
   if jsonb_array_length(a.source_path)=5 then
    if a.source_path is distinct from '["body","content",0,"content",0]'::jsonb or jsonb_typeof(b.source_copy#>'{body,content}') is distinct from 'array' or jsonb_typeof(b.target_copy#>'{body,content}') is distinct from 'array' or jsonb_typeof(sc#>'{body,content}') is distinct from 'array' or jsonb_typeof(tc#>'{body,content}') is distinct from 'array' then continue;end if;
    if jsonb_array_length(b.source_copy#>'{body,content}')<>1 or jsonb_array_length(b.target_copy#>'{body,content}')<>1 or jsonb_array_length(sc#>'{body,content}')<>1 or jsonb_array_length(tc#>'{body,content}')<>1 then continue;end if;
   elsif jsonb_array_length(a.source_path)<>1 then continue;end if;
   begin
    old_source:=newsroom_private.translation_alignment_text(b.source_copy,a.source_path);
    old_target:=newsroom_private.translation_alignment_text(b.target_copy,a.target_path);
    new_source:=newsroom_private.translation_alignment_text(sc,a.source_path);
    new_target:=newsroom_private.translation_alignment_text(tc,a.target_path);
   exception when invalid_parameter_value then continue;end;
   if old_source is null or old_target is null or new_source is null or length(btrim(new_source))=0 or new_target is distinct from old_target then continue;end if;
   rows:=rows||jsonb_build_array(jsonb_build_object('blockId',a.block_id,'path',a.source_path,'previousSource',old_source,'previousTarget',old_target,'currentSource',new_source,'pairs',a.pairs));
   if octet_length(rows::text)>524288 then rows:='[]'::jsonb;exit;end if;
  end loop;
 end if;
 return jsonb_build_object('resourceId',p_source,'sourceFingerprint',p_expected,'targetVersion',encode(sha256(convert_to(v::text,'UTF8')),'hex'),'sourceLocale',s.language,'source',sc,'target',tc,'memory',jsonb_build_object('sourceFingerprint',p_expected,'rows',rows));
end;$fn$;
create function newsroom_private.reserve_revision_translation_execution(p_request uuid,p_actor uuid,p_source uuid,p_expected text,p_version text,p_characters integer)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare v jsonb;
begin
 v:=newsroom_private.translation_revision_version(p_actor,p_source,p_expected);
 if p_version is null or p_version!~'^[a-f0-9]{64}$' or encode(sha256(convert_to(v::text,'UTF8')),'hex') is distinct from p_version then raise exception 'Working revision execution version changed' using errcode='40001';end if;
 return newsroom_private.reserve_revision_proposal(p_request,p_actor,p_source,p_expected,v,p_characters);
end;$fn$;
revoke all on function newsroom_private.load_revision_translation_execution(uuid,uuid,text),newsroom_private.reserve_revision_translation_execution(uuid,uuid,uuid,text,text,integer) from public,anon,authenticated,service_role;
commit;
