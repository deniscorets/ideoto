-- Notes: free text, in a project or on their own. The first line serves as the title.
create table memo (
  id uuid primary key,
  user_id text not null references "user" (id) on delete cascade,
  project_id uuid references project (id) on delete cascade,
  format text not null check (format in ('text', 'markdown')),
  text text not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  removed_at timestamptz
);
create index on memo (user_id);
create index on memo (project_id);
