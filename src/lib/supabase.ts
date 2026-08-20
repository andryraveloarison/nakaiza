// Client Supabase + couche d'accès aux données de Nakaiza (budget mensuel).
//
// Comptes gérés par une table `users` maison (mot de passe bcrypt côté Postgres,
// via les RPC nakaiza_signup / nakaiza_login). L'utilisateur courant est gardé
// en localStorage ; chaque requête filtre / renseigne son user_id.
//
// Données PRIVÉES par utilisateur : chaque compte ne voit et ne modifie que ses
// propres poches / revenus / allocations / dépenses (filtre user_id). La colonne
// espace_id reste écrite à l'insertion mais n'entre plus dans les lectures.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Poche, Revenu, Allocation, Depense, DonneesMois, Totaux, AggPoche, Membre } from '../types'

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
// L'utilisateur appartient à un « espace » partagé (espace_id) qui possède les
// données ; son code sert à inviter un autre compte à rejoindre le même espace.
const LS_KEY = 'nakaiza.user'
export interface Utilisateur { id: string; nom: string; espace_id: string; code: string }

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
// Espace partagé courant (propriétaire des données).
function eid(): string | null {
  return getUtilisateur()?.espace_id ?? null
}
// Construit l'objet Utilisateur à partir du JSON renvoyé par les RPC.
function versUtilisateur(data: unknown): Utilisateur {
  const d = (data ?? {}) as Record<string, unknown>
  return {
    id: String(d.id ?? ''),
    nom: String(d.nom ?? ''),
    espace_id: String(d.espace_id ?? ''),
    code: String(d.code ?? ''),
  }
}

// ── Authentification (table users + RPC bcrypt) ─────────────────────────────
function traduireRpc(e: { message?: string } | null): Error {
  const m = e?.message || ''
  if (m.includes('NOM_PRIS')) return new Error('Ce nom est déjà pris.')
  if (m.includes('NOM_COURT')) return new Error('Choisis un nom (2 caractères min).')
  if (m.includes('MDP_COURT')) return new Error('Mot de passe : 6 caractères minimum.')
  if (m.includes('IDENTIFIANTS')) return new Error('Nom ou mot de passe incorrect.')
  if (m.includes('CODE_INVALIDE')) return new Error('Code d’invitation invalide.')
  if (m.includes('nakaiza_signup') || m.includes('nakaiza_login') || m.includes('function'))
    return new Error('Fonctions manquantes — exécute sql/schema.sql dans Supabase.')
  return new Error(m || 'Erreur d’authentification.')
}

export async function inscrire(nom: string, motDePasse: string): Promise<Utilisateur> {
  if (!supabase) throw new Error(MSG_NO_DB)
  const { data, error } = await supabase.rpc('nakaiza_signup', { p_nom: nom.trim(), p_password: motDePasse })
  if (error) throw traduireRpc(error)
  const u = versUtilisateur(data)
  setUtilisateur(u)
  await seedPochesParDefaut()
  return u
}

export async function connecter(nom: string, motDePasse: string): Promise<Utilisateur> {
  if (!supabase) throw new Error(MSG_NO_DB)
  const { data, error } = await supabase.rpc('nakaiza_login', { p_nom: nom.trim(), p_password: motDePasse })
  if (error) throw traduireRpc(error)
  const u = versUtilisateur(data)
  setUtilisateur(u)
  return u
}

// Rejoint l'espace d'un autre compte via son code d'invitation → gestion commune.
export async function rejoindreEspace(code: string): Promise<Utilisateur> {
  if (!supabase) throw new Error(MSG_NO_DB)
  const id = uid()
  if (!id) throw new Error('Non connecté.')
  const { data, error } = await supabase.rpc('nakaiza_rejoindre', { p_user_id: id, p_code: code.trim() })
  if (error) throw traduireRpc(error)
  const u = versUtilisateur(data)
  setUtilisateur(u)
  return u
}

