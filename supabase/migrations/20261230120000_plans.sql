create schema private;
grant usage on schema private to authenticated;

create type public.role as enum ('host', 'editor', 'viewer');
create type public.vote_kind as enum ('up', 'love', 'must');
create type public.category as enum (
  'food', 'nature', 'culture', 'nightlife', 'shopping', 'stay', 'activity', 'transport', 'other'
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  archived_at timestamptz,
  changed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.members (
  plan_id uuid not null references public.plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.role not null,
  joined_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);
create index on public.members (user_id);

create table public.invites (
  plan_id uuid primary key references public.plans (id) on delete cascade,
  pin text not null unique check (pin ~ '^\d{6}$'),
  role public.role not null default 'editor' check (role <> 'host')
);

create table private.wrong_pins (
  user_id uuid not null references auth.users (id) on delete cascade,
  tried_at timestamptz not null default now()
);
create index on private.wrong_pins (user_id, tried_at);

-- No plan means it's saved just for the person who added it.
create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid references public.plans (id) on delete cascade,
  added_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  note text not null default '' check (char_length(note) <= 1000),
  link text check (link ~* '^https?://' and char_length(link) <= 2000),
  category public.category not null default 'other',
  place text check (char_length(place) <= 200),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  photo text check (photo like id::text || '/%'),
  created_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);
create index on public.ideas (plan_id);
create index on public.ideas (added_by);

