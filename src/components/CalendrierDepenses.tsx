import { useEffect, useMemo, useState } from 'react'
import { fetchMouvementsMois, fetchPoches, fetchMembres, deleteDepense, deleteRevenu } from '../lib/supabase'
import type { Poche, Depense, Revenu, Membre } from '../types'
import { formatMontant, formatDate } from '../lib/format'
import { useMois } from '../context/MoisContext'
import DepenseJourModal from './DepenseJourModal'
import RevenuModal from './RevenuModal'
import { IcPlus, IcDelete, IcEdit } from '../lib/icons'

const JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

// Somme abrégée pour tenir dans une case (sans devise) : 12500 → "13k".
function court(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.0', '') + 'M'
  if (n >= 1_000) return Math.round(n / 1_000) + 'k'
  return String(Math.round(n))
}

// Calendrier du mois : intensité de couleur = niveau de dépense du jour.
// Chaque case montre aussi l'argent ajouté (revenus) en vert.
// Clic sur un jour → détail (revenus + dépenses) et ajout d'une dépense.
export default function CalendrierDepenses({ onDataChange }: { onDataChange?: () => void }) {
  const { mois } = useMois()
  const [poches, setPoches] = useState<Poche[]>([])
  const [depenses, setDepenses] = useState<Depense[]>([])
  const [revenus, setRevenus] = useState<Revenu[]>([])
  const [membres, setMembres] = useState<Membre[]>([])
  const [loading, setLoading] = useState(true)
  const [jourDetail, setJourDetail] = useState<string | null>(null)
  const [jourAjout, setJourAjout] = useState<string | null>(null)
  const [revenuEdit, setRevenuEdit] = useState<Revenu | null>(null)

  async function load() {
    setLoading(true)
    const [p, d, m] = await Promise.all([fetchPoches(), fetchMouvementsMois(mois), fetchMembres()])
    setPoches(p)
    setDepenses(d.depenses)
    setRevenus(d.revenus)
    setMembres(m)
    setLoading(false)
  }

  // Recharge les données locales puis prévient le parent (graphes/totaux).
  async function reload() {
    await load()
    onDataChange?.()
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mois])

  const pMap = useMemo(() => new Map(poches.map((p) => [p.id, p])), [poches])
  const mMap = useMemo(() => new Map(membres.map((m) => [m.id, m.nom])), [membres])
  const partage = membres.length > 1

  // Totaux par jour ('YYYY-MM-DD' → montant), pour dépenses et revenus.
  const depJour = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of depenses) map.set(d.date_op, (map.get(d.date_op) ?? 0) + Number(d.montant))
    return map
  }, [depenses])
  const revJour = useMemo(() => {
    const map = new Map<string, number>()
    for (const r of revenus) map.set(r.date_op, (map.get(r.date_op) ?? 0) + Number(r.montant))
    return map
  }, [revenus])

  const maxJour = useMemo(() => Math.max(1, ...depJour.values()), [depJour])
  const totalDep = useMemo(() => depenses.reduce((s, d) => s + Number(d.montant), 0), [depenses])
  const totalRev = useMemo(() => revenus.reduce((s, r) => s + Number(r.montant), 0), [revenus])

  const [y, m] = mois.split('-').map(Number)
  const nbJours = new Date(y, m, 0).getDate()
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7 // lundi en premier
  const auj = new Date().toISOString().slice(0, 10)

  const cases: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: nbJours }, (_, i) => i + 1)]

  const depensesJour = jourDetail ? depenses.filter((d) => d.date_op === jourDetail) : []
  const revenusJour = jourDetail ? revenus.filter((r) => r.date_op === jourDetail) : []

  async function supprimerDepense(id: string) {
    await deleteDepense(id)
    await reload()
  }
  async function supprimerRevenu(id: string) {
    await deleteRevenu(id)
    await reload()
  }

  return (
    <div className="cal-card" style={{ position: 'relative' }}>
      {loading && (
        <div className="loading-overlay">
          <div className="spinner" />
        </div>
      )}
      <div className="cal-head">
        <span className="muted small">Dépenses & argent ajouté par jour</span>
        <div className="cal-totaux">
          <b className="dep">−{formatMontant(totalDep)}</b>
          <b className="rev">+{formatMontant(totalRev)}</b>
        </div>
      </div>

      <div className="cal-grid cal-dow">
        {JOURS.map((j, i) => (
          <span key={i} className="cal-dow-cell">{j}</span>
        ))}
      </div>

      <div className="cal-grid">
        {cases.map((jour, i) => {
          if (jour === null) return <span key={`e${i}`} className="cal-cell empty" />
          const date = `${mois}-${String(jour).padStart(2, '0')}`
          const dep = depJour.get(date) ?? 0
          const rev = revJour.get(date) ?? 0
          const ratio = dep > 0 ? 0.18 + 0.72 * (dep / maxJour) : 0
          const fort = ratio > 0.55
          return (
            <button
              key={date}
              className={'cal-cell' + (date === auj ? ' today' : '')}
              style={dep > 0 ? { background: `rgba(180,91,87,${ratio.toFixed(2)})`, color: fort ? '#fff' : undefined } : undefined}
              onClick={() => setJourDetail(date)}
            >
              <span className="cal-day">{jour}</span>
              {dep > 0 && <span className="cal-amt dep">−{court(dep)}</span>}
              {rev > 0 && <span className="cal-amt rev">+{court(rev)}</span>}
            </button>
          )
        })}
      </div>

      <div className="cal-legend">
        <span className="muted small">Dépense :</span>
        <span className="muted small">moins</span>
        {[0.18, 0.4, 0.62, 0.85].map((a) => (
          <i key={a} style={{ background: `rgba(180,91,87,${a})` }} />
        ))}
        <span className="muted small">plus</span>
      </div>

      {/* Détail d'un jour : revenus (ajouté) + dépenses */}
      {jourDetail && (
        <div className="modal-backdrop" onClick={() => setJourDetail(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{formatDate(jourDetail)}</h3>

            {revenusJour.length === 0 && depensesJour.length === 0 ? (
              <div className="empty">Aucun mouvement ce jour-là.</div>
            ) : (
              <>
                {revenusJour.length > 0 && (
                  <>
                    <div className="cal-detail-label entree">Argent ajouté</div>
                    <ul className="tx-list">
                      {revenusJour.map((r) => {
                        const auteur = r.user_id ? mMap.get(r.user_id) : null
                        return (
                          <li key={r.id} className="tx-item">
                            <span className="icon entree">💰</span>
                            <div className="meta">
                              <div className="libelle">{r.libelle || 'Revenu'}</div>
                              <div className="date">{partage && auteur ? `par ${auteur}` : 'Revenu'}</div>
                            </div>
                            <span className="amount entree">+{formatMontant(Number(r.montant))}</span>
                            <button className="del" onClick={() => setRevenuEdit(r)} title="Modifier">
                              <IcEdit size={16} />
                            </button>
                            <button className="del" onClick={() => supprimerRevenu(r.id)} title="Supprimer">
                              <IcDelete size={16} />
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </>
                )}

                {depensesJour.length > 0 && (
                  <>
                    <div className="cal-detail-label depense">Dépenses</div>
                    <ul className="tx-list">
                      {depensesJour.map((d) => {
                        const p = pMap.get(d.poche_id)
                        const auteur = d.user_id ? mMap.get(d.user_id) : null
                        return (
                          <li key={d.id} className="tx-item">
                            <span className="icon depense">{p ? p.emoji : '💸'}</span>
                            <div className="meta">
                              <div className="libelle">
                                {d.libelle || 'Dépense'}
                                {p && <span className="muted"> · {p.nom}</span>}
                              </div>
                              <div className="date">{partage && auteur ? `par ${auteur}` : formatDate(d.date_op)}</div>
                            </div>
                            <span className="amount depense">−{formatMontant(Number(d.montant))}</span>
                            <button className="del" onClick={() => supprimerDepense(d.id)} title="Supprimer">
                              <IcDelete size={16} />
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </>
                )}
              </>
            )}

            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setJourDetail(null)}>Fermer</button>
              <button className="btn depense" onClick={() => setJourAjout(jourDetail)}>
                <IcPlus size={16} /> Dépense
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ajout d'une dépense à la date choisie */}
      {jourAjout && (
        <DepenseJourModal
          date={jourAjout}
          poches={poches}
          onClose={() => setJourAjout(null)}
          onCreated={reload}
        />
      )}

      {/* Édition d'un revenu existant (montant, libellé, date, répartition) */}
      {revenuEdit && (
        <RevenuModal
          mois={revenuEdit.mois}
          poches={poches}
          revenu={revenuEdit}
          onClose={() => setRevenuEdit(null)}
          onCreated={reload}
        />
      )}
    </div>
  )
}
