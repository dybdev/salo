create schema salo_private;
revoke all on schema salo_private from public, anon, authenticated;

create table salo_private.trips (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);

create table salo_private.members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references salo_private.trips(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  role text not null check (role in ('organizer', 'member')),
  position integer not null check (position >= 0),
  unique (trip_id, user_id),
  unique (trip_id, position),
  unique (id, trip_id)
);

create index members_user_id_idx on salo_private.members (user_id);
create unique index members_one_organizer_idx on salo_private.members (trip_id) where role = 'organizer';

create table salo_private.bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null unique references salo_private.trips(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  target_centavos integer not null check (target_centavos > 0),
  due_on date not null,
  booked_at timestamptz,
  unique (id, trip_id)
);

create table salo_private.shares (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  booking_id uuid not null,
  member_id uuid not null,
  amount_centavos integer not null check (amount_centavos > 0),
  foreign key (booking_id, trip_id) references salo_private.bookings (id, trip_id) on delete cascade,
  foreign key (member_id, trip_id) references salo_private.members (id, trip_id) on delete cascade,
  unique (booking_id, member_id)
);

create table salo_private.payments (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references salo_private.shares(id) on delete cascade,
  request_id uuid not null,
  amount_centavos integer not null check (amount_centavos > 0),
  method text not null check (method in ('gcash', 'maya', 'cash', 'bank', 'other')),
  status text not null default 'reported' check (status in ('reported', 'confirmed', 'rejected')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((status = 'reported') = (resolved_at is null)),
  unique (share_id, request_id)
);

create table salo_private.invites (
  token_hash bytea primary key,
  member_id uuid not null references salo_private.members(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz
);

create index invites_member_id_idx on salo_private.invites (member_id);

create table salo_private.wallets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('gcash', 'maya')),
  recipient_name text not null check (char_length(btrim(recipient_name)) between 1 and 100),
  account_hint text check (char_length(account_hint) between 1 and 100),
  qr_path text,
  check (account_hint is not null or qr_path is not null),
  unique (owner_id, provider)
);

create index wallets_qr_path_idx on salo_private.wallets (qr_path) where qr_path is not null;

-- Application writes go through the authenticated RPCs below. Private tables
-- deliberately have no client policies or direct privileges.
alter table salo_private.trips enable row level security;
alter table salo_private.members enable row level security;
alter table salo_private.bookings enable row level security;
alter table salo_private.shares enable row level security;
alter table salo_private.payments enable row level security;
alter table salo_private.invites enable row level security;
alter table salo_private.wallets enable row level security;
revoke all on all tables in schema salo_private from public, anon, authenticated;

create table public.waitlist (
  email text primary key check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  created_at timestamptz not null default now()
);

alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated;
grant insert, select on public.waitlist to service_role;

create function salo_private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Sign in to continue.' using errcode = '42501';
  end if;
  return current_user_id;
end;
$$;

create function salo_private.require_membership(p_trip_id uuid, p_user_id uuid)
returns salo_private.members
language plpgsql
stable
set search_path = ''
as $$
declare
  viewer salo_private.members;
begin
  select m.* into viewer
  from salo_private.members m
  where m.trip_id = p_trip_id and m.user_id = p_user_id;

  if not found then
    raise exception 'You do not have access to this trip.' using errcode = '42501';
  end if;
  return viewer;
end;
$$;

create function salo_private.payment_json(p_payment salo_private.payments)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select to_jsonb(p_payment) - 'request_id';
$$;

create function salo_private.wallet_json(p_wallet salo_private.wallets)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select to_jsonb(p_wallet) - 'owner_id';
$$;

create function salo_private.confirmed_total(p_booking_id uuid)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(p.amount_centavos), 0)
  from salo_private.shares s
  join salo_private.payments p on p.share_id = s.id
  where s.booking_id = p_booking_id and p.status = 'confirmed';
$$;

