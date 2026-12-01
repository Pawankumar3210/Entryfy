-- =====================================================================
-- Entryfy · Migration 3 · Row Level Security, column grants, function privileges
-- Principle: writes to inventory/money tables happen ONLY through SECURITY
-- DEFINER functions. Direct table writes are limited to low-risk columns.
-- =====================================================================
do $$ declare t text; begin
  foreach t in array array['profiles','organizer_profiles','event_categories','events','ticket_types','coupons','waitlist_entries','bookings','booking_items',
    'tickets','payments','coupon_redemptions','check_ins','cancellations','refunds','notifications','event_reviews','event_reports','audit_logs','platform_settings']
  loop execute format('alter table %I enable row level security', t); end loop;
end $$;

-- Start from zero table privileges for client roles, then grant precisely.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to anon, authenticated;   -- narrowed by RLS below
grant all on all tables in schema public to service_role;

-- profiles
create policy profiles_select on profiles for select to authenticated using (id = auth.uid() or is_admin() or organizer_sees_profile(id));
create policy profiles_update_own on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke select on profiles from anon;
grant update (full_name, phone, avatar_url) on profiles to authenticated;

-- organizer_profiles
create policy orgp_select on organizer_profiles for select using (status = 'approved' or user_id = auth.uid() or is_admin());
create policy orgp_update_own on organizer_profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant update (org_name, bio, website) on organizer_profiles to authenticated;

-- categories (public read, admin write)
create policy cat_select on event_categories for select using (true);
create policy cat_admin_ins on event_categories for insert to authenticated with check (is_admin());
create policy cat_admin_upd on event_categories for update to authenticated using (is_admin()) with check (is_admin());
create policy cat_admin_del on event_categories for delete to authenticated using (is_admin() and not exists (select 1 from events where category_id = event_categories.id));
grant insert, update, delete on event_categories to authenticated;

-- events
create policy events_select on events for select using (status in ('published','completed','cancelled') or organizer_id = auth.uid() or is_admin());
create policy events_insert on events for insert to authenticated with check (organizer_id = auth.uid() and is_organizer() and status = 'draft');
create policy events_update on events for update to authenticated using (organizer_id = auth.uid() and is_organizer() and status in ('draft','published'))
  with check (organizer_id = auth.uid() and status in ('draft','published'));
create policy events_delete on events for delete to authenticated using (organizer_id = auth.uid() and status = 'draft');
grant insert (organizer_id, category_id, title, description, image_url, venue, city, address, starts_at, ends_at, reg_opens_at, reg_closes_at, capacity, terms, cancellation_hours) on events to authenticated;
grant update (category_id, title, description, image_url, venue, city, address, starts_at, ends_at, reg_opens_at, reg_closes_at, capacity, terms, cancellation_hours) on events to authenticated;
grant delete on events to authenticated;

-- ticket types
create policy tt_select on ticket_types for select using (exists (select 1 from events e where e.id = event_id));
create policy tt_insert on ticket_types for insert to authenticated with check (owns_event(event_id) and exists (select 1 from events e where e.id = event_id and e.status in ('draft','published')));
create policy tt_update on ticket_types for update to authenticated using (owns_event(event_id)) with check (owns_event(event_id));
create policy tt_delete on ticket_types for delete to authenticated using (owns_event(event_id) and sold = 0);
grant insert (event_id, name, description, price_minor, quantity, max_per_booking, sort_order) on ticket_types to authenticated;
grant update (name, description, price_minor, quantity, max_per_booking, sort_order) on ticket_types to authenticated;
grant delete on ticket_types to authenticated;

-- coupons (never visible to attendees; they validate via RPC)
revoke select on coupons from anon;
create policy coupons_select on coupons for select to authenticated using (organizer_id = auth.uid() or is_admin());
create policy coupons_insert on coupons for insert to authenticated with check (organizer_id = auth.uid() and is_organizer() and (event_id is null or owns_event(event_id)));
create policy coupons_update on coupons for update to authenticated using (organizer_id = auth.uid()) with check (organizer_id = auth.uid() and (event_id is null or owns_event(event_id)));
create policy coupons_delete on coupons for delete to authenticated using (organizer_id = auth.uid() and used_count = 0);
grant insert (code, organizer_id, event_id, discount_type, discount_value, min_amount_minor, max_uses, per_user_limit, valid_from, valid_until, is_active) on coupons to authenticated;
grant update (event_id, discount_value, min_amount_minor, max_uses, per_user_limit, valid_from, valid_until, is_active) on coupons to authenticated;
grant delete on coupons to authenticated;

