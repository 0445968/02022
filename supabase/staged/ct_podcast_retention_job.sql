-- Separate explicit operator activation, not part of automatic migrations.
-- Run as trusted database owner only after validating pg_cron in target.
begin;
do $$
begin
 if not exists(select 1 from pg_extension where extname='pg_cron') then
  raise exception 'pg_cron must be reviewed and enabled separately';
 end if;
 if to_regprocedure('newsroom_private.prune_podcast_playback_receipts()') is null then
  raise exception 'Apply multimedia maintenance candidate first';
 end if;
 if exists(select 1 from cron.job where jobname='ct-podcast-receipt-retention' and username<>current_user) then
  raise exception 'Retention job owned by another role';
 end if;
end $$;
select cron.schedule('ct-podcast-receipt-retention','17 3 * * *','select newsroom_private.prune_podcast_playback_receipts();');
commit;
