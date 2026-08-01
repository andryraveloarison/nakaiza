# 💸 Nakaiza

Application web de **budget par poches** (enveloppes), en **cycle mensuel**.

**Principe :**
1. Le **revenu** arrive au niveau **global**, chaque mois (ex : salaire).
2. À l'entrée, on **répartit** ce revenu entre les poches → chaque part est le
   **budget** (la « restriction ») de la poche pour le mois.
3. Les **dépenses** puisent dans le budget de chaque poche.
4. On lit **revenu / dépenses / reste par mois**.

Poches : _Projet moto, Connexion internet, Sorties, Vêtements, Épargne…_

Stack : **React + TypeScript + Vite**, base de données **Supabase** (Postgres),
le tout exécuté dans **Docker**. Même architecture que `subLive`.

## Structure

```
nakaiza/
├── src/
│   ├── lib/supabase.ts     # client Supabase + couche d'accès aux données
│   ├── lib/format.ts       # formatage devise / dates
│   ├── types.ts            # types partagés (Poche, Transaction…)
│   ├── pages/              # DashboardPage, PocheDetailPage
│   └── components/         # Layout, PocheCard, modales…
├── sql/schema.sql          # schéma + RLS (à exécuter dans Supabase)
├── Dockerfile              # multi-étages : dev (Vite) / prod (Nginx)
├── docker-compose.yml      # dev avec hot-reload
└── nginx.conf              # service du build statique (prod)
```

## 1. Configurer Supabase

1. Créer un projet sur [supabase.com](https://supabase.com).
2. Dans **SQL Editor**, coller et exécuter `sql/schema.sql`
   (extension `pgcrypto`, table `users` + fonctions bcrypt `nakaiza_signup` /
   `nakaiza_login`, tables `poches` / `revenus` / `allocations` / `depenses`
   avec `user_id`, policies RLS). Idempotent. **Aucun réglage d'auth Supabase
   n'est nécessaire** — les comptes sont gérés par la table `users` (nom + mot
   de passe, haché en bcrypt côté Postgres).
3. Copier `.env.example` en `.env` et renseigner l'URL + la clé publishable
   (**Project Settings → API**) :

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx
VITE_DEVISE=Ar
```

## 2. Lancer en développement (Docker)

```bash
docker compose up --build
```

→ http://localhost:5173 (hot-reload activé, code monté en volume).

> **Ajout d'une dépendance ?** Le conteneur de dev garde un volume `node_modules`
> figé. Après un `npm install <pkg>`, recrée-le sinon Vite affichera
> `Failed to resolve import "<pkg>"` :
> ```bash
> docker compose up --build --renew-anon-volumes
> # ou : docker compose down -v && docker compose up --build
> ```

### Sans Docker

```bash
npm install
npm run dev
```

## 3. Build de production (Docker + Nginx)

```bash
docker build --target prod \
  --build-arg VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY \
  -t nakaiza .

docker run -p 8080:80 nakaiza
```

→ http://localhost:8080

## 📱 Installer sur le téléphone (PWA)

L'app est une **PWA** (`vite-plugin-pwa`) : manifest + service worker générés au
build, icônes dans `public/pwa-*.png`.

> ⚠️ **L'installation nécessite un contexte sécurisé** : `https://…` **ou**
> `http://localhost`. Depuis un téléphone qui vise l'IP LAN du PC en `http://`,
> l'installation n'est pas proposée (sauf « Ajouter à l'écran d'accueil » sur iOS).

**Pour installer réellement sur le mobile — servir en HTTPS**, au choix :
- déployer le build de prod derrière un hébergeur HTTPS (Vercel, Netlify, un
  reverse-proxy TLS…) ;
- exposer le conteneur via un tunnel : `cloudflared tunnel --url http://localhost:8080`
  ou `ngrok http 8080`, puis ouvrir l'URL HTTPS sur le téléphone.

**Installer :**
- **Android / Chrome** : menu ⋮ → *Installer l'application* (ou la bannière).
- **iOS / Safari** : *Partager* → *Sur l'écran d'accueil*.

L'app s'ouvre alors en plein écran (`display: standalone`), icône Nakaiza à l'appui.

## Modèle de données

Le mois est stocké en texte `'YYYY-MM'`. Les agrégats (budget, dépensé, reste)
sont calculés **côté client** (volumes modestes), comme dans `subLive`.

- **poches** — une enveloppe : `nom`, `emoji`, `couleur`, `objectif` (optionnel).
- **revenus** — argent entré au global : `mois`, `montant`, `libelle`, `date_op`.
- **allocations** — part d'un revenu attribuée à une poche = son **budget** du
  mois : `revenu_id`, `poche_id`, `mois`, `montant`.
- **depenses** — dépense puisée dans une poche : `poche_id`, `mois`, `montant`,
  `libelle`, `date_op`.

```
Budget poche (mois)  = Σ allocations       Reste poche  = budget − dépensé
Solde global (mois)  = Σ revenus − Σ depenses
Non alloué (mois)    = Σ revenus − Σ allocations

# Cumulés (tous les mois confondus)
Total global         = Σ revenus − Σ depenses            (tout l'argent restant)
Solde cumulé poche   = Σ allocations − Σ depenses (poche) (contenu réel de l'enveloppe)
```

> ⚠️ L'app est mono-tenant (RLS ouverte au rôle `anon`, comme `subLive`).
> Pour un usage multi-utilisateurs, ajouter Supabase Auth + une colonne
> `user_id` et des policies `using (auth.uid() = user_id)`.
# nakaiza
