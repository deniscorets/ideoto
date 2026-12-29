-- Pictures of a record. A file with neither a record nor an avatar behind it is thrown away after a day.
alter table file add column entry_id uuid references entry (id) on delete cascade;
alter table file add column removed_at timestamptz;
create index on file (entry_id);

-- The colour a tag got when it was first seen, so that it is the same on every device and does not change.
create table tag_color (
  user_id text not null references "user" (id) on delete cascade,
  tag text not null,
  color smallint not null,
  primary key (user_id, tag)
);