create table public.votes (
  idea_id uuid not null references public.ideas (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind public.vote_kind not null,
  primary key (idea_id, user_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas (id) on delete cascade,
  author uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reply_to uuid,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  unique (id, idea_id),
  foreign key (reply_to, idea_id) references public.comments (id, idea_id) on delete cascade
);
create index on public.comments (idea_id);

create table public.reactions (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 8),
  primary key (comment_id, user_id, emoji)
);

-- Who can do what. These skip row security so the policies don't loop.

create function private.my_role(plan uuid) returns public.role
language sql stable security definer set search_path = '' as $$
  select role from public.members where plan_id = plan and user_id = auth.uid();
$$;

create function private.can_edit(plan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.members m join public.plans p on p.id = m.plan_id
    where m.plan_id = plan and m.user_id = auth.uid()
      and m.role in ('host', 'editor') and p.archived_at is null
  );
$$;

create function private.can_see_idea(idea uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.ideas
    where id = idea
      and (private.my_role(plan_id) is not null or (plan_id is null and added_by = auth.uid()))
  );
$$;

create function private.can_edit_idea(idea uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.ideas
    where id = idea
      and (private.can_edit(plan_id) or (plan_id is null and added_by = auth.uid()))
  );
$$;

create function private.can_talk(idea uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_see_idea(idea) and not exists (
    select from public.ideas i join public.plans p on p.id = i.plan_id
    where i.id = idea and p.archived_at is not null
  );
$$;

create function private.hosts_idea(idea uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.ideas where id = idea and private.my_role(plan_id) = 'host'
  );
$$;

create function private.idea_of(comment uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select idea_id from public.comments where id = comment;
$$;

create function private.knows(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.members where user_id = person and private.my_role(plan_id) is not null
  ) or exists (
    select from public.ideas where added_by = person and private.my_role(plan_id) is not null
  ) or exists (
    select from public.comments c join public.ideas i on i.id = c.idea_id
    where c.author = person and private.my_role(i.plan_id) is not null
  );
$$;

create function private.photo_idea(path text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.ideas where id::text = split_part(path, '/', 1);
$$;

-- PINs

create function private.fresh_pin() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  fresh text;
begin
  loop
    fresh := lpad(
      ((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text,
      6, '0');
    exit when not exists (select from public.invites where pin = fresh);
  end loop;
  return fresh;
end;
$$;

create function public.create_plan(name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  plan uuid;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  insert into public.plans (name) values (trim(create_plan.name)) returning id into plan;
  insert into public.members (plan_id, user_id, role) values (plan, auth.uid(), 'host');
  insert into public.invites (plan_id, pin) values (plan, private.fresh_pin());
  return plan;
end;
$$;

create function public.new_pin(plan uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  fresh text := private.fresh_pin();
begin
  if private.my_role(plan) is distinct from 'host' then raise insufficient_privilege; end if;
  insert into public.invites (plan_id, pin) values (plan, fresh)
  on conflict (plan_id) do update set pin = excluded.pin;
  return fresh;
end;
$$;

-- Wrong tries are returned, not raised, because an error would undo the count.
create function public.join_plan(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  invite public.invites;
begin
  if me is null then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));

  if (select count(*) from private.wrong_pins
      where user_id = me and tried_at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('problem', 'too_many');
  end if;

  select i.* into invite from public.invites i join public.plans p on p.id = i.plan_id
  where i.pin = join_plan.pin and p.archived_at is null;

  if invite.plan_id is null then
    insert into private.wrong_pins (user_id) values (me);
    return jsonb_build_object('problem', 'wrong_pin');
  end if;

  insert into public.members (plan_id, user_id, role)
  values (invite.plan_id, me, invite.role) on conflict do nothing;
  return jsonb_build_object('plan', invite.plan_id);
end;
$$;

-- Someone removed or moved to viewer still remembers the old PIN.
create function private.change_pin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' or old.user_id is distinct from auth.uid() then
    update public.invites set pin = private.fresh_pin()
    where plan_id = old.plan_id and exists (select from public.plans where id = old.plan_id);
  end if;
  return null;
end;
$$;

create trigger change_pin after delete or update of role on public.members
  for each row execute function private.change_pin();

-- Phones listen to the plan row only, so any change inside a plan has to touch it.

create function private.touch_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  before jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  after jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  idea uuid;
begin
  if tg_table_name = 'reactions' then
    idea := private.idea_of((coalesce(after, before) ->> 'comment_id')::uuid);
  else
    idea := (coalesce(after, before) ->> 'idea_id')::uuid;
  end if;
  update public.plans set changed_at = clock_timestamp()
  where id in (
    (before ->> 'plan_id')::uuid,
    (after ->> 'plan_id')::uuid,
    (select plan_id from public.ideas where id = idea)
  );
  return null;
end;
$$;

create trigger touch after insert or update or delete on public.members
  for each row execute function private.touch_plan();
create trigger touch after insert or update or delete on public.ideas
  for each row execute function private.touch_plan();
create trigger touch after insert or update or delete on public.votes
  for each row execute function private.touch_plan();
create trigger touch after insert or update or delete on public.comments
  for each row execute function private.touch_plan();
create trigger touch after insert or delete on public.reactions
  for each row execute function private.touch_plan();

alter publication supabase_realtime add table public.plans;

-- Everything below is closed unless a rule opens it.

alter table public.plans enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.ideas enable row level security;
alter table public.votes enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table private.wrong_pins enable row level security;

revoke all on public.plans, public.members, public.invites, public.ideas, public.votes,
  public.comments, public.reactions from anon, authenticated;
revoke all on private.wrong_pins from public, anon, authenticated;

grant select, delete on public.plans, public.members, public.invites, public.ideas,
  public.votes, public.comments, public.reactions to authenticated;
grant update (name, archived_at) on public.plans to authenticated;
grant update (role) on public.members, public.invites to authenticated;
grant insert (plan_id, name, note, link, category, place, lat, lng),
  update (plan_id, name, note, link, category, place, lat, lng, photo)
  on public.ideas to authenticated;
grant insert (idea_id, kind), update (kind) on public.votes to authenticated;
grant insert (idea_id, reply_to, body), update (body) on public.comments to authenticated;
grant insert (comment_id, emoji) on public.reactions to authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role, private.can_edit, private.can_see_idea,
  private.can_edit_idea, private.can_talk, private.hosts_idea, private.idea_of, private.knows,
  private.photo_idea to authenticated;
revoke execute on function public.create_plan, public.new_pin, public.join_plan
  from public, anon;
grant execute on function public.create_plan, public.new_pin, public.join_plan to authenticated;

create policy "read people in my plans" on public.profiles
  for select to authenticated using (private.knows(id));

create policy "members read" on public.plans
  for select to authenticated using (private.my_role(id) is not null);
create policy "host changes" on public.plans
  for update to authenticated using (private.my_role(id) = 'host');
create policy "host deletes" on public.plans
  for delete to authenticated using (private.my_role(id) = 'host');

create policy "members read" on public.members
  for select to authenticated using (private.my_role(plan_id) is not null);
create policy "host changes roles" on public.members
  for update to authenticated
  using (private.my_role(plan_id) = 'host' and role <> 'host')
  with check (role <> 'host');
create policy "host removes, others leave" on public.members
  for delete to authenticated
  using (role <> 'host' and (user_id = (select auth.uid()) or private.my_role(plan_id) = 'host'));

create policy "host and editors read" on public.invites
  for select to authenticated using (private.my_role(plan_id) in ('host', 'editor'));
create policy "host changes" on public.invites
  for update to authenticated using (private.my_role(plan_id) = 'host');
create policy "host cancels" on public.invites
  for delete to authenticated using (private.my_role(plan_id) = 'host');

create policy "read" on public.ideas
  for select to authenticated
  using (private.my_role(plan_id) is not null
    or (plan_id is null and added_by = (select auth.uid())));
create policy "add" on public.ideas
  for insert to authenticated
  with check (added_by = (select auth.uid()) and (plan_id is null or private.can_edit(plan_id)));
create policy "change" on public.ideas
  for update to authenticated
  using (private.can_edit(plan_id) or (plan_id is null and added_by = (select auth.uid())))
  with check (private.can_edit(plan_id) or (plan_id is null and added_by = (select auth.uid())));
create policy "delete" on public.ideas
  for delete to authenticated
  using (private.can_edit(plan_id) or (plan_id is null and added_by = (select auth.uid())));

create policy "read" on public.votes
  for select to authenticated using (private.can_see_idea(idea_id));
create policy "vote" on public.votes
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_talk(idea_id));
create policy "change mind" on public.votes
  for update to authenticated
  using (user_id = (select auth.uid()) and private.can_talk(idea_id));
create policy "take back" on public.votes
  for delete to authenticated
  using (user_id = (select auth.uid()) and private.can_talk(idea_id));

create policy "read" on public.comments
  for select to authenticated using (private.can_see_idea(idea_id));
create policy "write" on public.comments
  for insert to authenticated
  with check (author = (select auth.uid()) and private.can_talk(idea_id));
create policy "edit own" on public.comments
  for update to authenticated
  using (author = (select auth.uid()) and private.can_talk(idea_id));
create policy "delete own, or as host" on public.comments
  for delete to authenticated
  using ((author = (select auth.uid()) and private.can_talk(idea_id))
    or private.hosts_idea(idea_id));

create policy "read" on public.reactions
  for select to authenticated using (private.can_see_idea(private.idea_of(comment_id)));
create policy "react" on public.reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_talk(private.idea_of(comment_id)));
create policy "take back" on public.reactions
  for delete to authenticated
  using (user_id = (select auth.uid()) and private.can_talk(private.idea_of(comment_id)));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

create policy "see photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and private.can_see_idea(private.photo_idea(name)));
create policy "add photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and private.can_edit_idea(private.photo_idea(name)));
create policy "delete photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and private.can_edit_idea(private.photo_idea(name)));
