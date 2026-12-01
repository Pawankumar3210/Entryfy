-- =====================================================================
-- Entryfy · Migration 2 · Triggers and business-logic functions
-- All inventory-changing operations are atomic: they run inside one
-- transaction and take row locks (SELECT ... FOR UPDATE) on ticket_types
-- in a fixed order (booking -> ticket_types, ids ascending).
-- =====================================================================

-- ---------- helpers ----------
create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and is_active)
$$;
create function is_organizer() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'organizer' and is_active)
$$;
create function owns_event(p_event uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from events where id = p_event and organizer_id = auth.uid())
$$;
create function organizer_sees_profile(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from bookings b join events e on e.id = b.event_id
                 where b.user_id = p_user and e.organizer_id = auth.uid())
$$;
create function get_setting_int(p_key text, p_default int) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select value::int from platform_settings where key = p_key), p_default)
$$;
create function err(p_code text, p_message text, p_extra jsonb default '{}'::jsonb) returns jsonb language sql immutable as $$
  select jsonb_build_object('ok', false, 'error', p_code, 'message', p_message) || p_extra
$$;
create function notify(p_user uuid, p_type text, p_title text, p_body text, p_link text, p_event uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, event_id, type, title, body, link) values (p_user, p_event, p_type, p_title, p_body, p_link)
  on conflict do nothing;
end $$;
create function audit(p_action text, p_type text, p_id text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into audit_logs(actor_id, action, entity_type, entity_id, details) values (auth.uid(), p_action, p_type, p_id, p_details)
$$;

-- ---------- triggers ----------
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- The role is ALWAYS 'attendee'. Client-supplied metadata is never trusted for roles.
  insert into profiles(id, email, full_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 100));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function protect_profile_role() returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role and coalesce(current_setting('entryfy.allow_role_change', true), '') <> 'on'
     and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'Role changes are not permitted' using errcode = '42501';
  end if;
  if new.is_active is distinct from old.is_active and coalesce(current_setting('entryfy.allow_role_change', true), '') <> 'on'
     and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'Account status changes are not permitted' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_protect before update on profiles for each row execute function protect_profile_role();

create function check_event_transition() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status then
    if not ((old.status, new.status) in (
         ('draft','published'), ('draft','cancelled'),
         ('published','completed'), ('published','cancelled'), ('published','suspended'),
         ('suspended','published'), ('suspended','cancelled'))) then
      raise exception 'Invalid event status transition % -> %', old.status, new.status using errcode = '23514';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger events_transition before update on events for each row execute function check_event_transition();

create function enforce_ticket_capacity() returns trigger language plpgsql as $$
declare v_cap int; v_sum int;
begin
  select capacity into v_cap from events where id = new.event_id for update;   -- serialises concurrent edits
  select coalesce(sum(quantity), 0) into v_sum from ticket_types where event_id = new.event_id and id <> new.id;
  if v_sum + new.quantity > v_cap then
    raise exception 'Total ticket quantity (%) exceeds event capacity (%)', v_sum + new.quantity, v_cap using errcode = '23514';
  end if;
  return new;
end $$;
create trigger ticket_types_capacity before insert or update of quantity on ticket_types for each row execute function enforce_ticket_capacity();

create function enforce_capacity_on_event() returns trigger language plpgsql as $$
declare v_sum int;
begin
  select coalesce(sum(quantity), 0) into v_sum from ticket_types where event_id = new.id;
  if new.capacity < v_sum then
    raise exception 'Capacity (%) cannot be lower than total ticket quantity (%)', new.capacity, v_sum using errcode = '23514';
  end if;
  return new;
end $$;
create trigger events_capacity before update of capacity on events for each row execute function enforce_capacity_on_event();

create function notify_event_changed() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'published' and new.status = 'published' and
     (new.starts_at is distinct from old.starts_at or new.venue is distinct from old.venue or new.city is distinct from old.city or new.title is distinct from old.title) then
    insert into notifications(user_id, event_id, type, title, body, link)
    select distinct b.user_id, new.id, 'event_changed', 'Event details updated',
           'The organizer updated "' || new.title || '". Please review the date and venue.', '/events/' || new.id
    from bookings b where b.event_id = new.id and b.status = 'confirmed';
  end if;
  return new;
end $$;
create trigger events_notify_changed after update on events for each row execute function notify_event_changed();

