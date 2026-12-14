
create function newsroom_private.homepage_default_arrangement() returns jsonb language sql immutable set search_path='' as $$select '{"order":["breaking_news","lead","latest_news","editors_picks","most_read","podcast","featured_content","watch_live","shorts","section_features","across_the_islands","radio"],"mostRead":true}'::jsonb$$;
create function newsroom_private.valid_homepage_arrangement(p jsonb) returns boolean language sql immutable set search_path='' as $$
select case when jsonb_typeof(p)='object' and jsonb_typeof(p->'order')='array' and jsonb_typeof(p->'mostRead')='boolean' then
 (select count(*)=2 from jsonb_object_keys(p)) and
 (select count(*)=12 and count(distinct value)=12 and bool_and(jsonb_typeof(value)='string' and value <@ (newsroom_private.homepage_default_arrangement()->'order')) from jsonb_array_elements(p->'order'))
 else false end $$;
create table newsroom_private.homepage_arrangement(singleton boolean primary key check(singleton),draft jsonb not null check(newsroom_private.valid_homepage_arrangement(draft)),published jsonb not null check(newsroom_private.valid_homepage_arrangement(published)));
insert into newsroom_private.homepage_arrangement values(true,newsroom_private.homepage_default_arrangement(),newsroom_private.homepage_default_arrangement());
alter table newsroom_private.homepage_arrangement enable row level security;
revoke all on newsroom_private.homepage_arrangement from public,anon,authenticated,service_role;
alter table newsroom_private.homepage_versions add column arrangement jsonb not null default '{"order":["breaking_news","lead","latest_news","editors_picks","most_read","podcast","featured_content","watch_live","shorts","section_features","across_the_islands","radio"],"mostRead":true}'::jsonb check(newsroom_private.valid_homepage_arrangement(arrangement));
create function newsroom_private.read_homepage_arranged() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s jsonb; a newsroom_private.homepage_arrangement%rowtype;
begin
 s:=newsroom_private.read_homepage_visibility_versioned();
 select * into strict a from newsroom_private.homepage_arrangement where singleton;
 return s||jsonb_build_object('arrangement',a.draft,'publishedArrangement',a.published);
end $$;
create function newsroom_private.change_homepage_arranged(p_action text,p_expected integer,p_copy jsonb,p_restore integer,p_visibility jsonb,p_arrangement jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb; a newsroom_private.homepage_arrangement%rowtype; chosen jsonb;
begin
 if not newsroom_private.homepage_editor_allowed(p_action='publish') then raise exception 'Layout access denied' using errcode='42501';end if;
 if p_arrangement is not null and (p_action not in ('save','publish') or not newsroom_private.valid_homepage_arrangement(p_arrangement)) then raise exception 'Invalid arrangement' using errcode='22023';end if;
 perform pg_advisory_xact_lock(202611,2302);
 select * into strict a from newsroom_private.homepage_arrangement where singleton for update;
 if p_action='restore' then select arrangement into chosen from newsroom_private.homepage_versions where revision=p_restore;
 elsif p_action='revert' then chosen:=a.published;
 else chosen:=coalesce(p_arrangement,a.draft);end if;
 s:=newsroom_private.change_homepage_visibility_versioned(p_action,p_expected,p_copy,p_restore,p_visibility);
 if p_action='publish' then
 update newsroom_private.homepage_versions set arrangement=chosen where revision=(s->>'revision')::integer;
 update newsroom_private.homepage_arrangement set draft=chosen,published=chosen where singleton;
 else update newsroom_private.homepage_arrangement set draft=chosen where singleton;end if;
 return newsroom_private.read_homepage_arranged();
end $$;
create function newsroom_private.read_public_homepage_arrangement() returns jsonb language sql stable security definer set search_path='' as $$select published from newsroom_private.homepage_arrangement where singleton$$;
create function public.staff_read_homepage_arranged() returns jsonb language sql stable security invoker set search_path='' as $$select newsroom_private.read_homepage_arranged()$$;
create function public.staff_change_homepage_arranged(p_action text,p_expected integer,p_copy jsonb,p_restore integer,p_visibility jsonb,p_arrangement jsonb) returns jsonb language sql security invoker set search_path='' as $$select newsroom_private.change_homepage_arranged(p_action,p_expected,p_copy,p_restore,p_visibility,p_arrangement)$$;
create function public.read_public_homepage_arrangement() returns jsonb language sql stable security invoker set search_path='' as $$select newsroom_private.read_public_homepage_arrangement()$$;
revoke all on function newsroom_private.homepage_default_arrangement(),newsroom_private.valid_homepage_arrangement(jsonb),newsroom_private.read_homepage_arranged(),newsroom_private.change_homepage_arranged(text,integer,jsonb,integer,jsonb,jsonb),newsroom_private.read_public_homepage_arrangement(),public.staff_read_homepage_arranged(),public.staff_change_homepage_arranged(text,integer,jsonb,integer,jsonb,jsonb),public.read_public_homepage_arrangement() from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_homepage_arranged(),newsroom_private.change_homepage_arranged(text,integer,jsonb,integer,jsonb,jsonb),public.staff_read_homepage_arranged(),public.staff_change_homepage_arranged(text,integer,jsonb,integer,jsonb,jsonb) to authenticated;
grant execute on function newsroom_private.read_public_homepage_arrangement(),public.read_public_homepage_arrangement() to anon,authenticated;
