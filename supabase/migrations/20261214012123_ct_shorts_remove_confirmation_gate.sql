-- Publication remains restricted to approved editorial staff. Remove the extra per-short checkbox requirement without asserting consent.
alter table public.video_shorts drop constraint video_shorts_check;
alter table public.video_shorts add constraint video_shorts_publication_assets_check check(status<>'published' or (video_path is not null and cover_path is not null and published_at is not null));