create function salo_private.trip_summary(p_trip_id uuid, p_viewer salo_private.members)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id,
    'name', t.name,
    'booking_id', b.id,
    'booking_name', b.name,
    'target_centavos', b.target_centavos,
    'due_on', b.due_on,
    'confirmed_centavos', totals.confirmed_centavos,
    'remaining_centavos', b.target_centavos - totals.confirmed_centavos,
    'status', case
      when b.booked_at is not null then 'booked'
      when totals.confirmed_centavos >= b.target_centavos then 'funded'
      else 'collecting'
    end,
    'viewer_role', p_viewer.role,
    'viewer_member_id', p_viewer.id,
    'member_count', (select count(*) from salo_private.members m where m.trip_id = t.id),
    'created_at', t.created_at
  )
  from salo_private.trips t
  join salo_private.bookings b on b.trip_id = t.id
  cross join lateral (select salo_private.confirmed_total(b.id) as confirmed_centavos) totals
  where t.id = p_trip_id;
$$;

create function public.salo_list_trips()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(salo_private.trip_summary(t.id, m) order by t.created_at desc, t.id), '[]'::jsonb)
  from salo_private.members m
  join salo_private.trips t on t.id = m.trip_id
  where m.user_id = salo_private.require_user();
$$;

create function public.salo_get_trip(p_trip_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer salo_private.members := salo_private.require_membership(p_trip_id, salo_private.require_user());
  trip jsonb := salo_private.trip_summary(p_trip_id, viewer);
  visible_members jsonb;
  visible_shares jsonb;
  visible_payments jsonb;
  recipient_wallets jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'display_name', m.display_name, 'role', m.role, 'claimed', m.user_id is not null
  ) order by m.position), '[]'::jsonb) into visible_members
  from salo_private.members m
  where m.trip_id = p_trip_id and (viewer.role = 'organizer' or m.id = viewer.id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'member_id', m.id,
    'display_name', m.display_name,
    'amount_centavos', s.amount_centavos,
    'confirmed_centavos', totals.confirmed_centavos,
    'reported_centavos', totals.reported_centavos,
    'remaining_centavos', s.amount_centavos - totals.confirmed_centavos
  ) order by m.position), '[]'::jsonb) into visible_shares
  from salo_private.shares s
  join salo_private.members m on m.id = s.member_id
  cross join lateral (
    select coalesce(sum(p.amount_centavos) filter (where p.status = 'confirmed'), 0) as confirmed_centavos,
      coalesce(sum(p.amount_centavos) filter (where p.status = 'reported'), 0) as reported_centavos
    from salo_private.payments p
    where p.share_id = s.id
  ) totals
  where s.trip_id = p_trip_id and (viewer.role = 'organizer' or m.id = viewer.id);

  select coalesce(jsonb_agg(salo_private.payment_json(p) order by p.created_at desc, p.id), '[]'::jsonb)
    into visible_payments
  from salo_private.payments p
  join salo_private.shares s on s.id = p.share_id
  where s.trip_id = p_trip_id and (viewer.role = 'organizer' or s.member_id = viewer.id);

  select coalesce(jsonb_agg(salo_private.wallet_json(w) order by w.provider), '[]'::jsonb) into recipient_wallets
  from salo_private.wallets w
  join salo_private.trips t on t.organizer_id = w.owner_id
  where t.id = p_trip_id;

  return trip || jsonb_build_object(
    'members', visible_members,
    'shares', visible_shares,
    'payments', visible_payments,
    'wallets', recipient_wallets
  );
end;
$$;

