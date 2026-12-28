-- The place of a record in lists, larger is higher. Gaps leave room to move records between others.
alter table entry add column rank double precision not null default 0;
update entry set rank = o.n * 1024 from (select e.id, row_number() over (partition by p.user_id order by e.created_at, e.id) n from entry e join project p on p.id = e.project_id) o where o.id = entry.id;
-- A removed comment can be restored, like records and projects.
alter table comment add column removed_at timestamptz;