-- read-only transactional tables
revoke select on bookings, booking_items, tickets, payments, coupon_redemptions, check_ins, cancellations, refunds, waitlist_entries, notifications, audit_logs, event_reports from anon;
create policy bookings_select on bookings for select to authenticated using (user_id = auth.uid() or owns_event(event_id) or is_admin());
create policy items_select on booking_items for select to authenticated using (exists (select 1 from bookings b where b.id = booking_id));
create policy tickets_select on tickets for select to authenticated using (attendee_id = auth.uid() or owns_event(event_id) or is_admin());
create policy payments_select on payments for select to authenticated using (exists (select 1 from bookings b where b.id = booking_id));
create policy redemptions_select on coupon_redemptions for select to authenticated using (user_id = auth.uid() or is_admin() or exists (select 1 from coupons c where c.id = coupon_id and c.organizer_id = auth.uid()));
create policy checkins_select on check_ins for select to authenticated using (owns_event(event_id) or is_admin());
create policy cancellations_select on cancellations for select to authenticated using (exists (select 1 from bookings b where b.id = booking_id));
create policy refunds_select on refunds for select to authenticated using (exists (select 1 from bookings b where b.id = booking_id));
create policy waitlist_select on waitlist_entries for select to authenticated using (user_id = auth.uid() or owns_event(event_id) or is_admin());

-- notifications: own only; only is_read may be changed
create policy notif_select on notifications for select to authenticated using (user_id = auth.uid());
create policy notif_update on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant update (is_read) on notifications to authenticated;

-- reviews (public read; created through submit_review only)
create policy reviews_select on event_reviews for select using (exists (select 1 from events e where e.id = event_id));

-- reports
create policy reports_select on event_reports for select to authenticated using (reporter_id = auth.uid() or is_admin());

-- audit + settings
create policy audit_admin on audit_logs for select to authenticated using (is_admin());
create policy settings_select on platform_settings for select to authenticated using (true);
revoke select on platform_settings from anon;

-- ---------- function privileges ----------
-- Internal helpers: not callable from the API at all.
revoke execute on function notify(uuid,text,text,text,text,uuid), audit(text,text,text,jsonb), calc_coupon(text,uuid,uuid,int,boolean),
  confirm_booking_internal(uuid), release_booking(uuid,booking_status,boolean), promote_waitlist(uuid), expire_stale_bookings(),
  cancel_booking_core(uuid,uuid,text,boolean), set_updated_at(), handle_new_user(), protect_profile_role(), check_event_transition(),
  enforce_ticket_capacity(), enforce_capacity_on_event(), notify_event_changed(), err(text,text,jsonb), get_setting_int(text,int)
  from public, anon, authenticated;
-- Server-only (service_role): payment results, reminders.
revoke execute on function record_payment_result(uuid,uuid,text,payment_status,text,text), send_event_reminders(), complete_past_events(), admin_log(text,text,text,jsonb) from public, anon, authenticated;
-- Signed-in RPCs.
revoke execute on function preview_coupon(uuid,jsonb,text), create_booking(uuid,jsonb,text,text), cancel_booking(uuid,text), join_waitlist(uuid,int), leave_waitlist(uuid),
  publish_event(uuid), cancel_event(uuid,text), checkin_ticket(uuid,text,boolean), checkin_stats(uuid), submit_review(uuid,int,text), request_organizer_access(text,text,text),
  report_event(uuid,text), admin_review_organizer(uuid,boolean), admin_set_user_active(uuid,boolean), admin_set_event_status(uuid,event_status), admin_set_featured(uuid,boolean),
  admin_set_coupon_active(uuid,boolean), admin_resolve_report(uuid,report_status,text), admin_set_setting(text,text), organizer_analytics(), admin_analytics(),
  is_admin(), is_organizer(), owns_event(uuid), organizer_sees_profile(uuid) from public, anon;
-- Policies on public tables (events, ticket_types...) call these helpers, so anon needs EXECUTE too. They return false when auth.uid() is null.
grant execute on function is_admin(), is_organizer(), owns_event(uuid), organizer_sees_profile(uuid) to anon, authenticated;
grant execute on function preview_coupon(uuid,jsonb,text), create_booking(uuid,jsonb,text,text), cancel_booking(uuid,text), join_waitlist(uuid,int), leave_waitlist(uuid),
  publish_event(uuid), cancel_event(uuid,text), checkin_ticket(uuid,text,boolean), checkin_stats(uuid), submit_review(uuid,int,text), request_organizer_access(text,text,text),
  report_event(uuid,text), admin_review_organizer(uuid,boolean), admin_set_user_active(uuid,boolean), admin_set_event_status(uuid,event_status), admin_set_featured(uuid,boolean),
  admin_set_coupon_active(uuid,boolean), admin_resolve_report(uuid,report_status,text), admin_set_setting(text,text), organizer_analytics(), admin_analytics() to authenticated;
grant execute on function complete_past_events(), send_event_reminders(), record_payment_result(uuid,uuid,text,payment_status,text,text), admin_log(text,text,text,jsonb) to service_role;
grant execute on function platform_stats() to anon, authenticated;
-- complete_past_events is idempotent and harmless; let signed-in dashboards call it.
grant execute on function complete_past_events() to authenticated;