create function public.salo_create_trip(
  p_name text, p_booking_name text, p_target_centavos integer, p_due_on date, p_members text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester_id uuid := salo_private.require_user();
  new_trip_id uuid;
  new_booking_id uuid;
  guest_count integer := coalesce(cardinality(p_members), 0);
  member_count integer := guest_count + 1;
begin
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100
    or p_booking_name is null or char_length(btrim(p_booking_name)) not between 1 and 100
    or guest_count not between 1 and 49
    or p_target_centavos is null or p_target_centavos < member_count
    or p_due_on is null or not isfinite(p_due_on) then
    raise exception 'Enter a trip, booking, amount, due date and 1 to 49 guests.' using errcode = '22023';
  end if;

  if exists (
    select 1 from unnest(p_members) as guests(name)
    where name is null or char_length(btrim(name)) not between 1 and 80
  ) then
    raise exception 'Each guest needs a name.' using errcode = '22023';
  end if;

  insert into salo_private.trips (organizer_id, name)
    values (requester_id, btrim(p_name)) returning id into new_trip_id;
  insert into salo_private.bookings (trip_id, name, target_centavos, due_on)
    values (new_trip_id, btrim(p_booking_name), p_target_centavos, p_due_on) returning id into new_booking_id;
  insert into salo_private.members (trip_id, user_id, display_name, role, position)
    values (new_trip_id, requester_id, 'Organizer', 'organizer', 0);
  insert into salo_private.members (trip_id, display_name, role, position)
    select new_trip_id, btrim(guests.name), 'member', guests.position
    from unnest(p_members) with ordinality as guests(name, position);
  insert into salo_private.shares (trip_id, booking_id, member_id, amount_centavos)
    select m.trip_id, new_booking_id, m.id,
      p_target_centavos / member_count + case when m.position < p_target_centavos % member_count then 1 else 0 end
    from salo_private.members m
    where m.trip_id = new_trip_id;

  return public.salo_get_trip(new_trip_id);
end;
$$;

create function public.salo_create_invite(p_trip_id uuid, p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester_id uuid := salo_private.require_user();
  invited_member salo_private.members;
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  expiration timestamptz := now() + interval '7 days';
begin
  select m.* into invited_member
  from salo_private.members m
  join salo_private.trips t on t.id = m.trip_id
  where m.id = p_member_id and t.id = p_trip_id and t.organizer_id = requester_id and m.role = 'member'
  for update of m;

  if not found then
    raise exception 'Only the organizer can invite a trip member.' using errcode = '42501';
  end if;

  if invited_member.user_id is not null then
    raise exception 'This trip member has already joined.' using errcode = '22023';
  end if;

  update salo_private.invites i
    set revoked_at = now()
    where i.member_id = p_member_id and i.used_at is null and i.revoked_at is null;
  insert into salo_private.invites (token_hash, member_id, expires_at)
    values (sha256(convert_to(token, 'UTF8')), p_member_id, expiration);

  return jsonb_build_object('token', token, 'expires_at', expiration, 'member_id', p_member_id, 'trip_id', p_trip_id);
end;
$$;

create function public.salo_claim_invite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimant_id uuid := salo_private.require_user();
  token_hash_value bytea;
  invite salo_private.invites;
  invited_member salo_private.members;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception 'This invite is invalid or expired.' using errcode = '22023';
  end if;
  token_hash_value := sha256(convert_to(p_token, 'UTF8'));

  select m.* into invited_member
  from salo_private.invites i
  join salo_private.members m on m.id = i.member_id
  where i.token_hash = token_hash_value
  for update of m;

  select i.* into invite from salo_private.invites i where i.token_hash = token_hash_value;
  if not found or invite.revoked_at is not null or invite.expires_at <= now() or invited_member.id is null then
    raise exception 'This invite is invalid or expired.' using errcode = '22023';
  end if;

  if invite.used_at is not null or invited_member.user_id is not null then
    if invited_member.user_id = claimant_id then
      return public.salo_get_trip(invited_member.trip_id);
    end if;
    raise exception 'This invite has already been used.' using errcode = '22023';
  end if;

  if exists (
    select 1 from salo_private.members m where m.trip_id = invited_member.trip_id and m.user_id = claimant_id
  ) then
    raise exception 'You already have a place in this trip.' using errcode = '23505';
  end if;

  update salo_private.members set user_id = claimant_id where id = invited_member.id;
  update salo_private.invites set used_at = now() where token_hash = token_hash_value;
  return public.salo_get_trip(invited_member.trip_id);
end;
$$;

create function public.salo_report_payment(
  p_share_id uuid, p_amount_centavos integer, p_method text, p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester_id uuid := salo_private.require_user();
  share salo_private.shares;
  payment salo_private.payments;
  reserved_centavos bigint;
  organizer_recorded boolean;
begin
  if p_amount_centavos is null or p_amount_centavos <= 0 or p_request_id is null
    or p_method is null or p_method not in ('gcash', 'maya', 'cash', 'bank', 'other') then
    raise exception 'Enter a valid amount and payment method.' using errcode = '22023';
  end if;

  select s.* into share
  from salo_private.shares s
  join salo_private.members m on m.id = s.member_id
  join salo_private.bookings b on b.id = s.booking_id
  join salo_private.trips t on t.id = s.trip_id
  where s.id = p_share_id and (m.user_id = requester_id or t.organizer_id = requester_id)
  for update of b;

  if not found then
    raise exception 'You cannot report a payment for this share.' using errcode = '42501';
  end if;

  select p.* into payment
  from salo_private.payments p
  where p.share_id = share.id and p.request_id = p_request_id;
  if found then
    if payment.amount_centavos <> p_amount_centavos or payment.method <> p_method then
      raise exception 'This payment request was already submitted with different details.' using errcode = '22023';
    end if;
    return salo_private.payment_json(payment);
  end if;

  select coalesce(sum(p.amount_centavos), 0) into reserved_centavos
  from salo_private.payments p where p.share_id = share.id and p.status in ('reported', 'confirmed');
  if reserved_centavos + p_amount_centavos > share.amount_centavos then
    raise exception 'This payment exceeds the amount still available to report.' using errcode = '22023';
  end if;

  select t.organizer_id = requester_id into organizer_recorded
  from salo_private.trips t where t.id = share.trip_id;

  -- Recording money in hand or marking one's own contribution is already a
  -- receipt acknowledgment when performed by the recipient.
  insert into salo_private.payments (share_id, request_id, amount_centavos, method, status, resolved_at)
  values (
    share.id, p_request_id, p_amount_centavos, p_method,
    case when organizer_recorded then 'confirmed' else 'reported' end,
    case when organizer_recorded then now() end
  )
  returning * into payment;
  return salo_private.payment_json(payment);
end;
$$;

create function salo_private.resolve_payment(p_payment_id uuid, p_status text, p_user_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  booking_id uuid;
  payment salo_private.payments;
begin
  select b.id into booking_id
  from salo_private.payments p
  join salo_private.shares s on s.id = p.share_id
  join salo_private.bookings b on b.id = s.booking_id
  join salo_private.trips t on t.id = b.trip_id
  where p.id = p_payment_id and t.organizer_id = p_user_id
  for update of b;

  if not found then
    raise exception 'Only the recipient can review this payment.' using errcode = '42501';
  end if;

  select p.* into payment from salo_private.payments p where p.id = p_payment_id;
  if payment.status = p_status then
    return salo_private.payment_json(payment);
  end if;
  if payment.status <> 'reported' then
    raise exception 'This payment has already been reviewed.' using errcode = '22023';
  end if;

  update salo_private.payments
    set status = p_status, resolved_at = now()
    where id = p_payment_id
    returning * into payment;
  return salo_private.payment_json(payment);
end;
$$;

create function public.salo_confirm_payment(p_payment_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select salo_private.resolve_payment(p_payment_id, 'confirmed', salo_private.require_user());
$$;

create function public.salo_reject_payment(p_payment_id uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select salo_private.resolve_payment(p_payment_id, 'rejected', salo_private.require_user());
$$;

create function public.salo_mark_booked(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester_id uuid := salo_private.require_user();
  booking salo_private.bookings;
begin
  select b.* into booking
  from salo_private.bookings b
  join salo_private.trips t on t.id = b.trip_id
  where t.id = p_trip_id and t.organizer_id = requester_id
  for update of b;

  if not found then
    raise exception 'Only the organizer can mark a booking.' using errcode = '42501';
  end if;

  if booking.booked_at is null then
    if salo_private.confirmed_total(booking.id) < booking.target_centavos then
      raise exception 'Confirm the remaining contributions before marking this booking.' using errcode = '22023';
    end if;
    update salo_private.bookings set booked_at = now() where id = booking.id;
  end if;

  return public.salo_get_trip(p_trip_id);
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wallet-qrs', 'wallet-qrs', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']);

create function public.salo_list_wallets()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(salo_private.wallet_json(w) order by w.provider), '[]'::jsonb)
  from salo_private.wallets w
  where w.owner_id = salo_private.require_user();
$$;

create function public.salo_save_wallet(
  p_provider text, p_recipient_name text, p_account_hint text default null, p_qr_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  wallet_owner_id uuid := salo_private.require_user();
  account_hint_value text := nullif(btrim(p_account_hint), '');
  qr_path_value text := nullif(btrim(p_qr_path), '');
  wallet salo_private.wallets;
begin
  if p_provider is null or p_provider not in ('gcash', 'maya')
    or p_recipient_name is null or char_length(btrim(p_recipient_name)) not between 1 and 100
    or char_length(account_hint_value) > 100
    or (account_hint_value is null and qr_path_value is null) then
    raise exception 'Enter recipient details for GCash or Maya.' using errcode = '22023';
  end if;

  if qr_path_value is not null and (
    split_part(qr_path_value, '/', 1) <> wallet_owner_id::text
    or qr_path_value !~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(png|jpg|jpeg|webp)$'
    or not exists (select 1 from storage.objects o where o.bucket_id = 'wallet-qrs' and o.name = qr_path_value)
  ) then
    raise exception 'Upload the QR image to your own wallet folder first.' using errcode = '22023';
  end if;

  insert into salo_private.wallets (owner_id, provider, recipient_name, account_hint, qr_path)
    values (wallet_owner_id, p_provider, btrim(p_recipient_name), account_hint_value, qr_path_value)
    on conflict (owner_id, provider) do update
      set recipient_name = excluded.recipient_name, account_hint = excluded.account_hint, qr_path = excluded.qr_path
    returning * into wallet;

  return salo_private.wallet_json(wallet);
end;
$$;

create function public.salo_delete_wallet(p_provider text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from salo_private.wallets w
  where w.owner_id = salo_private.require_user() and w.provider = p_provider;
$$;

create function public.salo_can_read_qr(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    split_part(p_path, '/', 1) = auth.uid()::text
      or exists (
        select 1
        from salo_private.wallets w
        join salo_private.trips t on t.organizer_id = w.owner_id
        join salo_private.members m on m.trip_id = t.id
        where w.qr_path = p_path and m.user_id = auth.uid()
      ),
    false
  );
$$;

create policy "Read an owned QR or the organizer QR for a joined trip"
on storage.objects for select to authenticated
using (bucket_id = 'wallet-qrs' and public.salo_can_read_qr(name));

create policy "Upload a personal wallet QR"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'wallet-qrs'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.(png|jpg|jpeg|webp)$'
);

create policy "Delete an owned wallet QR"
on storage.objects for delete to authenticated
using (bucket_id = 'wallet-qrs' and split_part(name, '/', 1) = (select auth.uid())::text);

revoke execute on all functions in schema salo_private from public, anon, authenticated;
revoke execute on function
  public.salo_list_trips(),
  public.salo_get_trip(uuid),
  public.salo_create_trip(text, text, integer, date, text[]),
  public.salo_create_invite(uuid, uuid),
  public.salo_claim_invite(text),
  public.salo_report_payment(uuid, integer, text, uuid),
  public.salo_confirm_payment(uuid),
  public.salo_reject_payment(uuid),
  public.salo_mark_booked(uuid),
  public.salo_list_wallets(),
  public.salo_save_wallet(text, text, text, text),
  public.salo_delete_wallet(text),
  public.salo_can_read_qr(text)
from public, anon;

grant execute on function
  public.salo_list_trips(),
  public.salo_get_trip(uuid),
  public.salo_create_trip(text, text, integer, date, text[]),
  public.salo_create_invite(uuid, uuid),
  public.salo_claim_invite(text),
  public.salo_report_payment(uuid, integer, text, uuid),
  public.salo_confirm_payment(uuid),
  public.salo_reject_payment(uuid),
  public.salo_mark_booked(uuid),
  public.salo_list_wallets(),
  public.salo_save_wallet(text, text, text, text),
  public.salo_delete_wallet(text),
  public.salo_can_read_qr(text)
to authenticated;
