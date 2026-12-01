-- =====================================================================
-- Entryfy · Migration 1 · Core schema (tables, constraints, indexes)
-- Money is stored as integer minor units (paise). Currency: INR (demo).
-- =====================================================================
create type user_role        as enum ('attendee','organizer','admin');
create type event_status     as enum ('draft','published','completed','cancelled','suspended');
create type booking_status   as enum ('pending_payment','confirmed','cancelled','expired');
create type ticket_status    as enum ('valid','checked_in','cancelled');
create type payment_status   as enum ('succeeded','failed','declined','cancelled');
create type discount_type    as enum ('percent','fixed');
create type waitlist_status  as enum ('waiting','offered','converted','left','expired');
create type organizer_status as enum ('pending','approved','rejected');
create type report_status    as enum ('open','resolved','dismissed');

create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  full_name   text not null default '' check (char_length(full_name) <= 100),
  phone       text check (phone is null or phone ~ '^[0-9+() -]{7,20}$'),
  avatar_url  text,
  role        user_role not null default 'attendee',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index profiles_role_idx on profiles(role);
create index profiles_email_idx on profiles(lower(email));

create table organizer_profiles (
  user_id     uuid primary key references profiles(id) on delete cascade,
  org_name    text not null check (char_length(org_name) between 2 and 100),
  bio         text check (char_length(bio) <= 1000),
  website     text check (website is null or website ~* '^https?://'),
  status      organizer_status not null default 'pending',
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz
);

create table event_categories (
  id         smallserial primary key,
  slug       text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name       text not null unique check (char_length(name) between 2 and 50),
  icon       text not null default 'sparkles',
  created_at timestamptz not null default now()
);

create table events (
  id            uuid primary key default gen_random_uuid(),
  organizer_id  uuid not null references profiles(id),
  category_id   smallint references event_categories(id),
  title         text not null check (char_length(title) between 3 and 150),
  description   text not null default '' check (char_length(description) <= 5000),
  image_url     text,
  venue         text not null check (char_length(venue) between 2 and 150),
  city          text not null check (char_length(city) between 2 and 80),
  address       text,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  reg_opens_at  timestamptz not null,
  reg_closes_at timestamptz not null,
  capacity      integer not null check (capacity > 0),
  status        event_status not null default 'draft',
  terms         text check (char_length(terms) <= 3000),
  cancellation_hours integer not null default 24 check (cancellation_hours >= 0),
  is_featured   boolean not null default false,
  cancelled_reason text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint events_end_after_start check (ends_at > starts_at),
  constraint events_reg_window_valid check (reg_closes_at > reg_opens_at),
  constraint events_reg_closes_before_end check (reg_closes_at <= ends_at)
);
create index events_organizer_idx on events(organizer_id);
create index events_status_start_idx on events(status, starts_at);
create index events_category_idx on events(category_id);
create index events_city_idx on events(lower(city));

create table ticket_types (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references events(id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 60),
  description     text check (char_length(description) <= 300),
  price_minor     integer not null check (price_minor >= 0),
  quantity        integer not null check (quantity > 0),
  sold            integer not null default 0 check (sold >= 0),   -- confirmed + currently held
  max_per_booking integer not null default 10 check (max_per_booking between 1 and 20),
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  constraint ticket_types_not_oversold check (sold <= quantity),
  constraint ticket_types_unique_name unique (event_id, name)
);
create index ticket_types_event_idx on ticket_types(event_id);

create table coupons (
  id               uuid primary key default gen_random_uuid(),
  code             text not null check (code ~ '^[A-Z0-9_-]{3,30}$'),
  organizer_id     uuid not null references profiles(id),
  event_id         uuid references events(id) on delete cascade,  -- null = all of this organizer's events
  discount_type    discount_type not null,
  discount_value   integer not null check (discount_value > 0),
  min_amount_minor integer not null default 0 check (min_amount_minor >= 0),
  max_uses         integer check (max_uses is null or max_uses > 0),
  per_user_limit   integer not null default 1 check (per_user_limit > 0),
  used_count       integer not null default 0 check (used_count >= 0),
  valid_from       timestamptz not null default now(),
  valid_until      timestamptz,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  constraint coupons_percent_range check (discount_type <> 'percent' or discount_value <= 100),
  constraint coupons_valid_range check (valid_until is null or valid_until > valid_from),
  constraint coupons_not_overused check (max_uses is null or used_count <= max_uses)
);
create unique index coupons_code_uniq on coupons(code);
create index coupons_organizer_idx on coupons(organizer_id);

create table waitlist_entries (
  id               uuid primary key default gen_random_uuid(),
  seq              bigint generated always as identity,
  event_id         uuid not null references events(id) on delete cascade,
  ticket_type_id   uuid not null references ticket_types(id) on delete cascade,
  user_id          uuid not null references profiles(id) on delete cascade,
  quantity         integer not null check (quantity between 1 and 20),
  status           waitlist_status not null default 'waiting',
  booking_id       uuid,
  offered_at       timestamptz,
  offer_expires_at timestamptz,
  created_at       timestamptz not null default now()
);
create unique index waitlist_one_active_per_user on waitlist_entries(ticket_type_id, user_id) where status in ('waiting','offered');
create index waitlist_queue_idx on waitlist_entries(ticket_type_id, seq) where status = 'waiting';
create index waitlist_user_idx on waitlist_entries(user_id);

