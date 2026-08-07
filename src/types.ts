// Types partagés de Nakaiza (modèle budget mensuel par poches).

export interface Poche {
  id: string
  nom: string
  emoji: string
  couleur: string
  objectif: number | null
  created_at: string
  user_id?: string | null // auteur
  espace_id?: string | null // propriétaire partagé
}

// Revenu global d'un mois (ex : salaire).
export interface Revenu {
  id: string
  mois: string // 'YYYY-MM'
  montant: number
  libelle: string
  date_op: string
  created_at: string
  user_id?: string | null // auteur de l'opération
  espace_id?: string | null
}

// Part d'un revenu attribuée à une poche = son budget du mois (« restriction »).
export interface Allocation {
  id: string
  revenu_id: string | null
  poche_id: string
  mois: string
  montant: number
  created_at: string
  user_id?: string | null
  espace_id?: string | null
}

// Dépense puisée dans le budget d'une poche.
export interface Depense {
  id: string
  poche_id: string
  mois: string
  montant: number
  libelle: string
  date_op: string
  created_at: string
  user_id?: string | null // auteur de la dépense
  espace_id?: string | null
}

// Membre d'un espace partagé (pour afficher « qui a fait quoi »).
export interface Membre {
  id: string
  nom: string
}

// Espace partagé de gestion d'argent.
export interface Espace {
  id: string
  nom: string
  code: string
}

// Données brutes d'un mois (agrégées côté client).
export interface DonneesMois {
  revenus: Revenu[]
  allocations: Allocation[]
  depenses: Depense[]
}

// Poche + ses agrégats pour un mois donné.
export interface PocheMois extends Poche {
  budget: number
  depense: number
  reste: number
}

// Agrégats cumulés (tous les mois confondus).
export interface AggPoche {
  budget: number
  depense: number
  reste: number
}
export interface Totaux {
  revenus: number
  depenses: number
  alloue: number
  solde: number // Σ revenus − Σ dépenses
  parPoche: Record<string, AggPoche> // clé = poche_id
}
