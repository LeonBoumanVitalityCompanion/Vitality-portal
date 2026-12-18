-- Maak de todo tabel aan
create table if not exists todos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  text text not null,
  completed boolean default false,
  completed_at timestamptz,
  user_id uuid references auth.users(id) on delete cascade,
  user_name text
);

-- Iedereen die ingelogd is mag lezen en schrijven
alter table todos enable row level security;

create policy "Ingelogde gebruikers mogen todos zien"
  on todos for select
  using (auth.role() = 'authenticated');

create policy "Ingelogde gebruikers mogen todos aanmaken"
  on todos for insert
  with check (auth.role() = 'authenticated');

create policy "Ingelogde gebruikers mogen todos bijwerken"
  on todos for update
  using (auth.role() = 'authenticated');

create policy "Ingelogde gebruikers mogen todos verwijderen"
  on todos for delete
  using (auth.role() = 'authenticated');
