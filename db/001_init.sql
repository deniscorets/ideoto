-- Accounts and sessions, in the shape better-auth expects.
create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null, "username" text unique, "role" text, "banned" boolean, "banReason" text, "banExpires" timestamptz);
create table "session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade, "impersonatedBy" text);
create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);
create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create index "session_userId_idx" on "session" ("userId");
create index "account_userId_idx" on "account" ("userId");
create index "verification_identifier_idx" on "verification" ("identifier");

-- removed_at marks a record the user has deleted and can still restore.
create table project (
  id uuid primary key,
  user_id text not null references "user" (id) on delete cascade,
  name text not null,
  about text not null default '',
  icon text not null,
  color text not null,
  photo text,
  created_at timestamptz not null default clock_timestamp(),
  removed_at timestamptz
);
create index on project (user_id);

create table entry (
  id uuid primary key,
  project_id uuid not null references project (id) on delete cascade,
  status text not null check (status in ('idea', 'planned', 'doing', 'done')),
  title text not null,
  text text not null default '',
  created_at timestamptz not null default clock_timestamp(),
  removed_at timestamptz
);
create index on entry (project_id);

create table comment (
  id uuid primary key,
  entry_id uuid not null references entry (id) on delete cascade,
  text text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index on comment (entry_id);

-- Avatars and project covers.
create table file (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user" (id) on delete cascade,
  data bytea not null,
  created_at timestamptz not null default clock_timestamp()
);
create index on file (user_id);
