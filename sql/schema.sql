-- ─────────────────────────────────────────────────────────────────────────
-- Schéma Nakaiza — budget par « poches » (enveloppes), cycle MENSUEL.
--
-- Principe :
--   1. Le REVENU arrive au niveau global, chaque mois (ex : salaire).
--   2. À l'entrée, on RÉPARTIT ce revenu entre les poches → chaque part est
--      le BUDGET (la « restriction ») de la poche pour ce mois : allocations.
--   3. Les DÉPENSES puisent dans le budget de chaque poche.
--   4. On lit revenu / dépenses / reste PAR MOIS.
--
-- Le mois est stocké en texte 'YYYY-MM' (ex : '2026-08').
--   Budget d'une poche (mois)  = somme(allocations)
--   Dépensé d'une poche (mois) = somme(depenses)
--   Reste d'une poche (mois)   = budget − dépensé
--   Solde global (mois)        = somme(revenus) − somme(depenses)
--   Non alloué (mois)          = somme(revenus) − somme(allocations)
--
-- À exécuter dans Supabase → SQL Editor (idempotent, re-exécutable).
-- ─────────────────────────────────────────────────────────────────────────

-- ── Nettoyage de l'ancien modèle (entrées/dépenses directes) ──────────────
drop view  if exists public.poches_soldes;
drop table if exists public.transactions;

-- ── Poches (inchangé) ─────────────────────────────────────────────────────
create table if not exists public.poches (
  id         uuid        primary key default gen_random_uuid(),
  nom        text        not null,
  emoji      text        not null default '💰',
  couleur    text        not null default '#6366f1',
  objectif   numeric(14,2),                    -- objectif d'épargne optionnel
  created_at timestamptz not null default now()
);

-- ── Revenus : argent entré au global, par mois ────────────────────────────
create table if not exists public.revenus (
  id         uuid          primary key default gen_random_uuid(),
  mois       text          not null,                     -- 'YYYY-MM'
  montant    numeric(14,2) not null check (montant > 0),
  libelle    text          not null default '',
  date_op    date          not null default current_date,
  created_at timestamptz    not null default now()
);

-- ── Allocations : répartition d'un revenu vers les poches (budget/mois) ────
-- revenu_id NULL = allocation manuelle (ex : répartir un reliquat plus tard).
create table if not exists public.allocations (
  id         uuid          primary key default gen_random_uuid(),
  revenu_id  uuid          references public.revenus(id) on delete cascade,
  poche_id   uuid          not null references public.poches(id) on delete cascade,
  mois       text          not null,
  montant    numeric(14,2) not null check (montant >= 0),
  created_at timestamptz    not null default now()
);

-- ── Dépenses : puisent dans le budget d'une poche, par mois ───────────────
create table if not exists public.depenses (
  id         uuid          primary key default gen_random_uuid(),
  poche_id   uuid          not null references public.poches(id) on delete cascade,
  mois       text          not null,
  montant    numeric(14,2) not null check (montant > 0),
  libelle    text          not null default '',
  date_op    date          not null default current_date,
  created_at timestamptz    not null default now()
);

create index if not exists revenus_mois_idx      on public.revenus (mois);
create index if not exists allocations_mois_idx   on public.allocations (mois);
create index if not exists allocations_poche_idx  on public.allocations (poche_id);
create index if not exists depenses_mois_idx      on public.depenses (mois);
create index if not exists depenses_poche_idx     on public.depenses (poche_id);

-- ── RLS ───────────────────────────────────────────────────────────────────
-- App mono-tenant : lecture + écriture ouvertes au rôle anon (clé publishable).
alter table public.poches      enable row level security;
alter table public.revenus     enable row level security;
alter table public.allocations enable row level security;
alter table public.depenses    enable row level security;

do $$
declare
  t   text;
  op  text;
  pol text;
begin
  foreach t in array array['poches', 'revenus', 'allocations', 'depenses'] loop
    foreach op in array array['select', 'insert', 'update', 'delete'] loop
      pol := t || '_' || op || '_anon';
      if not exists (
        select 1 from pg_policies
        where schemaname = 'public' and tablename = t and policyname = pol
      ) then
        if op = 'select' then
          execute format('create policy %I on public.%I for select to anon, authenticated using (true)', pol, t);
        elsif op = 'insert' then
          execute format('create policy %I on public.%I for insert to anon, authenticated with check (true)', pol, t);
        elsif op = 'update' then
          execute format('create policy %I on public.%I for update to anon, authenticated using (true) with check (true)', pol, t);
        else
          execute format('create policy %I on public.%I for delete to anon, authenticated using (true)', pol, t);
        end if;
      end if;
    end loop;
  end loop;
end $$;

-- ── Poches de démarrage (uniquement si la table est vide) ─────────────────
insert into public.poches (nom, emoji, couleur)
select * from (values
  ('Projet moto',       '🏍️', '#c78d73'),
  ('Connexion internet','🌐', '#6e88a5'),
  ('Sorties',           '🍹', '#a06f3c'),
  ('Vêtements',         '👕', '#a791c7'),
  ('Épargne',           '🐖', '#5f7a68')
) as v(nom, emoji, couleur)
where not exists (select 1 from public.poches);
