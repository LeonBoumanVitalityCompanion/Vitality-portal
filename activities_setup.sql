-- Maak de activities tabel aan
create table if not exists activities (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  title text not null,
  description text,
  activity_date timestamptz not null,
  type text default 'afspraak', -- 'afspraak', 'activiteit', 'herinnering', 'vergadering'
  user_id uuid references auth.users(id) on delete cascade,
  user_name text
);

-- RLS policies
alter table activities enable row level security;

create policy "Ingelogde gebruikers mogen activities zien"
  on activities for select
  using (auth.role() = 'authenticated');

create policy "Ingelogde gebruikers mogen activities aanmaken"
  on activities for insert
  with check (auth.uid() = user_id);

create policy "Eigenaar mag activity bijwerken"
  on activities for update
  using (auth.uid() = user_id);

create policy "Eigenaar mag activity verwijderen"
  on activities for delete
  using (auth.uid() = user_id);
