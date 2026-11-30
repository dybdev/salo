create table salo_private.trip_expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references salo_private.trips(id) on delete cascade,
  payer_member_id uuid not null,
  request_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  total_centavos integer not null check (total_centavos > 0),
  created_at timestamptz not null default now(),
  foreign key (payer_member_id, trip_id) references salo_private.members (id, trip_id),
  unique (id, trip_id),
  unique (trip_id, request_id)
);

create index trip_expenses_trip_created_idx on salo_private.trip_expenses (trip_id, created_at desc);

create table salo_private.trip_expense_shares (
  expense_id uuid not null,
  trip_id uuid not null,
  member_id uuid not null,
  position integer not null check (position > 0),
  amount_centavos integer not null check (amount_centavos > 0),
  foreign key (expense_id, trip_id) references salo_private.trip_expenses (id, trip_id) on delete cascade,
  foreign key (member_id, trip_id) references salo_private.members (id, trip_id),
  primary key (expense_id, member_id),
  unique (expense_id, position)
);

create index trip_expense_shares_trip_member_idx on salo_private.trip_expense_shares (trip_id, member_id);

alter table salo_private.trip_expenses enable row level security;
alter table salo_private.trip_expense_shares enable row level security;
revoke all on salo_private.trip_expenses, salo_private.trip_expense_shares from public, anon, authenticated;

create function salo_private.trip_expense_json(p_expense_id uuid, p_viewer salo_private.members)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id,
    'title', e.title,
    'payer_member_id', e.payer_member_id,
    'payer_display_name', payer.display_name,
    'total_centavos', e.total_centavos,
    'created_at', e.created_at,
    'shares', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'member_id', s.member_id,
        'display_name', m.display_name,
        'amount_centavos', s.amount_centavos
      ) order by s.position), '[]'::jsonb)
      from salo_private.trip_expense_shares s
      join salo_private.members m on m.id = s.member_id
      where s.expense_id = e.id and (p_viewer.role = 'organizer' or s.member_id = p_viewer.id)
    )
  )
  from salo_private.trip_expenses e
  join salo_private.members payer on payer.id = e.payer_member_id
  where e.id = p_expense_id;
$$;

create function public.salo_add_trip_expense(
  p_trip_id uuid,
  p_title text,
  p_payer_member_id uuid,
  p_total_centavos integer,
  p_member_ids uuid[],
  p_exact_centavos integer[] default null,
  p_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer salo_private.members := salo_private.require_membership(p_trip_id, salo_private.require_user());
  expense_title text := btrim(p_title);
  participant_count integer := coalesce(cardinality(p_member_ids), 0);
  member_ids uuid[];
  share_amounts integer[];
  expense salo_private.trip_expenses;
  saved_member_ids uuid[];
  saved_share_amounts integer[];
begin
  if viewer.role <> 'organizer' then
    raise exception 'Only the organizer can add trip expenses.' using errcode = '42501';
  end if;

  if expense_title is null or char_length(expense_title) not between 1 and 120
    or p_total_centavos is null or p_total_centavos < participant_count
    or participant_count not between 1 and 50 or array_ndims(p_member_ids) <> 1 then
    raise exception 'Enter a title, amount, and at least one participant.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from salo_private.members m where m.trip_id = p_trip_id and m.id = p_payer_member_id
  ) or participant_count <> (
    select count(*) from salo_private.members m where m.trip_id = p_trip_id and m.id = any(p_member_ids)
  ) then
    raise exception 'Choose a payer and distinct participants from this trip.' using errcode = '22023';
  end if;

  member_ids := array(select unnest(p_member_ids));
  if p_exact_centavos is not null then
    if array_ndims(p_exact_centavos) is distinct from 1
      or cardinality(p_exact_centavos) <> participant_count
      or exists (select 1 from unnest(p_exact_centavos) as amounts(cents) where cents is null or cents <= 0)
      or p_total_centavos <> (select sum(cents) from unnest(p_exact_centavos) as amounts(cents)) then
      raise exception 'Exact shares must be positive and add up to the expense total.' using errcode = '22023';
    end if;
    share_amounts := array(select unnest(p_exact_centavos));
  else
    share_amounts := array(
      select p_total_centavos / participant_count
        + case when participant_position <= p_total_centavos % participant_count then 1 else 0 end
      from generate_series(1, participant_count) as positions(participant_position)
      order by participant_position
    );
  end if;

  if p_request_id is not null then
    perform 1 from salo_private.trips t where t.id = p_trip_id for update;
    select e.* into expense
    from salo_private.trip_expenses e
    where e.trip_id = p_trip_id and e.request_id = p_request_id;

    if found then
      select array_agg(s.member_id order by s.position), array_agg(s.amount_centavos order by s.position)
        into saved_member_ids, saved_share_amounts
      from salo_private.trip_expense_shares s where s.expense_id = expense.id;

      if expense.title <> expense_title or expense.payer_member_id <> p_payer_member_id
        or expense.total_centavos <> p_total_centavos or saved_member_ids is distinct from member_ids
        or saved_share_amounts is distinct from share_amounts then
        raise exception 'This expense request was already submitted with different details.' using errcode = '22023';
      end if;
      return salo_private.trip_expense_json(expense.id, viewer);
    end if;
  end if;

  insert into salo_private.trip_expenses (trip_id, payer_member_id, request_id, title, total_centavos)
    values (p_trip_id, p_payer_member_id, p_request_id, expense_title, p_total_centavos)
    returning * into expense;

  insert into salo_private.trip_expense_shares (expense_id, trip_id, member_id, position, amount_centavos)
    select expense.id, p_trip_id, split.member_id, split.position, split.cents
    from unnest(member_ids, share_amounts) with ordinality as split(member_id, cents, position);

  return salo_private.trip_expense_json(expense.id, viewer);
