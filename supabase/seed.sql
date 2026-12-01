-- Reference data only (safe for every environment). Demo users/events: `npm run db:seed` (dev/test only).
insert into event_categories (slug, name, icon) values
  ('technology','Technology','cpu'),('education','Education','graduation-cap'),('workshops','Workshops','wrench'),
  ('music','Music','music'),('cultural','Cultural','landmark'),('sports','Sports','trophy'),('business','Business','briefcase'),
  ('conferences','Conferences','mic'),('festivals','Festivals','party-popper'),('community','Social & Community','users')
on conflict (slug) do nothing;
insert into platform_settings (key, value) values ('payment_hold_minutes','10'),('waitlist_offer_hours','24'),('max_tickets_per_user_per_event','10')
on conflict (key) do nothing;
