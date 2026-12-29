-- Changes needed in something that is already there.
alter table entry drop constraint entry_status_check;
alter table entry add constraint entry_status_check check (status in ('idea', 'planned', 'doing', 'fix', 'done', 'someday'));
