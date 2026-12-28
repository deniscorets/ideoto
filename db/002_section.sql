-- Sections group records inside a project. A section exists as long as some record names it.
alter table entry add column section text not null default '';
