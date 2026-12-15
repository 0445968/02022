\set ON_ERROR_STOP on
begin;
-- Use a non-default order to catch silent fallback.
update newsroom_private.homepage_arrangement set published='{"order":["shorts","breaking_news","lead","latest_news","editors_picks","most_read","podcast","featured_content","watch_live","section_features","across_the_islands","radio"],"mostRead":false}'::jsonb where singleton;
do $$begin if has_schema_privilege('anon','newsroom_private','USAGE') or has_table_privilege('anon','newsroom_private.homepage_arrangement','SELECT') or has_function_privilege('anon','public.staff_read_homepage_arranged()','EXECUTE') then raise exception 'Private arrangement exposed';end if;end$$;
set local role anon;
do $$declare p jsonb;begin p:=public.read_public_homepage_arrangement();if p->'order'->>0 is distinct from 'shorts' or p->>'mostRead' is distinct from 'false' then raise exception 'Anonymous reader did not receive published order';end if;end$$;
rollback;
