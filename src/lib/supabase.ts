// Client Supabase + couche d'accès aux données de Nakaiza (budget mensuel).
//
// Comme dans subLive : si les variables d'env ne sont pas configurées, l'app
// ne plante pas — `dbReady` vaut false et l'UI affiche un message de config.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Poche, Revenu, Allocation, Depense, DonneesMois, Totaux, AggPoche } from '../types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase: SupabaseClient | null =
  url && key && !key.startsWith('sb_publishable_xxxx') ? createClient(url, key) : null

export const dbReady = !!supabase

const MSG_NO_DB = "Base de données non configurée (vérifie le fichier .env)."

// Transforme une erreur Supabase en Error lisible (message + indice éventuel).
// Le code PGRST205 = table absente → l'utilisateur doit exécuter sql/schema.sql.
function asError(e: { message?: string; hint?: string; code?: string } | null, fallback: string): Error {
  if (!e) return new Error(fallback)
  if (e.code === 'PGRST205')
    return new Error("Table manquante — exécute sql/schema.sql dans Supabase (SQL Editor).")
  return new Error(e.hint ? `${e.message} — ${e.hint}` : e.message || fallback)
}

// ── Poches ────────────────────────────────────────────────────────────────

export async function fetchPoches(): Promise<Poche[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('poches')
    .select('*')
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
  if (!supabase) return null
  const { data, error } = await supabase
    .from('poches')
    .insert({
      nom: input.nom.trim().slice(0, 60),
      emoji: input.emoji || '💰',
      couleur: input.couleur || '#6366f1',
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
  if (!supabase) return
  const { error } = await supabase.from('poches').delete().eq('id', id)
  if (error) console.warn('[supabase] deletePoche', error)
}

// ── Données d'un mois ───────────────────────────────────────────────────────

// Récupère revenus, allocations et dépenses d'un mois ('YYYY-MM') en parallèle.
export async function fetchMois(mois: string): Promise<DonneesMois> {
  if (!supabase) return { revenus: [], allocations: [], depenses: [] }
  const [r, a, d] = await Promise.all([
    supabase.from('revenus').select('*').eq('mois', mois).order('date_op', { ascending: false }),
    supabase.from('allocations').select('*').eq('mois', mois),
    supabase.from('depenses').select('*').eq('mois', mois).order('date_op', { ascending: false }),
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
// Solde d'une poche = Σ allocations − Σ dépenses = argent réel dans l'enveloppe.
export async function fetchTotaux(): Promise<Totaux> {
  const vide: Totaux = { revenus: 0, depenses: 0, alloue: 0, solde: 0, parPoche: {} }
  if (!supabase) return vide
  const [r, a, d] = await Promise.all([
    supabase.from('revenus').select('montant'),
    supabase.from('allocations').select('poche_id, montant'),
    supabase.from('depenses').select('poche_id, montant'),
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

// Historique complet (tous mois) : entrées revenus + dépenses, pour la vue
// cumulée dépliable (Total → mois → détails). Agrégation par mois côté client.
export async function fetchHistorique(): Promise<{ revenus: Revenu[]; depenses: Depense[] }> {
  if (!supabase) return { revenus: [], depenses: [] }
  const [r, d] = await Promise.all([
    supabase.from('revenus').select('*').order('date_op', { ascending: false }),
    supabase.from('depenses').select('*').order('date_op', { ascending: false }),
  ])
  if (r.error) console.warn('[supabase] fetchHistorique/revenus', r.error)
  if (d.error) console.warn('[supabase] fetchHistorique/depenses', d.error)
  return { revenus: (r.data ?? []) as Revenu[], depenses: (d.data ?? []) as Depense[] }
}

// ── Revenus + répartition ───────────────────────────────────────────────────

// Ajoute un revenu du mois puis crée les allocations (budgets par poche).
// La répartition peut être partielle : le reliquat reste « non alloué ».
export async function addRevenu(input: {
  mois: string
  montant: number
  libelle?: string
  date_op?: string
  repartition: { poche_id: string; montant: number }[]
}): Promise<void> {
  if (!supabase) throw new Error(MSG_NO_DB)
  const { data: revenu, error } = await supabase
    .from('revenus')
    .insert({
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
    .map((p) => ({ revenu_id: revenu.id, poche_id: p.poche_id, mois: input.mois, montant: p.montant }))
  if (lignes.length) {
    const { error: e2 } = await supabase.from('allocations').insert(lignes)
    if (e2) throw asError(e2, 'Répartition (allocations) impossible')
  }
}

export async function deleteRevenu(id: string): Promise<void> {
  if (!supabase) return
  // Les allocations liées partent en cascade (revenu_id → on delete cascade).
  const { error } = await supabase.from('revenus').delete().eq('id', id)
  if (error) console.warn('[supabase] deleteRevenu', error)
}

// Alloue (ou complète) manuellement un budget à une poche pour un mois,
// sans revenu associé — utile pour répartir un reliquat plus tard.
export async function addAllocation(input: {
  poche_id: string
  mois: string
  montant: number
}): Promise<void> {
  if (!supabase) throw new Error(MSG_NO_DB)
  const { error } = await supabase.from('allocations').insert({
    poche_id: input.poche_id,
    mois: input.mois,
    montant: Math.abs(input.montant),
  })
  if (error) throw asError(error, "Allocation impossible")
}

// ── Dépenses ────────────────────────────────────────────────────────────────

export async function addDepense(input: {
  poche_id: string
  mois: string
  montant: number
  libelle?: string
  date_op?: string
}): Promise<Depense> {
  if (!supabase) throw new Error(MSG_NO_DB)
  const { data, error } = await supabase
    .from('depenses')
    .insert({
      poche_id: input.poche_id,
      mois: input.mois,
      montant: Math.abs(input.montant),
      libelle: (input.libelle ?? '').trim().slice(0, 120),
      date_op: input.date_op ?? new Date().toISOString().slice(0, 10),
    })
    .select()
    .single()
  if (error || !data) throw asError(error, "Enregistrement de la dépense impossible")
  return data as Depense
}

export async function deleteDepense(id: string): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('depenses').delete().eq('id', id)
  if (error) console.warn('[supabase] deleteDepense', error)
}
