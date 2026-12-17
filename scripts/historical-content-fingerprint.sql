-- Run only against an explicitly verified database. Read-only snapshot.
-- Compare pre/post in an isolated, quiescent restore. Do not include new rows
-- created by test fixtures; run both snapshots before synthetic writes.
-- Outputs counts and hashes only; no story text, secrets or identities.
-- Storage metadata fingerprint is NOT proof of underlying file byte integrity.
begin isolation level repeatable read read only;
set local timezone = 'UTC';
set local statement_timeout = '60s';
with records as (
 select 'stories' as relation, to_jsonb(s) as row_data from public.stories s
 union all select 'story_versions',to_jsonb(s) from public.story_versions s
 union all select 'story_revisions',to_jsonb(s) from public.story_revisions s
 union all select 'story_categories',to_jsonb(s) from public.story_categories s
 union all select 'story_tags',to_jsonb(s) from public.story_tags s
 union all select 'media_assets',to_jsonb(s) from public.media_assets s
 union all select 'storage.objects',to_jsonb(s) from storage.objects s
), relations(relation) as (values ('stories'),('story_versions'),('story_revisions'),('story_categories'),('story_tags'),('media_assets'),('storage.objects'))
select r.relation,count(a.row_data) as row_count,
 encode(sha256(convert_to(coalesce(jsonb_agg(a.row_data order by a.row_data::text collate "C") filter (where a.row_data is not null),'[]'::jsonb)::text,'UTF8')),'hex') as fingerprint
from relations r left join records a using(relation)
group by r.relation order by r.relation;
select count(*) as stories,
 count(*) filter(where status='published') as published,
 count(*) filter(where originally_published_at is not null) as has_original_date
from public.stories;
rollback;