// Répare une session locale sans espace (ancienne session d'avant le partage).
// Renvoie l'utilisateur à jour, ou null si rien à faire / non connecté.
export async function rafraichirUtilisateur(): Promise<Utilisateur | null> {
  const courant = getUtilisateur()
  if (!supabase || !courant || courant.espace_id) return null
  const { data, error } = await supabase.rpc('nakaiza_moi', { p_user_id: courant.id })
  if (error || !data) {
    console.warn('[supabase] rafraichirUtilisateur', error)
    return null
  }
  const u = versUtilisateur(data)
  setUtilisateur(u)
  return u
}

// Membres de l'espace courant (pour afficher l'auteur de chaque action).
export async function fetchMembres(): Promise<Membre[]> {
  const e = eid()
  if (!supabase || !e) return []
  const { data, error } = await supabase.rpc('nakaiza_membres', { p_espace_id: e })
  if (error) {
    console.warn('[supabase] fetchMembres', error)
    return []
  }
  return (data ?? []) as Membre[]
}

export function deconnecter(): void {
  localStorage.removeItem(LS_KEY)
}

// Poches de démarrage pour le compte fraîchement inscrit.
export async function seedPochesParDefaut(): Promise<void> {
  const u = uid()
  const e = eid()
  if (!supabase || !u || !e) return
  const defauts = [
    { nom: 'Projet moto', emoji: '🏍️', couleur: '#c78d73' },
    { nom: 'Connexion internet', emoji: '🌐', couleur: '#6e88a5' },
    { nom: 'Sorties', emoji: '🍹', couleur: '#a06f3c' },
    { nom: 'Vêtements', emoji: '👕', couleur: '#a791c7' },
    { nom: 'Épargne', emoji: '🐖', couleur: '#5f7a68' },
  ].map((p) => ({ ...p, user_id: u, espace_id: e }))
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
  const e = eid()
  if (!supabase || !u || !e) return null
  const { data, error } = await supabase
    .from('poches')
    .insert({
      user_id: u,
      espace_id: e,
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

// Mouvements dont la DATE RÉELLE (date_op) tombe dans le mois affiché — pour
// le calendrier, qui raisonne par date et non par cycle de budget (« mois »).
export async function fetchMouvementsMois(mois: string): Promise<{ revenus: Revenu[]; depenses: Depense[] }> {
  const u = uid()
  if (!supabase || !u) return { revenus: [], depenses: [] }
  const debut = `${mois}-01`
  const [y, m] = mois.split('-').map(Number)
  const suivant = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`
  const [r, d] = await Promise.all([
    supabase.from('revenus').select('*').eq('user_id', u).gte('date_op', debut).lt('date_op', suivant).order('date_op', { ascending: false }),
    supabase.from('depenses').select('*').eq('user_id', u).gte('date_op', debut).lt('date_op', suivant).order('date_op', { ascending: false }),
  ])
  if (r.error) console.warn('[supabase] fetchMouvementsMois/revenus', r.error)
  if (d.error) console.warn('[supabase] fetchMouvementsMois/depenses', d.error)
  return { revenus: (r.data ?? []) as Revenu[], depenses: (d.data ?? []) as Depense[] }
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
  const e = eid()
  if (!supabase || !u || !e) throw new Error(MSG_NO_DB)
  const { data: revenu, error } = await supabase
    .from('revenus')
    .insert({
      user_id: u,
      espace_id: e,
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
    .map((p) => ({ user_id: u, espace_id: e, revenu_id: revenu.id, poche_id: p.poche_id, mois: input.mois, montant: p.montant }))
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

// Allocations liées à un revenu (sa répartition par poche) — pour pré-remplir
// le formulaire d'édition.
export async function fetchAllocationsRevenu(revenuId: string): Promise<Allocation[]> {
  const u = uid()
  if (!supabase || !u) return []
  const { data, error } = await supabase
    .from('allocations')
    .select('*')
    .eq('user_id', u)
    .eq('revenu_id', revenuId)
  if (error) {
    console.warn('[supabase] fetchAllocationsRevenu', error)
    return []
  }
  return (data ?? []) as Allocation[]
}

// Modifie un revenu (montant / libellé / date) et REMPLACE sa répartition :
// on efface les allocations rattachées puis on réinsère les nouvelles parts.
export async function updateRevenu(input: {
  id: string
  mois: string
  montant: number
  libelle?: string
  date_op?: string
  repartition: { poche_id: string; montant: number }[]
}): Promise<void> {
  const u = uid()
  const e = eid()
  if (!supabase || !u || !e) throw new Error(MSG_NO_DB)

  const { error } = await supabase
    .from('revenus')
    .update({
      montant: Math.abs(input.montant),
      libelle: (input.libelle ?? '').trim().slice(0, 120),
      date_op: input.date_op ?? new Date().toISOString().slice(0, 10),
    })
    .eq('id', input.id)
    .eq('user_id', u)
  if (error) throw asError(error, 'Modification du revenu impossible')

  // Répartition : on repart de zéro (efface puis réinsère).
  const { error: eDel } = await supabase.from('allocations').delete().eq('revenu_id', input.id).eq('user_id', u)
  if (eDel) throw asError(eDel, 'Mise à jour de la répartition impossible')

  const lignes = input.repartition
    .filter((p) => p.montant > 0)
    .map((p) => ({ user_id: u, espace_id: e, revenu_id: input.id, poche_id: p.poche_id, mois: input.mois, montant: p.montant }))
  if (lignes.length) {
    const { error: e2 } = await supabase.from('allocations').insert(lignes)
    if (e2) throw asError(e2, 'Répartition (allocations) impossible')
  }
}

// Alloue manuellement un budget à une poche pour un mois (sans revenu associé).
export async function addAllocation(input: { poche_id: string; mois: string; montant: number }): Promise<void> {
  const u = uid()
  const e = eid()
  if (!supabase || !u || !e) throw new Error(MSG_NO_DB)
  const { error } = await supabase.from('allocations').insert({
    user_id: u,
    espace_id: e,
    poche_id: input.poche_id,
    mois: input.mois,
    montant: Math.abs(input.montant),
  })
  if (error) throw asError(error, 'Allocation impossible')
}

// Réduit le budget alloué d'une poche pour un mois en rognant ses allocations
// (les plus récentes d'abord). Refuse de descendre sous les dépenses déjà engagées.
export async function reduireBudget(input: { poche_id: string; mois: string; montant: number }): Promise<void> {
  const u = uid()
  if (!supabase || !u) throw new Error(MSG_NO_DB)
  let aRetirer = Math.abs(input.montant)
  if (aRetirer <= 0) return

  const { data: allocs, error } = await supabase
    .from('allocations')
    .select('*')
    .eq('user_id', u)
    .eq('poche_id', input.poche_id)
    .eq('mois', input.mois)
    .order('created_at', { ascending: false })
  if (error) throw asError(error, 'Lecture des allocations impossible')

  const { data: deps, error: eDep } = await supabase
    .from('depenses')
    .select('montant')
    .eq('user_id', u)
    .eq('poche_id', input.poche_id)
    .eq('mois', input.mois)
  if (eDep) throw asError(eDep, 'Lecture des dépenses impossible')

  const budget = (allocs ?? []).reduce((s, a) => s + Number(a.montant), 0)
  const depense = (deps ?? []).reduce((s, d) => s + Number(d.montant), 0)
  if (aRetirer > budget - depense)
    throw new Error(`Le budget ne peut pas être inférieur aux dépenses déjà présentes (${depense}).`)

  for (const a of (allocs ?? []) as Allocation[]) {
    if (aRetirer <= 0) break
    const cur = Number(a.montant)
    if (cur <= aRetirer) {
      const { error: eDel } = await supabase.from('allocations').delete().eq('id', a.id).eq('user_id', u)
      if (eDel) throw asError(eDel, 'Réduction du budget impossible')
      aRetirer -= cur
    } else {
      const { error: eUpd } = await supabase.from('allocations').update({ montant: cur - aRetirer }).eq('id', a.id).eq('user_id', u)
      if (eUpd) throw asError(eUpd, 'Réduction du budget impossible')
      aRetirer = 0
    }
  }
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
  const e = eid()
  if (!supabase || !u || !e) throw new Error(MSG_NO_DB)
  const { data, error } = await supabase
    .from('depenses')
    .insert({
      user_id: u,
      espace_id: e,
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
