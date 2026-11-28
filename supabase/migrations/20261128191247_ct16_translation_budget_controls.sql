-- Candidate 58: audited Owner-only cap changes, never provider activation.
begin;
alter table newsroom_private.translation_budget_settings add column cap_revision integer not null default 0 check(cap_revision>=0);
create table newsroom_private.translation_budget_cap_events(
 revision integer primary key check(revision>0), actor uuid not null,
 previous_limits jsonb not null, next_limits jsonb not null,
 reason text not null check(length(btrim(reason)) between 12 and 500),
 changed_at timestamptz not null default clock_timestamp()
);
alter table newsroom_private.translation_budget_cap_events enable row level security;
revoke all on newsroom_private.translation_budget_cap_events from public,anon,authenticated,service_role;
create function newsroom_private.read_translation_budget_caps()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare cfg newsroom_private.translation_budget_settings%rowtype;
begin
 -- Reuse exact verified active indefinite Owner and newsroom access check.
 perform newsroom_private.read_translation_budget();
 select * into strict cfg from newsroom_private.translation_budget_settings where singleton;
 return jsonb_build_object('revision',cfg.cap_revision,'monthlyLimit',cfg.monthly_limit,'dailyActorLimit',cfg.daily_actor_limit,'requestLimit',cfg.request_limit);
end;$fn$;
create function newsroom_private.save_translation_budget_caps(p_expected integer,p_monthly integer,p_daily integer,p_request integer,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare cfg newsroom_private.translation_budget_settings%rowtype; before_caps jsonb; after_caps jsonb; a uuid:=auth.uid();
begin
 perform newsroom_private.read_translation_budget();
 if p_expected is null or p_expected<0 or p_expected>=2147483647 or p_monthly is null or p_monthly not between 1 and 1900000 or p_daily is null or p_daily not between 1 and p_monthly or p_request is null or p_request not between 1 and least(p_daily,50000) or p_reason is null or length(btrim(p_reason)) not between 12 and 500 or length(p_reason)>500 or p_reason~'[[:cntrl:]]' then raise exception 'Invalid translation budget limits' using errcode='22023';end if;
 select * into strict cfg from newsroom_private.translation_budget_settings where singleton for update;
 before_caps:=newsroom_private.read_translation_budget_caps();
 if cfg.cap_revision<>p_expected then raise exception 'Budget limits changed' using errcode='40001';end if;
 if cfg.monthly_limit=p_monthly and cfg.daily_actor_limit=p_daily and cfg.request_limit=p_request then raise exception 'Budget limits unchanged' using errcode='22023';end if;
 -- Same lock as reservation. No update to enabled; no refund or deletion.
 update newsroom_private.translation_budget_settings set monthly_limit=p_monthly,daily_actor_limit=p_daily,request_limit=p_request,cap_revision=cap_revision+1 where singleton;
 after_caps:=newsroom_private.read_translation_budget_caps();
 insert into newsroom_private.translation_budget_cap_events(revision,actor,previous_limits,next_limits,reason) values(cfg.cap_revision+1,a,before_caps,after_caps,btrim(p_reason));
 return after_caps;
end;$fn$;
create function public.staff_read_translation_budget_caps() returns jsonb language sql stable security invoker set search_path='' RETURN newsroom_private.read_translation_budget_caps();
create function public.staff_save_translation_budget_caps(p_expected integer,p_monthly integer,p_daily integer,p_request integer,p_reason text) returns jsonb language sql security invoker set search_path='' RETURN newsroom_private.save_translation_budget_caps(p_expected,p_monthly,p_daily,p_request,p_reason);
revoke all on function newsroom_private.read_translation_budget_caps(),newsroom_private.save_translation_budget_caps(integer,integer,integer,integer,text),public.staff_read_translation_budget_caps(),public.staff_save_translation_budget_caps(integer,integer,integer,integer,text) from public,anon,authenticated,service_role;
grant execute on function newsroom_private.read_translation_budget_caps(),newsroom_private.save_translation_budget_caps(integer,integer,integer,integer,text),public.staff_read_translation_budget_caps(),public.staff_save_translation_budget_caps(integer,integer,integer,integer,text) to authenticated;
commit;
