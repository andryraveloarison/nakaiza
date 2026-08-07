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

-- ── Espace partagé (gestion d'argent commune à plusieurs comptes) ──────────
-- Un « espace » possède les données. Chaque compte appartient à un espace
-- (users.espace_id). Relier deux comptes = rejoindre le même espace via son
-- code d'invitation. L'auteur d'une ligne reste porté par son user_id.
create table if not exists public.espaces (
  id         uuid        primary key default gen_random_uuid(),
  nom        text        not null default 'Mon espace',
  code       text        not null unique,
  created_at timestamptz not null default now()
);

alter table public.users add column if not exists espace_id uuid references public.espaces(id);
create index if not exists users_espace_idx on public.users (espace_id);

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

-- ── Colonne espace_id (propriétaire partagé) → public.espaces ─────────────
do $$
declare t text;
begin
  foreach t in array array['poches', 'revenus', 'allocations', 'depenses'] loop
    execute format('alter table public.%I add column if not exists espace_id uuid references public.espaces(id) on delete cascade', t);
    execute format('create index if not exists %I on public.%I (espace_id)', t || '_espace_idx', t);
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

-- Tables métier : accès via la clé publishable (anon). L'isolation par espace
-- est faite côté application (filtre espace_id).
alter table public.espaces     enable row level security;
alter table public.poches      enable row level security;
alter table public.revenus     enable row level security;
alter table public.allocations enable row level security;
alter table public.depenses    enable row level security;

do $$
declare t text; op text;
begin
  foreach t in array array['espaces', 'poches', 'revenus', 'allocations', 'depenses'] loop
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
-- Les RPC renvoient désormais un JSON { id, nom, espace_id, code } : le client
-- a besoin de l'espace (propriétaire partagé) et de son code d'invitation.
drop function if exists public.nakaiza_signup(text, text);
drop function if exists public.nakaiza_login(text, text);

-- Génère un code d'invitation court (6 caractères).
create or replace function public.nakaiza_gen_code()
returns text
language sql security definer set search_path = public, extensions
as $$ select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)) $$;

