begin;
create extension if not exists pg_cron;
select cron.schedule('clear-talks-owner-publication','* * * * *','select newsroom_private.run_owner_queue()');
commit;
