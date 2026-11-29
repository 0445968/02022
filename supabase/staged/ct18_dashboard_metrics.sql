-- CT18-D3 candidate: exact scoped dashboard totals. No analytics collection or provider activation.
begin;
create function newsroom_private.read_dashboard_metrics(p_mode text)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); member uuid; is_owner boolean; weekly bigint; pending bigint; assignments bigint; comments bigint; users_count bigint; subscribers bigint; library jsonb; inventory jsonb;
begin
 if p_mode is null or p_mode not in ('team','personal') then raise exception 'Invalid dashboard mode' using errcode='22023';end if;
 if not coalesce(public.staff_invite_verified_identity(actor) and newsroom_private.has_staff_permission('newsroom.access') and newsroom_private.has_staff_permission('story.view_all'),false) then raise exception 'Dashboard unavailable' using errcode='42501';end if;
 member:=newsroom_private.work_actor();
 if member is null then raise exception 'Dashboard unavailable' using errcode='42501';end if;
 select exists(select 1 from public.staff_memberships m join public.staff_member_roles r on r.membership_id=m.id join public.staff_role_presets p on p.id=r.role_preset_id
 where m.id=member and m.member_type='employee' and m.expires_at is null and r.expires_at is null and p.role_key='owner') into is_owner;
 select count(*) filter(where s.created_at >= (date_trunc('week',statement_timestamp() at time zone 'America/Bogota') at time zone 'America/Bogota')),
 count(*) filter(where s.status='in_review') into weekly,pending
 from public.stories s where newsroom_private.has_staff_permission('story.view_all',s.id)
 and (p_mode='team' or s.author_id=actor or s.created_by=actor or exists(select 1 from public.staff_story_assignments a where a.story_id=s.id and a.membership_id=member and a.status='active'));
 if newsroom_private.work_permission(member,case when p_mode='team' then 'assignment.view_team' else 'assignment.view_assigned' end,p_mode='personal') then
  select count(*) into assignments from newsroom_private.work_assignments a where a.status in ('assigned','in_progress','blocked')
  and (p_mode='team' or exists(select 1 from newsroom_private.work_assignment_members am where am.assignment_id=a.id and am.membership_id=member));
 end if;
 if p_mode='team' and is_owner then
  -- Organization totals are restricted to the verified indefinite Owner.
  select count(*) into comments from public.comments c where c.status='pending' and newsroom_private.comment_scope_allowed(c.story_id,'read');
  select count(*) into users_count from auth.users u where public.staff_invite_verified_identity(u.id);
  select count(distinct n.account_id) into subscribers from newsroom_private.newsletter_subscriptions n
   join auth.users u on u.id=n.account_id where n.status='active' and lower(n.email)=lower(u.email)
   and public.staff_invite_verified_identity(u.id) and not exists(select 1 from newsroom_private.newsletter_suppressions x where x.email_hash=newsroom_private.newsletter_email_hash(n.email));
  if newsroom_private.has_staff_permission('media.view_all') then
   select jsonb_build_object('assetCount',count(*),'knownBytes',coalesce(sum(greatest(file_size,0)) filter(where file_size is not null and file_size>=0),0),'knownCount',count(*) filter(where file_size is not null and file_size>=0),'unknownCount',count(*) filter(where file_size is null or file_size<0))
   into library from public.media_assets where newsroom_private.has_staff_permission('media.view_all',null,uploaded_by);
   -- Managed Storage metadata is the recorded object size, not the plan quota.
   -- JSON extraction also supports the synthetic legacy fixture lacking metadata.
   with objects as (
    select bucket_id,case when (to_jsonb(o)->'metadata'->>'size') ~ '^[0-9]{1,15}
  end if;
 end if;
 return jsonb_build_object('weeklyStories',weekly,'activeAssignments',assignments,'pendingComments',comments,'users',users_count,'pendingArticles',pending,'activeAds',null,'subscribers',subscribers,'siteVisitors',null,'library',library);
end;$fn$;
create function public.staff_read_dashboard_metrics(p_mode text) returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.read_dashboard_metrics(p_mode) $fn$;
revoke all on function newsroom_private.read_dashboard_metrics(text),public.staff_read_dashboard_metrics(text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_dashboard_metrics(text),public.staff_read_dashboard_metrics(text) to authenticated;
commit;
 then (to_jsonb(o)->'metadata'->>'size')::bigint else null end as bytes
    from storage.objects o where bucket_id in ('media','media-drafts')
   ), totals as (
    select bucket_id,count(*) as object_count,count(bytes) as known_count,coalesce(sum(bytes),0) as known_bytes from objects group by bucket_id
   )
   select coalesce(jsonb_agg(jsonb_build_object('bucket',bucket_id,'objectCount',object_count,'knownCount',known_count,'knownBytes',known_bytes) order by bucket_id),'[]'::jsonb) into inventory from totals;
   library:=library||jsonb_build_object('inventory',inventory);
  end if;
 end if;
 return jsonb_build_object('weeklyStories',weekly,'activeAssignments',assignments,'pendingComments',comments,'users',users_count,'pendingArticles',pending,'activeAds',null,'subscribers',subscribers,'siteVisitors',null,'library',library);
end;$fn$;
create function public.staff_read_dashboard_metrics(p_mode text) returns jsonb language sql stable security invoker set search_path='' as $fn$ select newsroom_private.read_dashboard_metrics(p_mode) $fn$;
revoke all on function newsroom_private.read_dashboard_metrics(text),public.staff_read_dashboard_metrics(text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_dashboard_metrics(text),public.staff_read_dashboard_metrics(text) to authenticated;
commit;
