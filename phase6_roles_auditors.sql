-- =====================================================================
-- PHASE 6 — Rollen, externe auditors (HI), opmerkingen en privé-opslag
-- Vitality Companion Portal
--
-- Uitvoeren in: Supabase Dashboard → SQL Editor (als postgres).
-- Het script is idempotent: het mag meerdere keren gedraaid worden.
--
-- Wat dit script doet:
--   1. Rollen in `profiles`: admin | member | auditor | inactive
--      - Bestaande gebruikers worden 'member'; leon@vitalitycompanion.com wordt 'admin'.
--      - Nieuwe accounts krijgen standaard 'inactive' (geen toegang) tot een admin de rol zet.
--      - Gebruikers kunnen hun eigen rol niet wijzigen (trigger).
--   2. Auditor-scope: auditors zien alleen de map '1. MDR-Certificering' + submappen,
--      alleen-lezen. Beheer via tabel `auditor_scope_roots`.
--   3. Alle overige tabellen (CRM, offertes, facturen, productie, taken, activiteiten)
--      worden afgeschermd tot interne gebruikers via RESTRICTIVE policies. Bestaande
--      policies blijven bestaan en werken voor interne gebruikers zoals voorheen.
--   4. Tabel `document_comments` voor opmerkingen (geen verwijderen: audit trail).
--   5. Storage-bucket `documents` wordt PRIVÉ. Lezen/schrijven alleen met login,
--      auditors alleen lezen binnen hun scope.
--
-- LET OP vóór uitvoeren:
--   - Draai eerst sectie 0 (diagnose) los en bewaar de uitkomst als registratie
--     (CSV-VAL-VC01-001 aanvulling).
--   - De lokale MCP-server en Python/JS-scripts in /scripts en /scratch die met de
--     anon key werken, hebben na deze migratie GEEN toegang meer. Zet voor de
--     MCP-server SUPABASE_SERVICE_ROLE_KEY in .env.local (nooit committen).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. DIAGNOSE (optioneel, alleen lezen) — huidige policies en bucket-status
-- ---------------------------------------------------------------------
-- select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
--   from pg_policies where schemaname in ('public','storage') order by 1,2,3;
-- select id, public from storage.buckets;
-- select tablename, rowsecurity from pg_tables where schemaname = 'public' order by 1;


begin;

-- ---------------------------------------------------------------------
-- 1. ROLLEN IN PROFILES
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'role'
  ) then
    -- Bestaande rijen krijgen 'member' (interne medewerker)
    alter table public.profiles add column role text not null default 'member';
  end if;
end $$;

alter table public.profiles alter column role set default 'inactive';

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('admin', 'member', 'auditor', 'inactive'));

alter table public.profiles add column if not exists organisation text;
alter table public.profiles add column if not exists email text;

-- Profiel voor iedere bestaande auth-gebruiker zonder profiel (bestaande = intern)
insert into public.profiles (id, full_name, must_change_password, role)
select u.id, u.raw_user_meta_data->>'full_name', false, 'member'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

update public.profiles p set email = u.email
from auth.users u where u.id = p.id and (p.email is null or p.email <> u.email);

update public.profiles p set role = 'admin'
from auth.users u
where u.id = p.id and lower(u.email) = 'leon@vitalitycompanion.com';

-- Helperfuncties (SECURITY DEFINER zodat RLS op profiles geen recursie veroorzaakt)
create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_internal()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin', 'member') from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_auditor()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'auditor' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

-- Nieuwe gebruikers: profiel met e-mail, standaard 'inactive'.
-- Rol en organisatie mogen alleen via raw_app_meta_data (zet alleen de beheerder/SQL),
-- nooit via raw_user_meta_data (die kan een gebruiker zelf meesturen).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(new.raw_app_meta_data->>'portal_role', 'inactive');
begin
  if v_role not in ('admin', 'member', 'auditor', 'inactive') then
    v_role := 'inactive';
  end if;
  insert into public.profiles (id, full_name, must_change_password, role, organisation, email)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    true,
    v_role,
    new.raw_app_meta_data->>'organisation',
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Bescherming: rol en organisatie alleen te wijzigen door admin of via SQL editor/service role
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;  -- SQL editor, service role of admin
  end if;
  if tg_op = 'INSERT' then
    new.role := 'inactive';
    new.organisation := null;
  else
    new.role := old.role;
    new.organisation := old.organisation;
    new.email := old.email;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
  before insert or update on public.profiles
  for each row execute function public.protect_profile_role();