create table bookings (
  id             uuid primary key default gen_random_uuid(),
  reference      text not null unique default ('ENT-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
  user_id        uuid not null references profiles(id),
  event_id       uuid not null references events(id),
  status         booking_status not null default 'pending_payment',
  subtotal_minor integer not null check (subtotal_minor >= 0),
  discount_minor integer not null default 0 check (discount_minor >= 0),
  total_minor    integer not null check (total_minor >= 0),
  coupon_id      uuid references coupons(id),
  idempotency_key text,
  waitlist_entry_id uuid references waitlist_entries(id),
  expires_at     timestamptz,
  created_at     timestamptz not null default now(),
  confirmed_at   timestamptz,
  cancelled_at   timestamptz,
  constraint bookings_total_consistent check (total_minor = subtotal_minor - discount_minor),
  constraint bookings_idem_uniq unique (user_id, idempotency_key)
);
create index bookings_user_idx on bookings(user_id, created_at desc);
create index bookings_event_idx on bookings(event_id, status);
create index bookings_pending_expiry_idx on bookings(expires_at) where status = 'pending_payment';
alter table waitlist_entries add constraint waitlist_booking_fk foreign key (booking_id) references bookings(id);

create table booking_items (
  id               uuid primary key default gen_random_uuid(),
  booking_id       uuid not null references bookings(id) on delete cascade,
  ticket_type_id   uuid not null references ticket_types(id),
  quantity         integer not null check (quantity > 0),
  unit_price_minor integer not null check (unit_price_minor >= 0)
);
create index booking_items_booking_idx on booking_items(booking_id);
create index booking_items_type_idx on booking_items(ticket_type_id);

create table tickets (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid not null references bookings(id) on delete cascade,
  event_id       uuid not null references events(id),
  ticket_type_id uuid not null references ticket_types(id),
  attendee_id    uuid not null references profiles(id),
  ticket_code    text not null unique default ('TKT-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  verify_token   text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  status         ticket_status not null default 'valid',
  created_at     timestamptz not null default now()
);
create index tickets_booking_idx on tickets(booking_id);
create index tickets_event_idx on tickets(event_id, status);
create index tickets_attendee_idx on tickets(attendee_id);

create table payments (
  id              uuid primary key default gen_random_uuid(),
  booking_id      uuid not null references bookings(id),
  transaction_id  text not null unique default ('TXN-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  amount_minor    integer not null check (amount_minor >= 0),
  status          payment_status not null,
  method_label    text not null,            -- e.g. 'Demo Card ····4242'. Never a real card number.
  failure_reason  text,
  idempotency_key text,
  created_at      timestamptz not null default now(),
  constraint payments_idem_uniq unique (booking_id, idempotency_key)
);
create unique index payments_one_success_per_booking on payments(booking_id) where status = 'succeeded';
create index payments_booking_idx on payments(booking_id);

create table coupon_redemptions (
  id             uuid primary key default gen_random_uuid(),
  coupon_id      uuid not null references coupons(id),
  booking_id     uuid not null unique references bookings(id),
  user_id        uuid not null references profiles(id),
  discount_minor integer not null check (discount_minor >= 0),
  released       boolean not null default false,
  created_at     timestamptz not null default now()
);
create index coupon_redemptions_coupon_user_idx on coupon_redemptions(coupon_id, user_id);

create table check_ins (
  id            uuid primary key default gen_random_uuid(),
  ticket_id     uuid not null unique references tickets(id),
  event_id      uuid not null references events(id),
  checked_in_by uuid not null references profiles(id),
  checked_in_at timestamptz not null default now()
);
create index check_ins_event_idx on check_ins(event_id);

create table cancellations (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null unique references bookings(id),
  cancelled_by uuid references profiles(id),
  reason       text,
  refund_minor integer not null default 0 check (refund_minor >= 0),
  created_at   timestamptz not null default now()
);

create table refunds (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null unique references bookings(id),   -- one refund per booking, enforced by the database
  payment_id   uuid not null references payments(id),
  refund_ref   text not null unique default ('RFD-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  amount_minor integer not null check (amount_minor > 0),
  status       text not null default 'processed' check (status = 'processed'),  -- simulated, instant
  created_at   timestamptz not null default now()
);

create table notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  event_id     uuid references events(id) on delete cascade,
  type         text not null,
  title        text not null,
  body         text not null default '',
  link         text,
  is_read      boolean not null default false,
  email_status text not null default 'not_sent' check (email_status in ('not_sent','logged','sent')),
  created_at   timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id, is_read, created_at desc);
create unique index notifications_one_reminder on notifications(user_id, event_id, type) where type = 'event_reminder';

create table event_reviews (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references events(id) on delete cascade,
  user_id       uuid not null references profiles(id) on delete cascade,
  reviewer_name text not null,
  rating        smallint not null check (rating between 1 and 5),
  comment       text not null check (char_length(comment) between 10 and 1000),
  created_at    timestamptz not null default now(),
  constraint one_review_per_user_event unique (event_id, user_id)
);
create index event_reviews_event_idx on event_reviews(event_id);

create table event_reports (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references events(id) on delete cascade,
  reporter_id     uuid not null references profiles(id) on delete cascade,
  reason          text not null check (char_length(reason) between 5 and 500),
  status          report_status not null default 'open',
  resolution_note text,
  created_at      timestamptz not null default now()
);
create index event_reports_status_idx on event_reports(status);

create table audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  entity_type text not null,
  entity_id   text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs(created_at desc);

create table platform_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
