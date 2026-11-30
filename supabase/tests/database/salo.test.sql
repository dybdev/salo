begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local plpgsql.check_asserts = on;
select plan(1);

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-4000-8000-000000000001', 'salo-organizer@example.test', now()),
  ('a0000000-0000-4000-8000-000000000002', 'salo-nica@example.test', now()),
  ('a0000000-0000-4000-8000-000000000003', 'salo-outsider@example.test', now()),
  ('a0000000-0000-4000-8000-000000000005', 'salo-bea@example.test', null);

do $$
declare
  organizer uuid := 'a0000000-0000-4000-8000-000000000001';
  nica uuid := 'a0000000-0000-4000-8000-000000000002';
  outsider uuid := 'a0000000-0000-4000-8000-000000000003';
  bea uuid := 'a0000000-0000-4000-8000-000000000005';
  qr_path text := organizer::text || '/a0000000-0000-4000-8000-000000000004.png';
  trip jsonb;
  trip_id uuid;
  own_share uuid;
  nica_share uuid;
  bea_share uuid;
  nica_member uuid;
  old_invite text;
  invite_token text;
  unverified_invite text;
  payment jsonb;
  paid_id uuid;
  second_id uuid;
  request_id uuid := gen_random_uuid();
begin
  assert not has_function_privilege('anon', 'public.salo_list_trips()', 'EXECUTE'), 'Anon cannot list trips';
  assert not has_table_privilege('authenticated', 'public.waitlist', 'SELECT'), 'Waitlist emails are private';
  assert has_table_privilege('service_role', 'public.waitlist', 'INSERT'), 'Waitlist permits server inserts';

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', organizer::text, true);

  trip := public.salo_create_trip('La Union', 'Villa', 200000, '2027-01-10', array['Nica', 'Bea']);
  trip_id := (trip ->> 'id')::uuid;
  own_share := (trip #>> '{shares,0,id}')::uuid;
  nica_share := (trip #>> '{shares,1,id}')::uuid;
  bea_share := (trip #>> '{shares,2,id}')::uuid;
  nica_member := (trip #>> '{members,1,id}')::uuid;
  assert trip ->> 'status' = 'collecting', 'Unfunded trip begins collecting';
  assert jsonb_array_length(public.salo_list_trips()) = 1, 'Organizer can list their trip';
  assert trip #>> '{shares,0,amount_centavos}' = '66667'
    and trip #>> '{shares,1,amount_centavos}' = '66667'
    and trip #>> '{shares,2,amount_centavos}' = '66666', 'Equal shares preserve every centavo';

  old_invite := public.salo_create_invite(trip_id, nica_member, 'salo-nica@example.test') ->> 'token';
  invite_token := public.salo_create_invite(trip_id, nica_member, ' SALO-NICA@EXAMPLE.TEST ') ->> 'token';
  unverified_invite := public.salo_create_invite(
    trip_id, (trip #>> '{members,2,id}')::uuid, 'salo-bea@example.test'
  ) ->> 'token';
  assert old_invite <> invite_token and invite_token ~ '^[a-f0-9]{64}$', 'Invite regeneration creates a new opaque token';

  insert into storage.objects (bucket_id, name) values ('wallet-qrs', qr_path);
  perform public.salo_save_wallet('gcash', 'Organizer', '09170000000', qr_path);
  assert public.salo_list_wallets() #>> '{0,qr_path}' = qr_path, 'Organizer can save an owned QR';

  perform set_config('request.jwt.claim.sub', outsider::text, true);
  assert public.salo_list_trips() = '[]'::jsonb, 'Unrelated user can list no trips';
  assert not exists (select 1 from storage.objects o where o.name = qr_path), 'Unrelated user cannot read QR';
  begin
    perform public.salo_get_trip(trip_id);
    raise exception 'Unrelated user obtained trip detail';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.salo_claim_invite(old_invite);
    raise exception 'Revoked invite was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.salo_claim_invite(invite_token);
    raise exception 'Forwarded invite was accepted by a different verified address';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', bea::text, true);
  begin
    perform public.salo_claim_invite(unverified_invite);
    raise exception 'Invite was accepted by its intended but unverified email address';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', nica::text, true);
  trip := public.salo_claim_invite(invite_token);
  assert trip = public.salo_claim_invite(invite_token), 'Retry by the claimant returns the same trip';
  assert trip ->> 'viewer_role' = 'member', 'Valid invite claims member slot';
  assert jsonb_array_length(trip -> 'shares') = 1 and trip #>> '{shares,0,id}' = nica_share::text,
    'Members obtain only their own share';
  assert trip #>> '{wallets,0,qr_path}' = qr_path, 'Claimed member obtains the recipient QR path';
  assert exists (select 1 from storage.objects o where o.name = qr_path), 'Claimed member can read QR';
  begin
    perform public.salo_save_wallet('gcash', 'Nica', null, qr_path);
    raise exception 'Member saved another user''s QR as their own';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.salo_report_payment(bea_share, 100, 'gcash', gen_random_uuid());
    raise exception 'Member reported a payment for another share';
  exception when insufficient_privilege then null;
  end;
  payment := public.salo_report_payment(nica_share, 10000, 'gcash', request_id);
  paid_id := (payment ->> 'id')::uuid;
  assert payment ->> 'status' = 'reported', 'Member payments await the recipient';
  assert payment = public.salo_report_payment(nica_share, 10000, 'gcash', request_id), 'Request retry is idempotent';
  trip := public.salo_get_trip(trip_id);
  assert trip ->> 'confirmed_centavos' = '0' and trip #>> '{shares,0,reported_centavos}' = '10000',
    'Reported payment reserves the share but contributes no confirmed funds';
  begin
    perform public.salo_report_payment(nica_share, 56668, 'gcash', gen_random_uuid());
    raise exception 'Member reported more than the remaining share';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.salo_confirm_payment(paid_id);
    raise exception 'Payer confirmed receipt of their own payment';
  exception when insufficient_privilege then null;
  end;
  second_id := (public.salo_report_payment(nica_share, 56667, 'maya', gen_random_uuid()) ->> 'id')::uuid;

  perform set_config('request.jwt.claim.sub', outsider::text, true);
  begin
    perform public.salo_claim_invite(invite_token);
    raise exception 'Used invite was accepted by another user';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', organizer::text, true);
  begin
    perform public.salo_mark_booked(trip_id);
    raise exception 'Organizer booked an unfunded target';
  exception when invalid_parameter_value then null;
  end;
  payment := public.salo_confirm_payment(paid_id);
  assert payment ->> 'status' = 'confirmed', 'Recipient can confirm receipt';
  assert payment = public.salo_confirm_payment(paid_id), 'Confirmation retry cannot create another payment';
  assert public.salo_get_trip(trip_id) ->> 'confirmed_centavos' = '10000',
    'Retry credits the amount exactly once';
  assert public.salo_reject_payment(second_id) ->> 'status' = 'rejected', 'Recipient can reject a payment';
  assert public.salo_get_trip(trip_id) #>> '{shares,1,reported_centavos}' = '0', 'Rejection releases the reserved share';
  perform public.salo_report_payment(nica_share, 56667, 'cash', gen_random_uuid());
  perform public.salo_report_payment(own_share, 66667, 'other', gen_random_uuid());
  perform public.salo_report_payment(bea_share, 66666, 'cash', gen_random_uuid());
  assert public.salo_get_trip(trip_id) ->> 'status' = 'funded', 'Funding requires every confirmed centavo';
  assert public.salo_mark_booked(trip_id) ->> 'status' = 'booked', 'Organizer can mark a funded booking';
  assert public.salo_mark_booked(trip_id) ->> 'status' = 'booked', 'Booking retry preserves status';

  execute 'reset role';
end;
$$;

select pass('Salo booking, contribution, invite, and private QR workflow');
select * from finish();
rollback;