-- ---------------------------------------------------------------------
-- 2. AUDITOR-SCOPE
-- ---------------------------------------------------------------------
create table if not exists public.auditor_scope_roots (
  folder_id uuid primary key references public.folders(id) on delete cascade,
  note text,
  created_at timestamptz default now()
);
alter table public.auditor_scope_roots enable row level security;
drop policy if exists "scope roots leesbaar" on public.auditor_scope_roots;
create policy "scope roots leesbaar" on public.auditor_scope_roots
  for select to authenticated using (true);

-- Standaard-scope: map '1. MDR-Certificering' (hoofdmap) inclusief alle submappen
insert into public.auditor_scope_roots (folder_id, note)
select id, 'MDR 2017/745 / ISO 13485 dossier — GAP-analyse Holland Innovative'
from public.folders
where name = '1. MDR-Certificering' and parent_id is null
on conflict (folder_id) do nothing;

-- Gedeelde assets die iedereen met login mag lezen (bijv. logo in PDF-export)
create table if not exists public.portal_shared_assets (
  object_name text primary key,
  note text
);
alter table public.portal_shared_assets enable row level security;
drop policy if exists "shared assets leesbaar" on public.portal_shared_assets;
create policy "shared assets leesbaar" on public.portal_shared_assets
  for select to authenticated using (true);
insert into public.portal_shared_assets (object_name, note)
values ('1778929568261-0yvsb4.png', 'Logo in documentkop en PDF-export')
on conflict (object_name) do nothing;

create or replace function public.folder_in_auditor_scope(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  with recursive up as (
    select f.id, f.parent_id, 0 as depth from public.folders f where f.id = fid
    union all
    select f.id, f.parent_id, up.depth + 1
    from public.folders f join up on f.id = up.parent_id
    where up.depth < 50
  )
  select exists (select 1 from up join public.auditor_scope_roots r on r.folder_id = up.id)
$$;

create or replace function public.document_in_auditor_scope(doc uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select public.folder_in_auditor_scope(d.folder_id) from public.documents d where d.id = doc), false)
$$;

-- Storage-object hoort bij een document binnen scope (bestand zelf of _control-JSON)
create or replace function public.auditor_can_read_object(objname text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.portal_shared_assets a where a.object_name = objname)
      or exists (
        select 1
        from public.documents d
        where public.folder_in_auditor_scope(d.folder_id)
          and (
            objname = '_control/' || d.id::text || '.json'
            or replace(split_part(split_part(d.file_url, '/object/public/documents/', 2), '?', 1), '%20', ' ') = objname
          )
      )
$$;


-- ---------------------------------------------------------------------
-- 3. FOLDERS & DOCUMENTS — interne gebruikers volledig, auditors alleen lezen binnen scope
-- ---------------------------------------------------------------------
alter table public.folders enable row level security;
alter table public.documents enable row level security;

-- Permissive basis (naast eventuele bestaande policies)
drop policy if exists "portal_internal_all" on public.folders;
create policy "portal_internal_all" on public.folders
  for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists "portal_auditor_read" on public.folders;
create policy "portal_auditor_read" on public.folders
  for select to authenticated using (public.is_auditor() and public.folder_in_auditor_scope(id));

drop policy if exists "portal_internal_all" on public.documents;
create policy "portal_internal_all" on public.documents
  for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists "portal_auditor_read" on public.documents;
create policy "portal_auditor_read" on public.documents
  for select to authenticated using (public.is_auditor() and public.folder_in_auditor_scope(folder_id));

-- Restrictive: geldt bovenop ALLE andere policies (ook oude "USING (true)")
drop policy if exists "portal_guard_select" on public.folders;
create policy "portal_guard_select" on public.folders as restrictive
  for select using (public.is_internal() or (public.is_auditor() and public.folder_in_auditor_scope(id)));
