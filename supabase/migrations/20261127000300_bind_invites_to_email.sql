alter table salo_private.invites
  add column expected_email_hash bytea check (octet_length(expected_email_hash) = 32);

-- Existing unclaimed links didn't establish who was permitted to join.
update salo_private.invites
set revoked_at = now()
where used_at is null and revoked_at is null;

alter table salo_private.invites
  add constraint invites_recipient_required_for_active_links
  check (expected_email_hash is not null or revoked_at is not null or used_at is not null);

create function salo_private.invite_email_hash(p_token_hash bytea, p_email text)
returns bytea
language sql
immutable
strict
set search_path = ''
as $$
  select sha256(p_token_hash || convert_to(lower(btrim(p_email)), 'UTF8'));
$$;

drop function public.salo_create_invite(uuid, uuid);

create function public.salo_create_invite(
  p_trip_id uuid, p_member_id uuid, p_expected_email text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester_id uuid := salo_private.require_user();
  invited_member salo_private.members;
  expected_email text := btrim(p_expected_email);
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  hashed_token bytea := sha256(convert_to(token, 'UTF8'));
  expiration timestamptz := now() + interval '7 days';
begin
  if expected_email is null or char_length(expected_email) > 254
    or expected_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter the email address this person will use to sign in.' using errcode = '22023';
  end if;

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
  insert into salo_private.invites (token_hash, member_id, expires_at, expected_email_hash)
    values (hashed_token, p_member_id, expiration, salo_private.invite_email_hash(hashed_token, expected_email));

  return jsonb_build_object('token', token, 'expires_at', expiration, 'member_id', p_member_id, 'trip_id', p_trip_id);
end;
$$;

create or replace function public.salo_claim_invite(p_token text)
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
  verified_email text;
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

  select u.email into verified_email
  from auth.users u where u.id = claimant_id and u.email_confirmed_at is not null;

  if verified_email is null or invite.expected_email_hash is null or invite.expected_email_hash
    <> salo_private.invite_email_hash(token_hash_value, verified_email) then
    raise exception 'Sign in with the verified email address this invite was created for.' using errcode = '42501';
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

revoke execute on function salo_private.invite_email_hash(bytea, text) from public, anon, authenticated;
revoke execute on function public.salo_create_invite(uuid, uuid, text) from public, anon;
grant execute on function public.salo_create_invite(uuid, uuid, text) to authenticated;
