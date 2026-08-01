// Helpers de formatage (devise, dates, mois).

const DEVISE = import.meta.env.VITE_DEVISE || 'Ar'

// 1234567.5 → "1 234 568 Ar" (montants arrondis, séparateur d'espace).
export function formatMontant(n: number): string {
  const arrondi = Math.round(n)
  const signe = arrondi < 0 ? '-' : ''
  const abs = Math.abs(arrondi).toLocaleString('fr-FR')
  return `${signe}${abs} ${DEVISE}`
}

// "2026-08-01" → "1 août 2026"
export function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

// Mois courant au format 'YYYY-MM'.
export function moisCourant(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// "2026-08" → "Août 2026"
export function formatMois(mois: string): string {
  const [y, m] = mois.split('-').map(Number)
  const d = new Date(y, m - 1, 1)
  const s = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// Décale un mois 'YYYY-MM' de `delta` mois (peut être négatif).
export function decalerMois(mois: string, delta: number): string {
  const [y, m] = mois.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export { DEVISE }
