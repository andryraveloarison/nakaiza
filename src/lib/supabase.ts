// Client Supabase + couche d'accès aux données de Nakaiza (budget mensuel).
//
// Comptes gérés par une table `users` maison (mot de passe bcrypt côté Postgres,
// via les RPC nakaiza_signup / nakaiza_login). L'utilisateur courant est gardé
// en localStorage ; chaque requête filtre / renseigne son user_id.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Poche, Revenu, Allocation, Depense, DonneesMois, Totaux, AggPoche } from '../types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase: SupabaseClient | null =
  url && key && !key.startsWith('sb_publishable_xxxx') ? createClient(url, key) : null

export const dbReady = !!supabase

const MSG_NO_DB = 'Base de données non configurée (vérifie le fichier .env).'

function asError(e: { message?: string; hint?: string; code?: string } | null, fallback: string): Error {
  if (!e) return new Error(fallback)
  if (e.code === 'PGRST205')
    return new Error('Table manquante — exécute sql/schema.sql dans Supabase (SQL Editor).')
  return new Error(e.hint ? `${e.message} — ${e.hint}` : e.message || fallback)
}

// ── Utilisateur courant (localStorage) ──────────────────────────────────────
const LS_KEY = 'nakaiza.user'
export interface Utilisateur { id: string; nom: string }

export function getUtilisateur(): Utilisateur | null {
  try {
    const s = localStorage.getItem(LS_KEY)
    return s ? (JSON.parse(s) as Utilisateur) : null
  } catch {
    return null
  }
}
function setUtilisateur(u: Utilisateur) {
  localStorage.setItem(LS_KEY, JSON.stringify(u))
}
function uid(): string | null {
  return getUtilisateur()?.id ?? null
}

// ── Authentification (table users + RPC bcrypt) ─────────────────────────────
function traduireRpc(e: { message?: string } | null): Error {
  const m = e?.message || ''
  if (m.includes('NOM_PRIS')) return new Error('Ce nom est déjà pris.')
  if (m.includes('NOM_COURT')) return new Error('Choisis un nom (2 caractères min).')
  if (m.includes('MDP_COURT')) return new Error('Mot de passe : 6 caractères minimum.')
  if (m.includes('IDENTIFIANTS')) return new Error('Nom ou mot de passe incorrect.')
  if (m.includes('nakaiza_signup') || m.includes('nakaiza_login') || m.includes('function'))
    return new Error('Fonctions manquantes — exécute sql/schema.sql dans Supabase.')
  return new Error(m || 'Erreur d’authentification.')
}

export async function inscrire(nom: string, motDePasse: string): Promise<Utilisateur> {
  if (!supabase) throw new Error(MSG_NO_DB)
  const { data, error } = await supabase.rpc('nakaiza_signup', { p_nom: nom.trim(), p_password: motDePasse })
  if (error) throw traduireRpc(error)
  const u: Utilisateur = { id: data as string, nom: nom.trim() }
  setUtilisateur(u)
  await seedPochesParDefaut()
  return u
}

export async function connecter(nom: string, motDePasse: string): Promise<Utilisateur> {
  if (!supabase) throw new Error(MSG_NO_DB)
  const { data, error } = await supabase.rpc('nakaiza_login', { p_nom: nom.trim(), p_password: motDePasse })
  if (error) throw traduireRpc(error)
  const u: Utilisateur = { id: data as string, nom: nom.trim() }
  setUtilisateur(u)
  return u
}

export function deconnecter(): void {
  localStorage.removeItem(LS_KEY)
}

// Poches de démarrage pour le compte fraîchement inscrit.
export async function seedPochesParDefaut(): Promise<void> {
  const u = uid()
  if (!supabase || !u) return
  const defauts = [
    { nom: 'Projet moto', emoji: '🏍️', couleur: '#c78d73' },
    { nom: 'Connexion internet', emoji: '🌐', couleur: '#6e88a5' },
    { nom: 'Sorties', emoji: '🍹', couleur: '#a06f3c' },
    { nom: 'Vêtements', emoji: '👕', couleur: '#a791c7' },
    { nom: 'Épargne', emoji: '🐖', couleur: '#5f7a68' },
  ].map((p) => ({ ...p, user_id: u }))
  const { error } = await supabase.from('poches').insert(defauts)
  if (error) console.warn('[supabase] seedPochesParDefaut', error)
}