drop policy if exists "portal_guard_insert" on public.folders;
create policy "portal_guard_insert" on public.folders as restrictive
  for insert with check (public.is_internal());
drop policy if exists "portal_guard_update" on public.folders;
create policy "portal_guard_update" on public.folders as restrictive
  for update using (public.is_internal()) with check (public.is_internal());
drop policy if exists "portal_guard_delete" on public.folders;
create policy "portal_guard_delete" on public.folders as restrictive
  for delete using (public.is_internal());

drop policy if exists "portal_guard_select" on public.documents;
create policy "portal_guard_select" on public.documents as restrictive
  for select using (public.is_internal() or (public.is_auditor() and public.folder_in_auditor_scope(folder_id)));
drop policy if exists "portal_guard_insert" on public.documents;
create policy "portal_guard_insert" on public.documents as restrictive
  for insert with check (public.is_internal());
drop policy if exists "portal_guard_update" on public.documents;
create policy "portal_guard_update" on public.documents as restrictive
  for update using (public.is_internal()) with check (public.is_internal());
drop policy if exists "portal_guard_delete" on public.documents;
create policy "portal_guard_delete" on public.documents as restrictive
  for delete using (public.is_internal());


-- ---------------------------------------------------------------------
-- 4. OPMERKINGEN (document_comments)
-- ---------------------------------------------------------------------
create table if not exists public.document_comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references public.documents(id) on delete set null,
  document_name text,             -- momentopname: naam bij plaatsen
  document_version text,          -- momentopname: versie bij plaatsen
  parent_id uuid references public.document_comments(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id),
  author_name text,
  author_organisation text,
  author_role text,
  category text not null default 'opmerking'
    check (category in ('opmerking', 'gap', 'vraag', 'reactie')),
  section_ref text,               -- bijv. "§3.1" of "ISO 13485 §4.2.2"
  body text not null check (length(trim(body)) > 0 and length(body) <= 5000),
  status text not null default 'open'
    check (status in ('open', 'in_behandeling', 'afgehandeld')),
  status_note text,
  status_changed_by text,
  status_changed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists document_comments_document_idx on public.document_comments(document_id);
create index if not exists document_comments_parent_idx on public.document_comments(parent_id);

alter table public.document_comments enable row level security;

-- Auteur, rol en tijdstip worden door de database ingevuld (niet door de client)
create or replace function public.document_comments_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p record;
begin
  if tg_op = 'INSERT' then
    select full_name, organisation, role, email into p from public.profiles where id = auth.uid();
    new.author_id := coalesce(auth.uid(), new.author_id);
    new.author_name := coalesce(nullif(p.full_name, ''), p.email, 'Onbekend');
    new.author_organisation := coalesce(p.organisation, 'Vitality Companion B.V.');
    new.author_role := p.role;
    new.created_at := now();
    new.status := 'open';
    new.status_note := null;
    new.status_changed_by := null;
    new.status_changed_at := null;
    if new.parent_id is not null then
      new.category := 'reactie';
    end if;
    return new;
  end if;

  -- UPDATE: alleen status-velden mogen veranderen (inhoud blijft onveranderd voor de audit trail)
  if new.body is distinct from old.body
     or new.document_id is distinct from old.document_id
     or new.author_id is distinct from old.author_id
     or new.parent_id is distinct from old.parent_id
     or new.category is distinct from old.category
     or new.section_ref is distinct from old.section_ref
     or new.created_at is distinct from old.created_at then
    raise exception 'Opmerkingen kunnen niet inhoudelijk worden gewijzigd; plaats een reactie.';
  end if;
  if new.status is distinct from old.status or new.status_note is distinct from old.status_note then
    select full_name, email into p from public.profiles where id = auth.uid();
    new.status_changed_by := coalesce(nullif(p.full_name, ''), p.email, 'Systeem');
    new.status_changed_at := now();
  end if;
  new.author_name := old.author_name;
  new.author_organisation := old.author_organisation;
  new.author_role := old.author_role;
  new.document_name := old.document_name;
  new.document_version := old.document_version;
  return new;
end;
$$;

drop trigger if exists document_comments_before_write on public.document_comments;
create trigger document_comments_before_write
  before insert or update on public.document_comments
  for each row execute function public.document_comments_before_write();