-- ---------- coupons ----------
-- Pure calculation + validation. Returns {coupon_id, discount, error, message}.
create function calc_coupon(p_code text, p_event uuid, p_user uuid, p_subtotal int, p_lock boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c coupons; v_org uuid; v_used int; v_disc int;
begin
  if p_code is null or btrim(p_code) = '' then return jsonb_build_object('discount', 0); end if;
  if p_lock then select * into c from coupons where code = upper(btrim(p_code)) for update;
  else select * into c from coupons where code = upper(btrim(p_code)); end if;
  if not found then return jsonb_build_object('error','COUPON_INVALID','message','This coupon code is not valid.'); end if;
  select organizer_id into v_org from events where id = p_event;
  if (c.event_id is not null and c.event_id <> p_event) or c.organizer_id <> v_org then
    return jsonb_build_object('error','COUPON_WRONG_EVENT','message','This coupon is not valid for this event.'); end if;
  if not c.is_active then return jsonb_build_object('error','COUPON_INACTIVE','message','This coupon is no longer active.'); end if;
  if c.valid_from > now() then return jsonb_build_object('error','COUPON_NOT_STARTED','message','This coupon is not yet valid.'); end if;
  if c.valid_until is not null and c.valid_until < now() then return jsonb_build_object('error','COUPON_EXPIRED','message','This coupon has expired.'); end if;
  if c.max_uses is not null and c.used_count >= c.max_uses then return jsonb_build_object('error','COUPON_EXHAUSTED','message','This coupon has reached its usage limit.'); end if;
  select count(*) into v_used from coupon_redemptions where coupon_id = c.id and user_id = p_user and not released;
  if v_used >= c.per_user_limit then return jsonb_build_object('error','COUPON_USER_LIMIT','message','You have already used this coupon.'); end if;
  if p_subtotal < c.min_amount_minor then
    return jsonb_build_object('error','COUPON_MIN_AMOUNT','message','Minimum booking amount for this coupon is ₹' || (c.min_amount_minor / 100.0)::numeric(12,2)); end if;
  if c.discount_type = 'percent' then v_disc := floor(p_subtotal * c.discount_value / 100.0)::int; else v_disc := c.discount_value; end if;
  v_disc := greatest(0, least(v_disc, p_subtotal));   -- the payable amount can never go below zero
  return jsonb_build_object('coupon_id', c.id, 'discount', v_disc);
end $$;

-- ---------- ticket issuing / releasing ----------
create function confirm_booking_internal(p_booking uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare b bookings; it record; i int; ev events;
begin
  update bookings set status = 'confirmed', confirmed_at = now(), expires_at = null
   where id = p_booking and status = 'pending_payment' returning * into b;
  if not found then return false; end if;
  for it in select * from booking_items where booking_id = b.id loop
    for i in 1..it.quantity loop
      insert into tickets(booking_id, event_id, ticket_type_id, attendee_id) values (b.id, b.event_id, it.ticket_type_id, b.user_id);
    end loop;
  end loop;
  update waitlist_entries set status = 'converted' where booking_id = b.id and status in ('offered','waiting');
  select * into ev from events where id = b.event_id;
  perform notify(b.user_id, 'registration_success', 'Booking confirmed',
                 'Your booking ' || b.reference || ' for "' || ev.title || '" is confirmed.', '/attendee/bookings/' || b.id, b.event_id);
  return true;
end $$;

-- Frees inventory held by a booking. Caller MUST hold the booking row lock.
create function release_booking(p_booking uuid, p_status booking_status, p_release_coupon boolean) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; it record; r record;
begin
  select * into b from bookings where id = p_booking;
  perform 1 from ticket_types where id in (select ticket_type_id from booking_items where booking_id = p_booking) order by id for update;
  for it in select * from booking_items where booking_id = p_booking loop
    update ticket_types set sold = greatest(0, sold - it.quantity) where id = it.ticket_type_id;
  end loop;
  update bookings set status = p_status, cancelled_at = now(), expires_at = null where id = p_booking;
  if p_release_coupon then
    for r in update coupon_redemptions set released = true where booking_id = p_booking and not released returning coupon_id loop
      update coupons set used_count = greatest(0, used_count - 1) where id = r.coupon_id;
    end loop;
  end if;
  update waitlist_entries set status = case when p_status = 'expired' then 'expired'::waitlist_status else 'left'::waitlist_status end
   where booking_id = p_booking and status = 'offered';
end $$;

create function promote_waitlist(p_ticket_type uuid) returns int language plpgsql security definer set search_path = public as $$
declare tt ticket_types; ev events; e waitlist_entries; v_avail int; v_total int; v_booking uuid; v_hours int; n int := 0; ref text;
begin
  select * into tt from ticket_types where id = p_ticket_type for update;
  if not found then return 0; end if;
  select * into ev from events where id = tt.event_id;
  if ev.status <> 'published' or ev.reg_closes_at < now() or ev.ends_at < now() then return 0; end if;
  v_hours := get_setting_int('waitlist_offer_hours', 24);
  -- Rule: first-come-first-served; entries that do not fit the free inventory are skipped (they keep their place).
  for e in select * from waitlist_entries where ticket_type_id = p_ticket_type and status = 'waiting' order by seq for update loop
    v_avail := tt.quantity - tt.sold;
    continue when e.quantity > v_avail;
    v_total := tt.price_minor * e.quantity;
    insert into bookings(user_id, event_id, status, subtotal_minor, discount_minor, total_minor, waitlist_entry_id, expires_at)
    values (e.user_id, ev.id, 'pending_payment', v_total, 0, v_total, e.id, now() + make_interval(hours => v_hours))
    returning id, reference into v_booking, ref;
    insert into booking_items(booking_id, ticket_type_id, quantity, unit_price_minor) values (v_booking, tt.id, e.quantity, tt.price_minor);
    update ticket_types set sold = sold + e.quantity where id = tt.id returning * into tt;
    update waitlist_entries set status = 'offered', booking_id = v_booking, offered_at = now(), offer_expires_at = now() + make_interval(hours => v_hours) where id = e.id;
    if v_total = 0 then
      perform confirm_booking_internal(v_booking);
      perform notify(e.user_id, 'waitlist_promoted', 'You got a spot!', 'A place opened up for "' || ev.title || '" and your free ticket has been issued.', '/attendee/bookings/' || v_booking, ev.id);
    else
      perform notify(e.user_id, 'waitlist_promoted', 'A ticket is reserved for you',
                     'A place opened up for "' || ev.title || '". Complete payment within ' || v_hours || ' hours or the offer passes to the next person.', '/checkout/' || v_booking, ev.id);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

create function expire_stale_bookings() returns int language plpgsql security definer set search_path = public as $$
declare b record; n int := 0; tts uuid[];
begin
  for b in select id from bookings where status = 'pending_payment' and expires_at < now() order by id for update skip locked loop
    select array_agg(ticket_type_id) into tts from booking_items where booking_id = b.id;
    perform release_booking(b.id, 'expired', true);
    n := n + 1;
    perform promote_waitlist(t) from unnest(tts) t;
  end loop;
  update waitlist_entries set status = 'expired' where status = 'offered' and offer_expires_at < now() and booking_id is null;
  return n;
end $$;

-- ---------- booking ----------
create function preview_coupon(p_event_id uuid, p_items jsonb, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_sub int := 0; r jsonb; it jsonb; tt ticket_types;
begin
  if auth.uid() is null then return err('UNAUTHENTICATED', 'Please sign in.'); end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    select * into tt from ticket_types where id = (it->>'ticket_type_id')::uuid and event_id = p_event_id;
    if found then v_sub := v_sub + tt.price_minor * greatest(0, coalesce((it->>'quantity')::int, 0)); end if;
  end loop;
  r := calc_coupon(p_code, p_event_id, auth.uid(), v_sub, false);
  if r ? 'error' then return err(r->>'error', r->>'message'); end if;
  return jsonb_build_object('ok', true, 'subtotal_minor', v_sub, 'discount_minor', (r->>'discount')::int, 'total_minor', v_sub - (r->>'discount')::int);
end $$;

create function create_booking(p_event_id uuid, p_items jsonb, p_coupon_code text default null, p_idempotency_key text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); ev events; b bookings; it jsonb; tt ticket_types; v_ids uuid[]; v_qty int := 0; v_sub int := 0;
  v_cnt int; v_existing int; v_cap int; cp jsonb; v_disc int := 0; v_coupon uuid; v_hold int; v_status booking_status; q int; v_rows int;
begin
  if v_uid is null then return err('UNAUTHENTICATED', 'Please sign in to book tickets.'); end if;
  if not exists (select 1 from profiles where id = v_uid and is_active) then return err('ACCOUNT_DISABLED', 'Your account is disabled.'); end if;
  perform expire_stale_bookings();

  if p_idempotency_key is not null then
    select * into b from bookings where user_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return jsonb_build_object('ok', true, 'duplicate', true, 'booking_id', b.id, 'reference', b.reference, 'status', b.status, 'total_minor', b.total_minor, 'requires_payment', b.status = 'pending_payment'); end if;
  end if;

  select * into ev from events where id = p_event_id;
  if not found or ev.status <> 'published' then return err('EVENT_NOT_AVAILABLE', 'This event is not available for booking.'); end if;
  if now() < ev.reg_opens_at then return err('REGISTRATION_NOT_OPEN', 'Registration has not opened yet.'); end if;
  if now() > ev.reg_closes_at or now() > ev.ends_at then return err('REGISTRATION_CLOSED', 'Registration for this event has closed.'); end if;

  select b2.id into b.id from bookings b2 where b2.user_id = v_uid and b2.event_id = p_event_id and b2.status = 'pending_payment' limit 1;
  if b.id is not null then return err('PENDING_EXISTS', 'You already have an unpaid booking for this event. Complete or cancel it first.', jsonb_build_object('booking_id', b.id)); end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then return err('NO_ITEMS', 'Select at least one ticket.'); end if;
  select array_agg(distinct (e->>'ticket_type_id')::uuid) into v_ids from jsonb_array_elements(p_items) e;
  select count(*) into v_cnt from (select id from ticket_types where id = any(v_ids) and event_id = p_event_id order by id for update) l;
  if v_cnt <> coalesce(array_length(v_ids, 1), 0) then return err('INVALID_TICKET_TYPE', 'One or more ticket types are invalid for this event.'); end if;

  for it in select * from jsonb_array_elements(p_items) loop
    q := coalesce((it->>'quantity')::int, 0);
    select * into tt from ticket_types where id = (it->>'ticket_type_id')::uuid;
    if q < 1 then return err('INVALID_QUANTITY', 'Quantity must be at least 1.'); end if;
    if q > tt.max_per_booking then return err('QUANTITY_LIMIT', 'You can book at most ' || tt.max_per_booking || ' "' || tt.name || '" tickets at a time.'); end if;
    if tt.quantity - tt.sold < q then
      return err('SOLD_OUT', case when tt.quantity - tt.sold = 0 then '"' || tt.name || '" is sold out.' else 'Only ' || (tt.quantity - tt.sold) || ' "' || tt.name || '" tickets are left.' end,
                 jsonb_build_object('ticket_type_id', tt.id, 'available', tt.quantity - tt.sold, 'can_waitlist', true));
    end if;
    v_qty := v_qty + q; v_sub := v_sub + tt.price_minor * q;
  end loop;

  v_cap := get_setting_int('max_tickets_per_user_per_event', 10);
  select count(*) into v_existing from tickets where event_id = p_event_id and attendee_id = v_uid and status <> 'cancelled';
  if v_existing + v_qty > v_cap then return err('USER_LIMIT', 'You can hold at most ' || v_cap || ' tickets for one event (you already have ' || v_existing || ').'); end if;

  cp := calc_coupon(p_coupon_code, p_event_id, v_uid, v_sub, true);
  if cp ? 'error' then return err(cp->>'error', cp->>'message'); end if;
  v_disc := (cp->>'discount')::int; v_coupon := nullif(cp->>'coupon_id','')::uuid;

  v_hold := get_setting_int('payment_hold_minutes', 10);
  begin
    insert into bookings(user_id, event_id, status, subtotal_minor, discount_minor, total_minor, coupon_id, idempotency_key, expires_at)
    values (v_uid, p_event_id, 'pending_payment', v_sub, v_disc, v_sub - v_disc, v_coupon, p_idempotency_key, now() + make_interval(mins => v_hold))
    returning * into b;
  exception when unique_violation then
    select * into b from bookings where user_id = v_uid and idempotency_key = p_idempotency_key;
    return jsonb_build_object('ok', true, 'duplicate', true, 'booking_id', b.id, 'reference', b.reference, 'status', b.status, 'total_minor', b.total_minor, 'requires_payment', b.status = 'pending_payment');
  end;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into tt from ticket_types where id = (it->>'ticket_type_id')::uuid;
    insert into booking_items(booking_id, ticket_type_id, quantity, unit_price_minor) values (b.id, tt.id, (it->>'quantity')::int, tt.price_minor);
    update ticket_types set sold = sold + (it->>'quantity')::int where id = tt.id;
  end loop;
  if v_coupon is not null then
    insert into coupon_redemptions(coupon_id, booking_id, user_id, discount_minor) values (v_coupon, b.id, v_uid, v_disc);
    update coupons set used_count = used_count + 1 where id = v_coupon;
  end if;
  if b.total_minor = 0 then perform confirm_booking_internal(b.id); end if;
  select status into v_status from bookings where id = b.id;
  return jsonb_build_object('ok', true, 'booking_id', b.id, 'reference', b.reference, 'status', v_status, 'total_minor', b.total_minor,
                            'discount_minor', v_disc, 'requires_payment', v_status = 'pending_payment');
end $$;

-- ---------- payments (server-only: service_role) ----------
create function record_payment_result(p_booking_id uuid, p_user_id uuid, p_idempotency_key text, p_outcome payment_status, p_method_label text, p_failure_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b bookings; pay payments; tts uuid[]; ev events;
begin
  select * into b from bookings where id = p_booking_id and user_id = p_user_id for update;
  if not found then return err('NOT_FOUND', 'Booking not found.'); end if;
  if p_idempotency_key is not null then
    select * into pay from payments where booking_id = b.id and idempotency_key = p_idempotency_key;
    if found then return jsonb_build_object('ok', pay.status = 'succeeded', 'duplicate', true, 'payment_status', pay.status, 'transaction_id', pay.transaction_id, 'booking_status', b.status,
                                            'error', case when pay.status = 'succeeded' then null else 'PAYMENT_' || upper(pay.status::text) end, 'message', pay.failure_reason); end if;
  end if;
  if b.status = 'confirmed' then return err('ALREADY_PAID', 'This booking has already been paid. No additional charge was made.', jsonb_build_object('booking_status', b.status)); end if;
  if b.status <> 'pending_payment' then return err('BOOKING_NOT_PAYABLE', 'This booking can no longer be paid.', jsonb_build_object('booking_status', b.status)); end if;
  if b.expires_at < now() then
    select array_agg(ticket_type_id) into tts from booking_items where booking_id = b.id;
    perform release_booking(b.id, 'expired', true);
    perform promote_waitlist(t) from unnest(tts) t;
    return err('BOOKING_EXPIRED', 'Your reservation expired. Please start again.');
  end if;
  insert into payments(booking_id, amount_minor, status, method_label, failure_reason, idempotency_key)
  values (b.id, b.total_minor, p_outcome, p_method_label, p_failure_reason, p_idempotency_key) returning * into pay;
  select * into ev from events where id = b.event_id;
  if p_outcome = 'succeeded' then
    perform confirm_booking_internal(b.id);
    perform notify(b.user_id, 'payment_success', 'Payment received', 'Payment of ₹' || (b.total_minor / 100.0)::numeric(12,2) || ' for ' || b.reference || ' succeeded (demo).', '/attendee/bookings/' || b.id, b.event_id);
    return jsonb_build_object('ok', true, 'payment_status', 'succeeded', 'transaction_id', pay.transaction_id, 'booking_status', 'confirmed', 'booking_id', b.id);
  elsif p_outcome = 'cancelled' then
    select array_agg(ticket_type_id) into tts from booking_items where booking_id = b.id;
    perform release_booking(b.id, 'cancelled', true);
    perform promote_waitlist(t) from unnest(tts) t;
    return jsonb_build_object('ok', false, 'error', 'PAYMENT_CANCELLED', 'message', 'Payment was cancelled. Your reservation has been released.', 'payment_status', 'cancelled', 'transaction_id', pay.transaction_id, 'booking_status', 'cancelled');
  else
    perform notify(b.user_id, 'payment_failed', 'Payment failed', coalesce(p_failure_reason, 'Your payment could not be completed.') || ' You can retry before your reservation expires.', '/checkout/' || b.id, b.event_id);
    return jsonb_build_object('ok', false, 'error', 'PAYMENT_' || upper(p_outcome::text), 'message', coalesce(p_failure_reason, 'Payment failed.'), 'payment_status', p_outcome, 'transaction_id', pay.transaction_id, 'booking_status', 'pending_payment');
  end if;
end $$;

-- ---------- cancellation & refund simulation ----------
create function cancel_booking_core(p_booking uuid, p_by uuid, p_reason text, p_promote boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; pay payments; v_refund int := 0; v_ref text; tts uuid[]; t uuid; ev events;
begin
  select * into b from bookings where id = p_booking;
  select * into ev from events where id = b.event_id;
  select array_agg(ticket_type_id) into tts from booking_items where booking_id = p_booking;
  update tickets set status = 'cancelled' where booking_id = p_booking and status = 'valid';
  perform release_booking(p_booking, 'cancelled', false);
  select * into pay from payments where booking_id = p_booking and status = 'succeeded';
  if found and pay.amount_minor > 0 then
    insert into refunds(booking_id, payment_id, amount_minor) values (p_booking, pay.id, pay.amount_minor)
    on conflict (booking_id) do nothing returning refund_ref, amount_minor into v_ref, v_refund;
  end if;
  insert into cancellations(booking_id, cancelled_by, reason, refund_minor) values (p_booking, p_by, p_reason, coalesce(v_refund, 0)) on conflict (booking_id) do nothing;
  perform notify(b.user_id, 'booking_cancelled', 'Booking cancelled',
                 'Booking ' || b.reference || ' for "' || ev.title || '" was cancelled.' || case when v_refund > 0 then ' A simulated refund of ₹' || (v_refund / 100.0)::numeric(12,2) || ' was issued.' else '' end,
                 '/attendee/bookings/' || b.id, b.event_id);
  if p_promote then foreach t in array coalesce(tts, '{}'::uuid[]) loop perform promote_waitlist(t); end loop; end if;
  return jsonb_build_object('ok', true, 'refund_minor', coalesce(v_refund, 0), 'refund_ref', v_ref);
end $$;

create function cancel_booking(p_booking_id uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; ev events;
begin
  if auth.uid() is null then return err('UNAUTHENTICATED', 'Please sign in.'); end if;
  select * into b from bookings where id = p_booking_id and user_id = auth.uid() for update;
  if not found then return err('NOT_FOUND', 'Booking not found.'); end if;
  if b.status = 'cancelled' or b.status = 'expired' then return err('ALREADY_CANCELLED', 'This booking is already cancelled.'); end if;
  if b.status = 'pending_payment' then
    perform release_booking(b.id, 'cancelled', true);
    perform promote_waitlist(ticket_type_id) from (select distinct ticket_type_id from booking_items where booking_id = b.id) x;
    return jsonb_build_object('ok', true, 'refund_minor', 0);
  end if;
  select * into ev from events where id = b.event_id;
  if exists (select 1 from tickets where booking_id = b.id and status = 'checked_in') then
    return err('ALREADY_CHECKED_IN', 'Checked-in tickets cannot be cancelled.'); end if;
  if ev.status = 'completed' or now() >= ev.starts_at then return err('EVENT_STARTED', 'This event has already started, so the booking cannot be cancelled.'); end if;
  if now() > ev.starts_at - make_interval(hours => ev.cancellation_hours) then
    return err('CANCELLATION_WINDOW_CLOSED', 'Cancellations close ' || ev.cancellation_hours || ' hours before the event starts.'); end if;
  return cancel_booking_core(b.id, auth.uid(), coalesce(p_reason, 'Cancelled by attendee'), true);
end $$;

-- ---------- waitlist ----------
create function join_waitlist(p_ticket_type_id uuid, p_quantity int default 1) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tt ticket_types; ev events; v_id uuid; v_pos int;
begin
  if auth.uid() is null then return err('UNAUTHENTICATED', 'Please sign in.'); end if;
  perform expire_stale_bookings();
  select * into tt from ticket_types where id = p_ticket_type_id for update;
  if not found then return err('NOT_FOUND', 'Ticket type not found.'); end if;
  select * into ev from events where id = tt.event_id;
  if ev.status <> 'published' or ev.reg_closes_at < now() then return err('EVENT_NOT_AVAILABLE', 'This event is not accepting registrations.'); end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > tt.max_per_booking then return err('INVALID_QUANTITY', 'Invalid quantity.'); end if;
  if tt.quantity - tt.sold >= p_quantity then return err('NOT_SOLD_OUT', 'Tickets are still available - you can book them directly.'); end if;
  begin
    insert into waitlist_entries(event_id, ticket_type_id, user_id, quantity) values (ev.id, tt.id, auth.uid(), p_quantity) returning id into v_id;
  exception when unique_violation then
    return err('ALREADY_ON_WAITLIST', 'You are already on the waitlist for this ticket type.');
  end;
  select count(*) into v_pos from waitlist_entries where ticket_type_id = tt.id and status = 'waiting' and seq <= (select seq from waitlist_entries where id = v_id);
  return jsonb_build_object('ok', true, 'entry_id', v_id, 'position', v_pos);
end $$;

create function leave_waitlist(p_entry_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare e waitlist_entries; b bookings; tt uuid;
begin
  if auth.uid() is null then return err('UNAUTHENTICATED', 'Please sign in.'); end if;
  select * into e from waitlist_entries where id = p_entry_id and user_id = auth.uid() for update;
  if not found or e.status not in ('waiting','offered') then return err('NOT_FOUND', 'Waitlist entry not found.'); end if;
  if e.status = 'offered' and e.booking_id is not null then
    select * into b from bookings where id = e.booking_id for update;
    if b.status = 'pending_payment' then perform release_booking(b.id, 'cancelled', false); end if;
  end if;
  update waitlist_entries set status = 'left' where id = e.id;
  perform promote_waitlist(e.ticket_type_id);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- event lifecycle ----------
create function publish_event(p_event_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare ev events; v_n int; v_sum int;
begin
  select * into ev from events where id = p_event_id;
  if not found or (ev.organizer_id <> auth.uid() and not is_admin()) then return err('NOT_FOUND', 'Event not found.'); end if;
  if ev.status <> 'draft' then return err('INVALID_STATE', 'Only draft events can be published.'); end if;
  select count(*), coalesce(sum(quantity),0) into v_n, v_sum from ticket_types where event_id = ev.id;
  if v_n = 0 then return err('NO_TICKET_TYPES', 'Add at least one ticket type before publishing.'); end if;
  if v_sum > ev.capacity then return err('CAPACITY_EXCEEDED', 'Ticket quantities exceed event capacity.'); end if;
  if ev.reg_closes_at <= now() then return err('INVALID_WINDOW', 'The registration window must close in the future.'); end if;
  if ev.ends_at <= now() then return err('INVALID_WINDOW', 'The event must end in the future.'); end if;
  update events set status = 'published' where id = ev.id;
  perform audit('event.published', 'event', ev.id::text);
  return jsonb_build_object('ok', true);
end $$;

create function cancel_event(p_event_id uuid, p_reason text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare ev events; b record; n int := 0; w record;
begin
  select * into ev from events where id = p_event_id for update;
  if not found or (ev.organizer_id <> auth.uid() and not is_admin()) then return err('NOT_FOUND', 'Event not found.'); end if;
  if ev.status not in ('draft','published','suspended') then return err('INVALID_STATE', 'This event cannot be cancelled.'); end if;
  update events set status = 'cancelled', cancelled_reason = p_reason where id = ev.id;
  for b in select id, user_id, status from bookings where event_id = ev.id and status in ('confirmed','pending_payment') order by id for update loop
    if b.status = 'confirmed' then perform cancel_booking_core(b.id, auth.uid(), 'Event cancelled by organizer', false);
    else perform release_booking(b.id, 'cancelled', true); end if;
    perform notify(b.user_id, 'event_cancelled', 'Event cancelled', '"' || ev.title || '" has been cancelled.' || coalesce(' Reason: ' || p_reason, ''), '/attendee/bookings/' || b.id, ev.id);
    n := n + 1;
  end loop;
  update waitlist_entries set status = 'left' where event_id = ev.id and status in ('waiting','offered');
  perform audit('event.cancelled', 'event', ev.id::text, jsonb_build_object('reason', p_reason, 'bookings_cancelled', n));
  return jsonb_build_object('ok', true, 'bookings_cancelled', n);
end $$;

create function complete_past_events() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update events set status = 'completed' where status = 'published' and ends_at < now();
  get diagnostics n = row_count; return n;
end $$;

create function send_event_reminders() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into notifications(user_id, event_id, type, title, body, link)
  select distinct b.user_id, e.id, 'event_reminder', 'Reminder: ' || e.title, 'Starts ' || to_char(e.starts_at at time zone 'UTC', 'DD Mon YYYY HH24:MI') || ' UTC at ' || e.venue || '.', '/attendee/bookings/' || b.id
  from bookings b join events e on e.id = b.event_id
  where b.status = 'confirmed' and e.status = 'published' and e.starts_at > now() and e.starts_at <= now() + interval '24 hours'
  on conflict do nothing;
  get diagnostics n = row_count; return n;
end $$;

-- ---------- check-in ----------
create function checkin_ticket(p_event_id uuid, p_code text, p_commit boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t tickets; v_code text; att profiles; tt ticket_types; ev events; v_rows int; v_at timestamptz;
begin
  if auth.uid() is null then return err('UNAUTHENTICATED', 'Please sign in.'); end if;
  select * into ev from events where id = p_event_id;
  if not found or (ev.organizer_id <> auth.uid() and not is_admin()) then return err('FORBIDDEN', 'You are not authorised to check in attendees for this event.'); end if;
  v_code := regexp_replace(btrim(coalesce(p_code, '')), '^ENTRYFY:', '', 'i');
  if v_code = '' then return err('INVALID_TICKET', 'No ticket code provided.'); end if;
  select * into t from tickets where verify_token = lower(v_code) or ticket_code = upper(v_code);
  if not found then return err('INVALID_TICKET', 'Ticket not recognised.'); end if;
  if t.event_id <> p_event_id then return err('WRONG_EVENT', 'This ticket is for a different event.'); end if;
  if ev.status = 'cancelled' then return err('EVENT_CANCELLED', 'This event has been cancelled.'); end if;
  if t.status = 'cancelled' then return err('TICKET_CANCELLED', 'This ticket has been cancelled.'); end if;
  select * into att from profiles where id = t.attendee_id;
  select * into tt from ticket_types where id = t.ticket_type_id;
  if t.status = 'checked_in' then
    select checked_in_at into v_at from check_ins where ticket_id = t.id;
    return err('ALREADY_CHECKED_IN', 'This ticket was already checked in.', jsonb_build_object('checked_in_at', v_at, 'attendee', att.full_name, 'ticket_code', t.ticket_code));
  end if;
  if p_commit then
    update tickets set status = 'checked_in' where id = t.id and status = 'valid';
    get diagnostics v_rows = row_count;
    if v_rows = 0 then return err('ALREADY_CHECKED_IN', 'This ticket was already checked in.'); end if;
    insert into check_ins(ticket_id, event_id, checked_in_by) values (t.id, t.event_id, auth.uid()) returning checked_in_at into v_at;
    perform notify(t.attendee_id, 'ticket_verified', 'You are checked in', 'Your ticket ' || t.ticket_code || ' was verified for "' || ev.title || '".', '/attendee/tickets/' || t.id, ev.id);
  end if;
  return jsonb_build_object('ok', true, 'checked_in', p_commit, 'checked_in_at', v_at, 'attendee', att.full_name, 'ticket_code', t.ticket_code, 'ticket_type', tt.name);
end $$;

create function checkin_stats(p_event_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_total int; v_in int;
begin
  if not (owns_event(p_event_id) or is_admin()) then return err('FORBIDDEN', 'Not authorised.'); end if;
  select count(*) filter (where status <> 'cancelled'), count(*) filter (where status = 'checked_in') into v_total, v_in from tickets where event_id = p_event_id;
  return jsonb_build_object('ok', true, 'total', v_total, 'checked_in', v_in, 'rate', case when v_total = 0 then 0 else round(v_in * 100.0 / v_total, 1) end);
end $$;

-- ---------- reviews, reports, organizer access ----------
create function submit_review(p_event_id uuid, p_rating int, p_comment text) returns jsonb language plpgsql security definer set search_path = public as $$
declare ev events; p profiles; v_comment text := btrim(coalesce(p_comment, ''));
begin
  if auth.uid() is null then return err('UNAUTHENTICATED', 'Please sign in.'); end if;
  select * into ev from events where id = p_event_id;
  if not found then return err('NOT_FOUND', 'Event not found.'); end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then return err('INVALID_RATING', 'Rating must be between 1 and 5.'); end if;
  if char_length(v_comment) < 10 or char_length(v_comment) > 1000 then return err('INVALID_COMMENT', 'Review must be between 10 and 1000 characters.'); end if;
  if v_comment ~* '(https?://|www\.)' then return err('INVALID_COMMENT', 'Links are not allowed in reviews.'); end if;
  if ev.ends_at > now() or ev.status = 'cancelled' or not exists (select 1 from bookings where event_id = p_event_id and user_id = auth.uid() and status = 'confirmed') then
    return err('NOT_ELIGIBLE', 'Only attendees with a confirmed booking can review an event after it has ended.'); end if;
  select * into p from profiles where id = auth.uid();
  begin
    insert into event_reviews(event_id, user_id, reviewer_name, rating, comment)
    values (p_event_id, auth.uid(), coalesce(nullif(split_part(p.full_name, ' ', 1), ''), 'Attendee'), p_rating, v_comment);
  exception when unique_violation then return err('ALREADY_REVIEWED', 'You have already reviewed this event.'); end;
  return jsonb_build_object('ok', true);
end $$;

create function request_organizer_access(p_org_name text, p_bio text default null, p_website text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return err('UNAUTHENTICATED', 'Please sign in.'); end if;
  if char_length(btrim(coalesce(p_org_name, ''))) < 2 then return err('INVALID_NAME', 'Organization name is required.'); end if;
  if exists (select 1 from profiles where id = auth.uid() and role <> 'attendee') then return err('ALREADY_ORGANIZER', 'You already have organizer access.'); end if;
  insert into organizer_profiles(user_id, org_name, bio, website, status) values (auth.uid(), btrim(p_org_name), p_bio, nullif(btrim(coalesce(p_website, '')), ''), 'pending')
  on conflict (user_id) do update set org_name = excluded.org_name, bio = excluded.bio, website = excluded.website, status = 'pending', reviewed_at = null;
  return jsonb_build_object('ok', true);
end $$;

create function report_event(p_event_id uuid, p_reason text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return err('UNAUTHENTICATED', 'Please sign in.'); end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then return err('INVALID_REASON', 'Please describe the problem (min 5 characters).'); end if;
  insert into event_reports(event_id, reporter_id, reason) values (p_event_id, auth.uid(), left(btrim(p_reason), 500));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- administration (every action audited) ----------
create function admin_review_organizer(p_user uuid, p_approve boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return err('FORBIDDEN', 'Administrator access required.'); end if;
  perform set_config('entryfy.allow_role_change', 'on', true);
  update organizer_profiles set status = case when p_approve then 'approved'::organizer_status else 'rejected'::organizer_status end, reviewed_at = now() where user_id = p_user;
  if not found then return err('NOT_FOUND', 'Organizer request not found.'); end if;
  if p_approve then update profiles set role = 'organizer' where id = p_user and role = 'attendee'; end if;
  perform notify(p_user, 'organizer_review', case when p_approve then 'Organizer access approved' else 'Organizer request declined' end, '', case when p_approve then '/organizer' else '/attendee' end);
  perform audit(case when p_approve then 'organizer.approved' else 'organizer.rejected' end, 'user', p_user::text);
  return jsonb_build_object('ok', true);
end $$;

create function admin_set_user_active(p_user uuid, p_active boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return err('FORBIDDEN', 'Administrator access required.'); end if;
  if p_user = auth.uid() then return err('SELF_ACTION', 'You cannot change your own status.'); end if;
  perform set_config('entryfy.allow_role_change', 'on', true);
  update profiles set is_active = p_active where id = p_user;
  perform audit(case when p_active then 'user.enabled' else 'user.disabled' end, 'user', p_user::text);
  return jsonb_build_object('ok', true);
end $$;

create function admin_set_event_status(p_event uuid, p_status event_status) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return err('FORBIDDEN', 'Administrator access required.'); end if;
  if p_status not in ('suspended','published') then return err('INVALID_STATE', 'Only suspend or reinstate is allowed.'); end if;
  update events set status = p_status where id = p_event and ((p_status = 'suspended' and status = 'published') or (p_status = 'published' and status = 'suspended'));
  if not found then return err('INVALID_STATE', 'Event is not in a state that allows this action.'); end if;
  perform audit('event.' || p_status::text, 'event', p_event::text);
  return jsonb_build_object('ok', true);
end $$;

create function admin_set_featured(p_event uuid, p_featured boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return err('FORBIDDEN', 'Administrator access required.'); end if;
  update events set is_featured = p_featured where id = p_event;
  perform audit('event.featured', 'event', p_event::text, jsonb_build_object('featured', p_featured));
  return jsonb_build_object('ok', true);
end $$;

create function admin_set_coupon_active(p_coupon uuid, p_active boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return err('FORBIDDEN', 'Administrator access required.'); end if;
  update coupons set is_active = p_active where id = p_coupon;
  perform audit('coupon.active', 'coupon', p_coupon::text, jsonb_build_object('active', p_active));
  return jsonb_build_object('ok', true);
end $$;

create function admin_resolve_report(p_report uuid, p_status report_status, p_note text default null) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return err('FORBIDDEN', 'Administrator access required.'); end if;
  update event_reports set status = p_status, resolution_note = p_note where id = p_report;
  perform audit('report.' || p_status::text, 'report', p_report::text);
  return jsonb_build_object('ok', true);
end $$;

create function admin_set_setting(p_key text, p_value text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return err('FORBIDDEN', 'Administrator access required.'); end if;
  if p_key not in ('payment_hold_minutes','waitlist_offer_hours','max_tickets_per_user_per_event') then return err('INVALID_KEY', 'Unknown setting.'); end if;
  if p_value !~ '^[0-9]{1,4}$' or p_value::int < 1 then return err('INVALID_VALUE', 'Value must be a positive whole number.'); end if;
  insert into platform_settings(key, value, updated_by) values (p_key, p_value, auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform audit('setting.updated', 'setting', p_key, jsonb_build_object('value', p_value));
  return jsonb_build_object('ok', true);
end $$;

create function admin_log(p_action text, p_type text, p_id text, p_details jsonb default '{}') returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform audit(p_action, p_type, p_id, p_details);
end $$;

-- ---------- analytics (database-derived only) ----------
create function platform_stats() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'attendees', (select count(*) from profiles where is_active),
    'organizers', (select count(*) from profiles where role = 'organizer'),
    'events', (select count(*) from events where status in ('published','completed')),
    'tickets', (select count(*) from tickets where status <> 'cancelled'))
$$;

create function organizer_analytics() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r jsonb;
begin
  if v_uid is null or not (is_organizer() or is_admin()) then return err('FORBIDDEN', 'Organizer access required.'); end if;
  select jsonb_build_object('ok', true,
    'total_events', (select count(*) from events where organizer_id = v_uid),
    'published_events', (select count(*) from events where organizer_id = v_uid and status = 'published'),
    'total_registrations', (select count(*) from tickets t join events e on e.id = t.event_id where e.organizer_id = v_uid and t.status <> 'cancelled'),
    'confirmed_bookings', (select count(*) from bookings b join events e on e.id = b.event_id where e.organizer_id = v_uid and b.status = 'confirmed'),
    'available_tickets', (select coalesce(sum(tt.quantity - tt.sold), 0) from ticket_types tt join events e on e.id = tt.event_id where e.organizer_id = v_uid and e.status = 'published'),
    'ticket_sales_minor', (select coalesce(sum(b.total_minor), 0) from bookings b join events e on e.id = b.event_id where e.organizer_id = v_uid and b.status = 'confirmed'),
    'cancellations', (select count(*) from bookings b join events e on e.id = b.event_id where e.organizer_id = v_uid and b.status = 'cancelled' and exists (select 1 from cancellations c where c.booking_id = b.id)),
    'checked_in', (select count(*) from tickets t join events e on e.id = t.event_id where e.organizer_id = v_uid and t.status = 'checked_in'),
    'check_in_rate', (select case when count(*) filter (where t.status <> 'cancelled') = 0 then 0 else round(count(*) filter (where t.status = 'checked_in') * 100.0 / count(*) filter (where t.status <> 'cancelled'), 1) end
                      from tickets t join events e on e.id = t.event_id where e.organizer_id = v_uid),
    'events', coalesce((select jsonb_agg(x order by x->>'starts_at' desc) from (
        select jsonb_build_object('id', e.id, 'title', e.title, 'status', e.status, 'starts_at', e.starts_at, 'capacity', e.capacity,
          'sold', (select coalesce(sum(sold), 0) from ticket_types where event_id = e.id),
          'revenue_minor', (select coalesce(sum(total_minor), 0) from bookings where event_id = e.id and status = 'confirmed'),
          'checked_in', (select count(*) from tickets where event_id = e.id and status = 'checked_in')) x
        from events e where e.organizer_id = v_uid) s), '[]'::jsonb)) into r;
  return r;
end $$;

create function admin_analytics() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then return err('FORBIDDEN', 'Administrator access required.'); end if;
  return jsonb_build_object('ok', true,
    'total_users', (select count(*) from profiles),
    'total_organizers', (select count(*) from profiles where role = 'organizer'),
    'total_events', (select count(*) from events),
    'published_events', (select count(*) from events where status = 'published'),
    'total_registrations', (select count(*) from tickets where status <> 'cancelled'),
    'total_bookings', (select count(*) from bookings),
    'confirmed_bookings', (select count(*) from bookings where status = 'confirmed'),
    'revenue_minor', (select coalesce(sum(total_minor), 0) from bookings where status = 'confirmed'),
    'pending_organizers', (select count(*) from organizer_profiles where status = 'pending'),
    'open_reports', (select count(*) from event_reports where status = 'open'),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'events', (select count(*) from events e where e.category_id = c.id and e.status <> 'draft')) order by c.name) from event_categories c), '[]'::jsonb),
    'popular', coalesce((select jsonb_agg(x) from (select jsonb_build_object('id', e.id, 'title', e.title, 'sold', coalesce(sum(tt.sold), 0)) x
                  from events e left join ticket_types tt on tt.event_id = e.id where e.status in ('published','completed') group by e.id order by coalesce(sum(tt.sold), 0) desc, e.title limit 8) p), '[]'::jsonb),
    'activity', coalesce((select jsonb_agg(x order by x->>'day') from (select jsonb_build_object('day', to_char(d::date, 'YYYY-MM-DD'), 'bookings', (select count(*) from bookings b where b.created_at::date = d::date)) x
                  from generate_series(current_date - 13, current_date, interval '1 day') d) a), '[]'::jsonb));
end $$;

-- ---------- discovery view ----------
create view event_listing with (security_invoker = true) as
select e.id, e.title, e.description, e.image_url, e.venue, e.city, e.starts_at, e.ends_at, e.reg_opens_at, e.reg_closes_at, e.capacity, e.status,
       e.is_featured, e.organizer_id, e.category_id, e.created_at, c.slug as category_slug, c.name as category_name, op.org_name as organizer_name,
       (select min(price_minor) from ticket_types t where t.event_id = e.id) as min_price_minor,
       (select coalesce(sum(quantity), 0) from ticket_types t where t.event_id = e.id)::int as total_quantity,
       (select coalesce(sum(sold), 0) from ticket_types t where t.event_id = e.id)::int as total_sold,
       (select round(avg(rating), 1) from event_reviews r where r.event_id = e.id) as avg_rating,
       (select count(*) from event_reviews r where r.event_id = e.id)::int as review_count,
       lower(e.title || ' ' || e.description || ' ' || e.venue || ' ' || e.city || ' ' || coalesce(c.name, '')) as search_text
from events e left join event_categories c on c.id = e.category_id left join organizer_profiles op on op.user_id = e.organizer_id;
