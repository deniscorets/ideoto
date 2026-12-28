-- Projects no longer have covers. Uploaded pictures that are not somebody's avatar go too.
alter table project drop column photo;
delete from file f where not exists (select 1 from "user" where image = '/api/files/' || f.id);