end;
$$;

create function public.salo_get_trip_expenses(p_trip_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer salo_private.members := salo_private.require_membership(p_trip_id, salo_private.require_user());
  expenses jsonb;
begin
  select coalesce(jsonb_agg(salo_private.trip_expense_json(e.id, viewer) order by e.created_at desc, e.id), '[]'::jsonb)
    into expenses
  from salo_private.trip_expenses e
  where e.trip_id = p_trip_id and (
    viewer.role = 'organizer' or e.payer_member_id = viewer.id or exists (
      select 1 from salo_private.trip_expense_shares s where s.expense_id = e.id and s.member_id = viewer.id
    )
  );
  return expenses;
end;
$$;

create function public.salo_trip_closeout(p_trip_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer salo_private.members := salo_private.require_membership(p_trip_id, salo_private.require_user());
  booking salo_private.bookings;
  expense_total bigint;
  member_statements jsonb;
begin
  select b.* into booking from salo_private.bookings b where b.trip_id = p_trip_id;

  select coalesce(sum(e.total_centavos), 0) into expense_total
  from salo_private.trip_expenses e where e.trip_id = p_trip_id;

  with booking_advances as (
    select s.member_id, sum(p.amount_centavos) as cents
    from salo_private.shares s
    join salo_private.members m on m.id = s.member_id
    join salo_private.payments p on p.share_id = s.id
    where s.booking_id = booking.id and m.role = 'member' and p.status = 'confirmed'
    group by s.member_id
  ), expense_allocations as (
    select s.member_id, sum(s.amount_centavos) as cents
    from salo_private.trip_expense_shares s where s.trip_id = p_trip_id
    group by s.member_id
  ), expenses_fronted as (
    select e.payer_member_id, sum(e.total_centavos) as cents
    from salo_private.trip_expenses e where e.trip_id = p_trip_id
    group by e.payer_member_id
  ), statement_lines as (
    select m.id as member_id, m.display_name, m.position,
      case when booking.booked_at is not null then coalesce(bs.amount_centavos, 0)
        else 0 end as booking_share_centavos,
      coalesce(ea.cents, 0) as expense_share_centavos,
      case when m.role = 'organizer' and booking.booked_at is not null then booking.target_centavos
        else 0 end as booking_fronted_centavos,
      coalesce(ef.cents, 0) as expense_fronted_centavos,
      coalesce(ba.cents, 0) as contributions_sent_centavos,
      case when m.role = 'organizer' then coalesce((select sum(cents) from booking_advances), 0)
        else 0 end as contributions_received_centavos
    from salo_private.members m
    left join salo_private.shares bs on bs.member_id = m.id and bs.booking_id = booking.id
    left join booking_advances ba on ba.member_id = m.id
    left join expense_allocations ea on ea.member_id = m.id
    left join expenses_fronted ef on ef.payer_member_id = m.id
    where m.trip_id = p_trip_id and (viewer.role = 'organizer' or m.id = viewer.id)
  )
  select coalesce(jsonb_agg(
    (to_jsonb(line) - 'position') || jsonb_build_object(
      'balance_centavos',
      line.booking_fronted_centavos + line.expense_fronted_centavos + line.contributions_sent_centavos
        - line.booking_share_centavos - line.expense_share_centavos - line.contributions_received_centavos
    ) order by line.position
  ), '[]'::jsonb) into member_statements
  from statement_lines line;

  return jsonb_build_object(
    'trip_id', p_trip_id,
    'booking_booked', booking.booked_at is not null,
    'booking_cost_centavos', case when booking.booked_at is not null then booking.target_centavos else 0 end,
    'expenses_total_centavos', expense_total,
    'members', member_statements
  );
end;
$$;

revoke execute on function salo_private.trip_expense_json(uuid, salo_private.members) from public, anon, authenticated;

revoke execute on function
  public.salo_add_trip_expense(uuid, text, uuid, integer, uuid[], integer[], uuid),
  public.salo_get_trip_expenses(uuid),
  public.salo_trip_closeout(uuid)
from public, anon;

grant execute on function
  public.salo_add_trip_expense(uuid, text, uuid, integer, uuid[], integer[], uuid),
  public.salo_get_trip_expenses(uuid),
  public.salo_trip_closeout(uuid)
to authenticated;
