-- Lower explicit positions appear first; unassigned shorts retain chronological order.
alter table public.video_shorts add column display_position integer check (display_position is null or display_position between 1 and 999);
create index video_shorts_display_order_idx on public.video_shorts(language,display_position asc nulls last,published_at desc,id) where status='published';