drop policy if exists "comments_select" on public.document_comments;
create policy "comments_select" on public.document_comments
  for select to authenticated using (
    public.is_internal()
    or (public.is_auditor() and (document_id is null or public.document_in_auditor_scope(document_id)))
  );

drop policy if exists "comments_insert" on public.document_comments;
create policy "comments_insert" on public.document_comments
  for insert to authenticated with check (
    author_id = auth.uid()
    and (
      public.is_internal()
      or (public.is_auditor() and (document_id is null or public.document_in_auditor_scope(document_id)))
    )
  );

-- Alleen interne gebruikers wijzigen de status (open / in behandeling / afgehandeld)
drop policy if exists "comments_update_status" on public.document_comments;
create policy "comments_update_status" on public.document_comments
  for update to authenticated using (public.is_internal()) with check (public.is_internal());

-- Geen delete-policy: opmerkingen zijn kwaliteitsregistraties (ISO 13485 §4.2.5)


-- ---------------------------------------------------------------------
-- 5. OVERIGE TABELLEN — alleen interne gebruikers
-- ---------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in
    select c.relname as tablename, c.relrowsecurity as rls
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('profiles', 'folders', 'documents', 'document_comments',
                            'auditor_scope_roots', 'portal_shared_assets')
  loop
    if not t.rls then
      -- Tabel had geen RLS: zet aan en geef interne gebruikers volledige toegang
      execute format('alter table public.%I enable row level security', t.tablename);
      execute format('drop policy if exists "portal_internal_all" on public.%I', t.tablename);
      execute format('create policy "portal_internal_all" on public.%I for all to authenticated using (public.is_internal()) with check (public.is_internal())', t.tablename);
    end if;
    execute format('drop policy if exists "portal_internal_only" on public.%I', t.tablename);
    execute format('create policy "portal_internal_only" on public.%I as restrictive for all using (public.is_internal()) with check (public.is_internal())', t.tablename);
    raise notice 'Afgeschermd tot interne gebruikers: %', t.tablename;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 6. STORAGE — bucket 'documents' privé, toegang via login + rol
-- ---------------------------------------------------------------------
update storage.buckets set public = false where id = 'documents';

drop policy if exists "portal_documents_internal_all" on storage.objects;
create policy "portal_documents_internal_all" on storage.objects
  for all to authenticated
  using (bucket_id = 'documents' and public.is_internal())
  with check (bucket_id = 'documents' and public.is_internal());

drop policy if exists "portal_documents_auditor_read" on storage.objects;
create policy "portal_documents_auditor_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and public.is_auditor() and public.auditor_can_read_object(name));

-- Restrictive: blokkeert anon en andere rollen op deze bucket, ongeacht oudere policies
drop policy if exists "portal_documents_guard_select" on storage.objects;
create policy "portal_documents_guard_select" on storage.objects as restrictive
  for select using (
    bucket_id <> 'documents'
    or public.is_internal()
    or (public.is_auditor() and public.auditor_can_read_object(name))
  );
drop policy if exists "portal_documents_guard_insert" on storage.objects;
create policy "portal_documents_guard_insert" on storage.objects as restrictive
  for insert with check (bucket_id <> 'documents' or public.is_internal());
drop policy if exists "portal_documents_guard_update" on storage.objects;
create policy "portal_documents_guard_update" on storage.objects as restrictive
  for update using (bucket_id <> 'documents' or public.is_internal())
  with check (bucket_id <> 'documents' or public.is_internal());
drop policy if exists "portal_documents_guard_delete" on storage.objects;
create policy "portal_documents_guard_delete" on storage.objects as restrictive
  for delete using (bucket_id <> 'documents' or public.is_internal());

commit;


-- ---------------------------------------------------------------------
-- 7. CONTROLE NA UITVOEREN (alleen lezen)
-- ---------------------------------------------------------------------
-- select p.email, p.full_name, p.role, p.organisation, p.must_change_password from public.profiles p order by p.role, p.email;
-- select * from public.auditor_scope_roots;
-- select id, public from storage.buckets where id = 'documents';   -- public moet false zijn