// ── Poches ────────────────────────────────────────────────────────────────
export async function fetchPoches(): Promise<Poche[]> {
  const u = uid()
  if (!supabase || !u) return []
  const { data, error } = await supabase
    .from('poches')
    .select('*')
    .eq('user_id', u)
    .order('created_at', { ascending: true })
  if (error) {
    console.warn('[supabase] fetchPoches', error)
    return []
  }
  return (data ?? []) as Poche[]
}

export async function createPoche(input: {
  nom: string
  emoji?: string
  couleur?: string
  objectif?: number | null
}): Promise<Poche | null> {
  const u = uid()
  if (!supabase || !u) return null
  const { data, error } = await supabase
    .from('poches')
    .insert({
      user_id: u,
      nom: input.nom.trim().slice(0, 60),
      emoji: input.emoji || '💰',
      couleur: input.couleur || '#5f7a68',
      objectif: input.objectif ?? null,
    })
    .select()
    .single()
  if (error) {
    console.warn('[supabase] createPoche', error)
    return null
  }
  return data as Poche
}

export async function deletePoche(id: string): Promise<void> {
  const u = uid()
  if (!supabase || !u) return
  const { error } = await supabase.from('poches').delete().eq('id', id).eq('user_id', u)
  if (error) console.warn('[supabase] deletePoche', error)
}

// ── Données d'un mois ───────────────────────────────────────────────────────
export async function fetchMois(mois: string): Promise<DonneesMois> {
  const u = uid()
  if (!supabase || !u) return { revenus: [], allocations: [], depenses: [] }
  const [r, a, d] = await Promise.all([
    supabase.from('revenus').select('*').eq('user_id', u).eq('mois', mois).order('date_op', { ascending: false }),
    supabase.from('allocations').select('*').eq('user_id', u).eq('mois', mois),
    supabase.from('depenses').select('*').eq('user_id', u).eq('mois', mois).order('date_op', { ascending: false }),
  ])
  if (r.error) console.warn('[supabase] fetchMois/revenus', r.error)
  if (a.error) console.warn('[supabase] fetchMois/allocations', a.error)
  if (d.error) console.warn('[supabase] fetchMois/depenses', d.error)
  return {
    revenus: (r.data ?? []) as Revenu[],
    allocations: (a.data ?? []) as Allocation[],
    depenses: (d.data ?? []) as Depense[],
  }
}

// Agrégats CUMULÉS (tous les mois) : total global + total par poche.
export async function fetchTotaux(): Promise<Totaux> {
  const vide: Totaux = { revenus: 0, depenses: 0, alloue: 0, solde: 0, parPoche: {} }
  const u = uid()
  if (!supabase || !u) return vide
  const [r, a, d] = await Promise.all([
    supabase.from('revenus').select('montant').eq('user_id', u),
    supabase.from('allocations').select('poche_id, montant').eq('user_id', u),
    supabase.from('depenses').select('poche_id, montant').eq('user_id', u),
  ])
  if (r.error || a.error || d.error) {
    console.warn('[supabase] fetchTotaux', r.error || a.error || d.error)
    return vide
  }
  const parPoche: Record<string, AggPoche> = {}
  const get = (id: string) => (parPoche[id] ??= { budget: 0, depense: 0, reste: 0 })

  let revenus = 0
  for (const x of r.data ?? []) revenus += Number(x.montant)
  let alloue = 0
  for (const x of a.data ?? []) {
    alloue += Number(x.montant)
    get(x.poche_id).budget += Number(x.montant)
  }
  let depenses = 0
  for (const x of d.data ?? []) {
    depenses += Number(x.montant)
    get(x.poche_id).depense += Number(x.montant)
  }
  for (const id in parPoche) parPoche[id].reste = parPoche[id].budget - parPoche[id].depense

  return { revenus, depenses, alloue, solde: revenus - depenses, parPoche }
}

