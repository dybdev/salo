begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local plpgsql.check_asserts = on;
select plan(1);

insert into auth.users (id, email, email_confirmed_at) values
  ('b0000000-0000-4000-8000-000000000001', 'closeout-organizer@example.test', now()),
  ('b0000000-0000-4000-8000-000000000002', 'closeout-nica@example.test', now()),
  ('b0000000-0000-4000-8000-000000000003', 'closeout-bea@example.test', now()),
  ('b0000000-0000-4000-8000-000000000004', 'closeout-outsider@example.test', now());

do $$
declare
  organizer uuid := 'b0000000-0000-4000-8000-000000000001';
  nica uuid := 'b0000000-0000-4000-8000-000000000002';
  bea uuid := 'b0000000-0000-4000-8000-000000000003';
  outsider uuid := 'b0000000-0000-4000-8000-000000000004';
  trip jsonb;
  trip_id uuid;
  organizer_member uuid;
  nica_member uuid;
  bea_member uuid;
  other_member uuid;
  organizer_share uuid;
  nica_share uuid;
  bea_share uuid;
  invite_nica text;
  invite_bea text;
  bea_report uuid;
  expense jsonb;
  expenses jsonb;
  closeout jsonb;
  expense_request uuid := gen_random_uuid();
begin
  assert not has_function_privilege('anon', 'public.salo_get_trip_expenses(uuid)', 'EXECUTE'),
    'Anonymous callers cannot read expenses';

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', organizer::text, true);
  trip := public.salo_create_trip('La Union', 'Villa', 300000, '2027-01-10', array['Nica', 'Bea']);
  trip_id := (trip ->> 'id')::uuid;
  organizer_member := (trip #>> '{members,0,id}')::uuid;
  nica_member := (trip #>> '{members,1,id}')::uuid;
  bea_member := (trip #>> '{members,2,id}')::uuid;
  organizer_share := (trip #>> '{shares,0,id}')::uuid;
  nica_share := (trip #>> '{shares,1,id}')::uuid;
  bea_share := (trip #>> '{shares,2,id}')::uuid;
  other_member := (
    public.salo_create_trip('Another trip', 'Bus', 10000, '2027-01-15', array['Jo']) #>> '{members,1,id}'
  )::uuid;
  invite_nica := public.salo_create_invite(trip_id, nica_member, 'closeout-nica@example.test') ->> 'token';
  invite_bea := public.salo_create_invite(trip_id, bea_member, 'closeout-bea@example.test') ->> 'token';

  perform public.salo_report_payment(organizer_share, 100000, 'other', gen_random_uuid());
  perform public.salo_report_payment(nica_share, 50000, 'cash', gen_random_uuid());
  perform set_config('request.jwt.claim.sub', nica::text, true);
  perform public.salo_claim_invite(invite_nica);
  perform set_config('request.jwt.claim.sub', bea::text, true);
  perform public.salo_claim_invite(invite_bea);
  bea_report := (public.salo_report_payment(bea_share, 100000, 'maya', gen_random_uuid()) ->> 'id')::uuid;

  begin
    perform public.salo_add_trip_expense(trip_id, 'Taxi', bea_member, 10000, array[bea_member]);
    raise exception 'A member added an organizer-only expense';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', organizer::text, true);
  closeout := public.salo_trip_closeout(trip_id);
  assert closeout ->> 'booking_booked' = 'false' and closeout ->> 'booking_cost_centavos' = '0',
    'A prospective booking does not allocate costs or credit a purchase';
  assert closeout #>> '{members,0,contributions_sent_centavos}' = '0'
    and closeout #>> '{members,0,contributions_received_centavos}' = '50000'
    and closeout #>> '{members,0,balance_centavos}' = '-50000'
    and closeout #>> '{members,1,balance_centavos}' = '50000'
    and closeout #>> '{members,2,balance_centavos}' = '0',
    'Only confirmed guest advances move the balances before booking';

  expense := public.salo_add_trip_expense(
    trip_id, 'Gas', nica_member, 10001, array[organizer_member, nica_member, bea_member], null, expense_request
  );
  assert expense #>> '{shares,0,amount_centavos}' = '3334'
    and expense #>> '{shares,1,amount_centavos}' = '3334'
    and expense #>> '{shares,2,amount_centavos}' = '3333',
    'Equal expense allocation preserves every centavo';
  assert expense = public.salo_add_trip_expense(
    trip_id, 'Gas', nica_member, 10001, array[organizer_member, nica_member, bea_member], null, expense_request
  ), 'Replaying the same expense request creates no duplicate';
  begin
    perform public.salo_add_trip_expense(
      trip_id, 'Parking', nica_member, 10001, array[organizer_member, nica_member, bea_member], null, expense_request
    );
    raise exception 'A changed payload reused a prior expense request ID';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.salo_add_trip_expense(trip_id, 'Food', organizer_member, 10000, array[bea_member, organizer_member], array[8000, 1999]);
    raise exception 'An exact split was accepted with the wrong total';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.salo_add_trip_expense(trip_id, 'Food', organizer_member, 10000, array[bea_member, bea_member]);
    raise exception 'A duplicate participant was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.salo_add_trip_expense(trip_id, 'Food', organizer_member, 10000, array[bea_member, other_member]);
    raise exception 'A participant from another trip was accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.salo_add_trip_expense(
    trip_id, 'Food', organizer_member, 10000, array[bea_member, organizer_member], array[8000, 2000]
  );
  assert jsonb_array_length(public.salo_get_trip_expenses(trip_id)) = 2, 'Organizer sees both expense records';

  perform public.salo_confirm_payment(bea_report);
  perform public.salo_report_payment(nica_share, 50000, 'gcash', gen_random_uuid());
  perform public.salo_mark_booked(trip_id);
  closeout := public.salo_trip_closeout(trip_id);
  assert closeout ->> 'booking_booked' = 'true' and closeout ->> 'booking_cost_centavos' = '300000'
    and closeout ->> 'expenses_total_centavos' = '20001',
    'Booking purchase and subsequent expense totals are counted separately';
  assert closeout #>> '{members,0,booking_fronted_centavos}' = '300000'
    and closeout #>> '{members,0,booking_share_centavos}' = '100000'
    and closeout #>> '{members,0,contributions_received_centavos}' = '200000'
    and closeout #>> '{members,0,contributions_sent_centavos}' = '0',
    'Organizer’s self-funding is never a member-to-member transfer';
  assert closeout #>> '{members,0,balance_centavos}' = '4666'
    and closeout #>> '{members,1,balance_centavos}' = '6667'
    and closeout #>> '{members,2,balance_centavos}' = '-11333',
    'Payments, booking shares, payer credits and expense allocations net correctly';
  assert (select sum((statement ->> 'balance_centavos')::bigint) from jsonb_array_elements(closeout -> 'members') statement) = 0,
    'Whole-trip closeout balances are zero-sum';

  perform set_config('request.jwt.claim.sub', nica::text, true);
  expenses := public.salo_get_trip_expenses(trip_id);
  assert jsonb_array_length(expenses) = 1 and jsonb_array_length(expenses #> '{0,shares}') = 1
    and expenses #>> '{0,shares,0,member_id}' = nica_member::text,
    'A guest sees only relevant expenses and their own share';
  closeout := public.salo_trip_closeout(trip_id);
  assert jsonb_array_length(closeout -> 'members') = 1 and closeout #>> '{members,0,member_id}' = nica_member::text,
    'A guest sees their own closeout statement';

  perform set_config('request.jwt.claim.sub', outsider::text, true);
  begin
    perform public.salo_get_trip_expenses(trip_id);
    raise exception 'An outsider read trip expenses';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.salo_trip_closeout(trip_id);
    raise exception 'An outsider read a trip closeout';
  exception when insufficient_privilege then null;
  end;

  execute 'reset role';
end;
$$;

select pass('Salo trip expenses, authorization, and zero-sum closeout');
select * from finish();
rollback;
