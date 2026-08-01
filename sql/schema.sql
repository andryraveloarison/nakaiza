-- ─────────────────────────────────────────────────────────────────────────
-- Schéma Nakaiza — budget par « poches » (enveloppes), cycle MENSUEL.
-- Comptes gérés par une table `users` maison (nom + mot de passe bcrypt).
--
-- Principe métier :
--   1. Le REVENU arrive au niveau global, chaque mois.
--   2. On le RÉPARTIT entre les poches → budget (« restriction ») du mois.
--   3. Les DÉPENSES puisent dans le budget de chaque poche.
--   4. Lecture revenu / dépenses / reste PAR MOIS.
--
-- Sécurité :
--   • users.password_hash = bcrypt (pgcrypto). La table users n'est PAS
--     accessible directement (RLS sans policy) ; on passe par les fonctions
--     nakaiza_signup / nakaiza_login (SECURITY DEFINER).
--   • Isolation des données : chaque ligne porte un user_id ; l'app filtre
--     dessus (pas de auth.uid() sans Supabase Auth).
--
-- À exécuter dans Supabase → SQL Editor (idempotent, re-exécutable).
-- ─────────────────────────────────────────────────────────────────────────

create extension if not exists pgcrypto with schema extensions;

-- ── Nettoyage d'anciens modèles éventuels ─────────────────────────────────
drop view  if exists public.poches_soldes;
drop table if exists public.transactions;

-- ── Table des comptes ─────────────────────────────────────────────────────
create table if not exists public.users (
  id            uuid        primary key default gen_random_uuid(),
  nom           text        not null,
  password_hash text        not null,
  created_at    timestamptz not null default now()
);
create unique index if not exists users_nom_lower_idx on public.users (lower(nom));

-- ── Tables métier ─────────────────────────────────────────────────────────
create table if not exists public.poches (
  id         uuid        primary key default gen_random_uuid(),
  nom        text        not null,
  emoji      text        not null default '💰',
  couleur    text        not null default '#5f7a68',
  objectif   numeric(14,2),
  created_at timestamptz not null default now()
);

create table if not exists public.revenus (
  id         uuid          primary key default gen_random_uuid(),
  mois       text          not null,
  montant    numeric(14,2) not null check (montant > 0),
  libelle    text          not null default '',
  date_op    date          not null default current_date,
  created_at timestamptz    not null default now()
);

create table if not exists public.allocations (
  id         uuid          primary key default gen_random_uuid(),
  revenu_id  uuid          references public.revenus(id) on delete cascade,
  poche_id   uuid          not null references public.poches(id) on delete cascade,
  mois       text          not null,
  montant    numeric(14,2) not null check (montant >= 0),
  created_at timestamptz    not null default now()
);

create table if not exists public.depenses (
  id         uuid          primary key default gen_random_uuid(),
  poche_id   uuid          not null references public.poches(id) on delete cascade,
  mois       text          not null,
  montant    numeric(14,2) not null check (montant > 0),
  libelle    text          not null default '',
  date_op    date          not null default current_date,
  created_at timestamptz    not null default now()
);

-- ── Colonne user_id (propriétaire) → public.users ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['poches', 'revenus', 'allocations', 'depenses'] loop
    execute format('alter table public.%I add column if not exists user_id uuid', t);
    execute format('alter table public.%I alter column user_id drop default', t);
    -- Repointe la clé étrangère vers public.users (au cas où une ancienne
    -- version pointait vers auth.users).
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_user_id_fkey');
    execute format(
      'alter table public.%I add constraint %I foreign key (user_id) references public.users(id) on delete cascade',
      t, t || '_user_id_fkey');
    execute format('create index if not exists %I on public.%I (user_id)', t || '_user_idx', t);
  end loop;
end $$;

create index if not exists revenus_mois_idx      on public.revenus (mois);
create index if not exists allocations_mois_idx   on public.allocations (mois);
create index if not exists allocations_poche_idx  on public.allocations (poche_id);
create index if not exists depenses_mois_idx      on public.depenses (mois);
create index if not exists depenses_poche_idx     on public.depenses (poche_id);

-- ── RLS ───────────────────────────────────────────────────────────────────
-- users : RLS active SANS policy → aucun accès direct (mots de passe protégés).
alter table public.users enable row level security;

-- Tables métier : accès via la clé publishable (anon). L'isolation par compte
-- est faite côté application (filtre user_id).
alter table public.poches      enable row level security;
alter table public.revenus     enable row level security;
alter table public.allocations enable row level security;
alter table public.depenses    enable row level security;

do $$
declare t text; op text;
begin
  foreach t in array array['poches', 'revenus', 'allocations', 'depenses'] loop
    foreach op in array array['select', 'insert', 'update', 'delete'] loop
      -- Supprime les policies des versions précédentes (own / anon) puis recrée.
      execute format('drop policy if exists %I on public.%I', t || '_' || op || '_own', t);
      execute format('drop policy if exists %I on public.%I', t || '_' || op || '_anon', t);
    end loop;
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)',            t || '_select_anon', t);
    execute format('create policy %I on public.%I for insert to anon, authenticated with check (true)',        t || '_insert_anon', t);
    execute format('create policy %I on public.%I for update to anon, authenticated using (true) with check (true)', t || '_update_anon', t);
    execute format('create policy %I on public.%I for delete to anon, authenticated using (true)',             t || '_delete_anon', t);
  end loop;
end $$;

-- ── Fonctions d'authentification (bcrypt) ─────────────────────────────────
-- Inscription : crée le compte, renvoie son id. Erreurs : NOM_COURT / MDP_COURT / NOM_PRIS.
create or replace function public.nakaiza_signup(p_nom text, p_password text)
returns uuid
language plpgsql security definer set search_path = public, extensions
as $$
declare v_id uuid;
begin
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'NOM_COURT'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'MDP_COURT'; end if;
  insert into public.users (nom, password_hash)
  values (trim(p_nom), crypt(p_password, gen_salt('bf')))
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'NOM_PRIS';
end $$;

-- Connexion : renvoie l'id si nom + mot de passe corrects. Erreur : IDENTIFIANTS.
create or replace function public.nakaiza_login(p_nom text, p_password text)
returns uuid
language plpgsql security definer set search_path = public, extensions
as $$
declare v_id uuid;
begin
  select id into v_id from public.users
  where lower(nom) = lower(trim(coalesce(p_nom, '')))
    and password_hash = crypt(coalesce(p_password, ''), password_hash);
  if v_id is null then raise exception 'IDENTIFIANTS'; end if;
  return v_id;
end $$;

grant execute on function public.nakaiza_signup(text, text) to anon, authenticated;
grant execute on function public.nakaiza_login(text, text)  to anon, authenticated;