// Historique complet (tous mois) pour la vue cumulée dépliable.
export async function fetchHistorique(): Promise<{ revenus: Revenu[]; depenses: Depense[] }> {
  const u = uid()
  if (!supabase || !u) return { revenus: [], depenses: [] }
  const [r, d] = await Promise.all([
    supabase.from('revenus').select('*').eq('user_id', u).order('date_op', { ascending: false }),
    supabase.from('depenses').select('*').eq('user_id', u).order('date_op', { ascending: false }),
  ])
  if (r.error) console.warn('[supabase] fetchHistorique/revenus', r.error)
  if (d.error) console.warn('[supabase] fetchHistorique/depenses', d.error)
  return { revenus: (r.data ?? []) as Revenu[], depenses: (d.data ?? []) as Depense[] }
}

// ── Revenus + répartition ───────────────────────────────────────────────────
export async function addRevenu(input: {
  mois: string
  montant: number
  libelle?: string
  date_op?: string
  repartition: { poche_id: string; montant: number }[]
}): Promise<void> {
  const u = uid()
  if (!supabase || !u) throw new Error(MSG_NO_DB)
  const { data: revenu, error } = await supabase
    .from('revenus')
    .insert({
      user_id: u,
      mois: input.mois,
      montant: Math.abs(input.montant),
      libelle: (input.libelle ?? '').trim().slice(0, 120),
      date_op: input.date_op ?? new Date().toISOString().slice(0, 10),
    })
    .select()
    .single()
  if (error || !revenu) throw asError(error, 'Enregistrement du revenu impossible')

  const lignes = input.repartition
    .filter((p) => p.montant > 0)
    .map((p) => ({ user_id: u, revenu_id: revenu.id, poche_id: p.poche_id, mois: input.mois, montant: p.montant }))
  if (lignes.length) {
    const { error: e2 } = await supabase.from('allocations').insert(lignes)
    if (e2) throw asError(e2, 'Répartition (allocations) impossible')
  }
}

export async function deleteRevenu(id: string): Promise<void> {
  const u = uid()
  if (!supabase || !u) return
  const { error } = await supabase.from('revenus').delete().eq('id', id).eq('user_id', u)
  if (error) console.warn('[supabase] deleteRevenu', error)
}

// Alloue manuellement un budget à une poche pour un mois (sans revenu associé).
export async function addAllocation(input: { poche_id: string; mois: string; montant: number }): Promise<void> {
  const u = uid()
  if (!supabase || !u) throw new Error(MSG_NO_DB)
  const { error } = await supabase.from('allocations').insert({
    user_id: u,
    poche_id: input.poche_id,
    mois: input.mois,
    montant: Math.abs(input.montant),
  })
  if (error) throw asError(error, 'Allocation impossible')
}

// ── Dépenses ────────────────────────────────────────────────────────────────
export async function addDepense(input: {
  poche_id: string
  mois: string
  montant: number
  libelle?: string
  date_op?: string
}): Promise<Depense> {
  const u = uid()
  if (!supabase || !u) throw new Error(MSG_NO_DB)
  const { data, error } = await supabase
    .from('depenses')
    .insert({
      user_id: u,
      poche_id: input.poche_id,
      mois: input.mois,
      montant: Math.abs(input.montant),
      libelle: (input.libelle ?? '').trim().slice(0, 120),
      date_op: input.date_op ?? new Date().toISOString().slice(0, 10),
    })
    .select()
    .single()
  if (error || !data) throw asError(error, 'Enregistrement de la dépense impossible')
  return data as Depense
}

export async function deleteDepense(id: string): Promise<void> {
  const u = uid()
  if (!supabase || !u) return
  const { error } = await supabase.from('depenses').delete().eq('id', id).eq('user_id', u)
  if (error) console.warn('[supabase] deleteDepense', error)
}