-- Inscription : crée le compte + son espace dédié. Erreurs : NOM_COURT / MDP_COURT / NOM_PRIS.
create or replace function public.nakaiza_signup(p_nom text, p_password text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare v_id uuid; v_esp uuid; v_code text;
begin
  if length(trim(coalesce(p_nom, ''))) < 2 then raise exception 'NOM_COURT'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'MDP_COURT'; end if;
  -- Le compte d'abord (échoue proprement sur nom pris, sans espace orphelin).
  insert into public.users (nom, password_hash)
  values (trim(p_nom), crypt(p_password, gen_salt('bf')))
  returning id into v_id;
  -- Puis un espace dédié (retente si collision de code).
  loop
    v_code := public.nakaiza_gen_code();
    begin
      insert into public.espaces (nom, code) values (trim(p_nom), v_code) returning id into v_esp;
      exit;
    exception when unique_violation then null;
    end;
  end loop;
  update public.users set espace_id = v_esp where id = v_id;
  return jsonb_build_object('id', v_id, 'nom', trim(p_nom), 'espace_id', v_esp, 'code', v_code);
exception when unique_violation then
  raise exception 'NOM_PRIS';
end $$;

-- Connexion : renvoie le compte + son espace. Erreur : IDENTIFIANTS.
-- Crée un espace de secours pour les anciens comptes qui n'en ont pas encore.
create or replace function public.nakaiza_login(p_nom text, p_password text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare v_id uuid; v_esp uuid; v_code text; v_nom text;
begin
  select id, espace_id, nom into v_id, v_esp, v_nom from public.users
  where lower(nom) = lower(trim(coalesce(p_nom, '')))
    and password_hash = crypt(coalesce(p_password, ''), password_hash);
  if v_id is null then raise exception 'IDENTIFIANTS'; end if;
  if v_esp is null then
    v_code := public.nakaiza_gen_code();
    insert into public.espaces (nom, code) values (v_nom, v_code) returning id into v_esp;
    update public.users       set espace_id = v_esp where id = v_id;
    update public.poches      set espace_id = v_esp where user_id = v_id and espace_id is null;
    update public.revenus     set espace_id = v_esp where user_id = v_id and espace_id is null;
    update public.allocations set espace_id = v_esp where user_id = v_id and espace_id is null;
    update public.depenses    set espace_id = v_esp where user_id = v_id and espace_id is null;
  else
    select code into v_code from public.espaces where id = v_esp;
  end if;
  return jsonb_build_object('id', v_id, 'nom', v_nom, 'espace_id', v_esp, 'code', v_code);
end $$;

-- Rejoindre un espace via son code : réaffecte les données de l'utilisateur
-- vers l'espace cible et l'y déplace. Erreur : CODE_INVALIDE.
create or replace function public.nakaiza_rejoindre(p_user_id uuid, p_code text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare v_cible uuid; v_ancien uuid; v_nom text; v_code text;
begin
  select id, code into v_cible, v_code from public.espaces
  where upper(code) = upper(trim(coalesce(p_code, '')));
  if v_cible is null then raise exception 'CODE_INVALIDE'; end if;
  select espace_id, nom into v_ancien, v_nom from public.users where id = p_user_id;
  if v_ancien is distinct from v_cible then
    update public.poches      set espace_id = v_cible where user_id = p_user_id;
    update public.revenus     set espace_id = v_cible where user_id = p_user_id;
    update public.allocations set espace_id = v_cible where user_id = p_user_id;
    update public.depenses    set espace_id = v_cible where user_id = p_user_id;
    update public.users       set espace_id = v_cible where id = p_user_id;
    -- Supprime l'ancien espace s'il n'a plus aucun membre.
    delete from public.espaces e
    where e.id = v_ancien
      and not exists (select 1 from public.users u where u.espace_id = e.id);
  end if;
  return jsonb_build_object('id', p_user_id, 'nom', v_nom, 'espace_id', v_cible, 'code', v_code);
end $$;

-- Récupère (sans mot de passe) le compte + son espace à partir de son id.
-- Sert à « réparer » une session locale qui n'a pas encore d'espace_id, et
-- crée un espace de secours au besoin (anciens comptes). Erreur : INTROUVABLE.
create or replace function public.nakaiza_moi(p_user_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare v_esp uuid; v_code text; v_nom text;
begin
  select espace_id, nom into v_esp, v_nom from public.users where id = p_user_id;
  if v_nom is null then raise exception 'INTROUVABLE'; end if;
  if v_esp is null then
    v_code := public.nakaiza_gen_code();
    insert into public.espaces (nom, code) values (v_nom, v_code) returning id into v_esp;
    update public.users       set espace_id = v_esp where id = p_user_id;
    update public.poches      set espace_id = v_esp where user_id = p_user_id and espace_id is null;
    update public.revenus     set espace_id = v_esp where user_id = p_user_id and espace_id is null;
    update public.allocations set espace_id = v_esp where user_id = p_user_id and espace_id is null;
    update public.depenses    set espace_id = v_esp where user_id = p_user_id and espace_id is null;
  else
    select code into v_code from public.espaces where id = v_esp;
  end if;
  return jsonb_build_object('id', p_user_id, 'nom', v_nom, 'espace_id', v_esp, 'code', v_code);
end $$;

-- Membres d'un espace (pour afficher l'auteur de chaque action).
create or replace function public.nakaiza_membres(p_espace_id uuid)
returns table(id uuid, nom text)
language sql security definer set search_path = public, extensions
as $$ select id, nom from public.users where espace_id = p_espace_id order by created_at $$;

-- ── Migration : donne un espace aux comptes existants + backfill des lignes ──
do $$
declare u record; v_esp uuid; v_code text;
begin
  for u in select id, nom from public.users where espace_id is null loop
    v_code := public.nakaiza_gen_code();
    insert into public.espaces (nom, code) values (u.nom, v_code) returning id into v_esp;
    update public.users       set espace_id = v_esp where id = u.id;
    update public.poches      set espace_id = v_esp where user_id = u.id and espace_id is null;
    update public.revenus     set espace_id = v_esp where user_id = u.id and espace_id is null;
    update public.allocations set espace_id = v_esp where user_id = u.id and espace_id is null;
    update public.depenses    set espace_id = v_esp where user_id = u.id and espace_id is null;
  end loop;
end $$;

grant execute on function public.nakaiza_gen_code()                    to anon, authenticated;
grant execute on function public.nakaiza_signup(text, text)            to anon, authenticated;
grant execute on function public.nakaiza_login(text, text)             to anon, authenticated;
grant execute on function public.nakaiza_rejoindre(uuid, text)         to anon, authenticated;
grant execute on function public.nakaiza_moi(uuid)                     to anon, authenticated;
grant execute on function public.nakaiza_membres(uuid)                 to anon, authenticated;
