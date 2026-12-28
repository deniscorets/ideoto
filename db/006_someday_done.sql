-- Records put aside for some other time.
alter table entry drop constraint entry_status_check;
alter table entry add constraint entry_status_check check (status in ('idea', 'planned', 'doing', 'done', 'someday'));
-- When a record was finished. Unknown for those finished before this column appeared.
alter table entry add column done_at timestamptz;
