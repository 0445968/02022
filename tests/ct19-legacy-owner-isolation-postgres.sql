-- Synthetic legacy-only rehearsal; all candidate DDL and fixture edits roll back.
\set ON_ERROR_STOP on
begin;
-- Existing legacy editor is an explicit TEST owner; second account has
-- historical authorship and editor flags before the candidate runs.
update public.profiles set is_author=true,is_editor=true where id='a1500000-0000-4000-8000-000000000002';
update public.stories set author_id='a1500000-0000-4000-8000-000000000002' where id='b1500000-0000-4000-8000-000000000002';
update public.stories set author_id='a1500000-0000-4000-8000-000000000002' where id='b1500000-0000-4000-8000-000000000001';
set local ct19.approved_owner_id='a1500000-0000-4000-8000-000000000001';
\ir ../supabase/staged/ct19_legacy_owner_lock.sql
do $fn$begin
 if (select count(*) from public.profiles where is_author or is_editor)<>1 then raise exception 'Legacy flags not restricted';end if;
 if (select count(*) from public.stories where author_id='a1500000-0000-4000-8000-000000000002')<>2 then raise exception 'Historical bylines altered';end if;
end;$fn$;
set local role authenticated;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000002';
do $fn$declare n integer;begin
 if exists(select 1 from public.stories where status<>'published' or access_level<>'public') then raise exception 'Nonowner saw private story';end if;
 if exists(select 1 from public.story_revisions) or exists(select 1 from public.story_versions) then raise exception 'Nonowner saw revision/history';end if;
 update public.stories set headline='Forbidden edit' where id='b1500000-0000-4000-8000-000000000001';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'Nonowner edited live story';end if;
 begin perform public.publish_story_revision('b1500000-0000-4000-8000-000000000001','a1500000-0000-4000-8000-000000000002');raise exception 'Nonowner published';exception when insufficient_privilege then null;end;
 begin
 update public.profiles set is_editor=true where id='a1500000-0000-4000-8000-000000000002';
 if exists(select 1 from public.profiles where id='a1500000-0000-4000-8000-000000000002' and is_editor) then raise exception 'Self promotion accepted';end if;
 exception when insufficient_privilege then null;end;
end;$fn$;
set local request.jwt.claim.sub='a1500000-0000-4000-8000-000000000001';
do $fn$declare n integer;begin
 if not exists(select 1 from public.stories where id='b1500000-0000-4000-8000-000000000002') or not exists(select 1 from public.story_revisions where story_id='b1500000-0000-4000-8000-000000000001') then raise exception 'Owner draft/revision access lost';end if;
 update public.stories set headline='Owner synthetic edit' where id='b1500000-0000-4000-8000-000000000002';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Owner edit denied';end if;
end;$fn$;
reset role;
set local role anon;
set local request.jwt.claim.sub='';
do $fn$begin
 if (select count(*) from public.stories)<>1 or exists(select 1 from public.stories where access_level<>'public' or status<>'published') then raise exception 'Public story visibility wrong';end if;
 if exists(select 1 from public.story_revisions) then raise exception 'Anonymous saw revision';end if;
end;$fn$;
reset role;
rollback;
