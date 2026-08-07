import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchHistorique, fetchMembres } from '../lib/supabase'
import type { Poche, Revenu, Depense, Totaux, Membre } from '../types'
import { formatMontant, formatMois, formatDate } from '../lib/format'
import { useMois } from '../context/MoisContext'
import { IcWallet, IcRight, IcDown, IcUp } from '../lib/icons'

interface MoisAgg {
  mois: string
  revenus: number
  depenses: number
  solde: number
  revenusList: Revenu[]
  depensesList: Depense[]
}

// Regroupe l'historique par mois (le plus récent d'abord).
function grouper(revenus: Revenu[], depenses: Depense[]): MoisAgg[] {
  const map = new Map<string, MoisAgg>()
  const get = (m: string): MoisAgg =>
    map.get(m) ?? map.set(m, { mois: m, revenus: 0, depenses: 0, solde: 0, revenusList: [], depensesList: [] }).get(m)!
  for (const r of revenus) {
    const g = get(r.mois)
    g.revenus += Number(r.montant)
    g.revenusList.push(r)
  }
  for (const d of depenses) {
    const g = get(d.mois)
    g.depenses += Number(d.montant)
    g.depensesList.push(d)
  }
  const list = [...map.values()]
  list.forEach((g) => (g.solde = g.revenus - g.depenses))
  return list.sort((a, b) => b.mois.localeCompare(a.mois))
}

// Total cumulé dépliable : clic → mois (revenus/dépenses) → clic → détails.
export default function HistoriqueCumule({ poches, totaux }: { poches: Poche[]; totaux: Totaux }) {
  const { setMois } = useMois()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [chargement, setChargement] = useState(false)
  const [mois, setMoisAggs] = useState<MoisAgg[] | null>(null)
  const [moisOuvert, setMoisOuvert] = useState<string | null>(null)
  const [membres, setMembres] = useState<Membre[]>([])

  const pMap = new Map(poches.map((p) => [p.id, p]))
  const mMap = new Map(membres.map((m) => [m.id, m.nom]))
  const partage = membres.length > 1

  async function basculer() {
    const prochain = !open
    setOpen(prochain)
    if (prochain && mois === null) {
      setChargement(true)
      const [h, mbr] = await Promise.all([fetchHistorique(), fetchMembres()])
      setMoisAggs(grouper(h.revenus, h.depenses))
      setMembres(mbr)
      setChargement(false)
    }
  }

  return (
    <div className="cumule">
      <button className={'totaux-strip clickable' + (open ? ' open' : '')} onClick={basculer}>
        <div className="big">
          <span className="label"><IcWallet size={15} /> Total cumulé (tous mois) <span className="chevron">{open ? '▾' : '▸'}</span></span>
          <b className={totaux.solde < 0 ? 'neg' : ''}>{formatMontant(totaux.solde)}</b>
        </div>
        <div className="sub">
          <span>Revenus <b>{formatMontant(totaux.revenus)}</b></span>
          <span>Dépenses <b>{formatMontant(totaux.depenses)}</b></span>
        </div>
      </button>

      {open && (
        <div className="historique">
          {chargement ? (
            <p className="muted" style={{ padding: '10px 4px' }}>Chargement…</p>
          ) : !mois || mois.length === 0 ? (
            <p className="muted" style={{ padding: '10px 4px' }}>Aucun mouvement pour l'instant.</p>
          ) : (
            mois.map((m) => {
              const ouvert = moisOuvert === m.mois
              return (
                <div key={m.mois} className="mois-bloc">
                  <button className={'mois-row' + (ouvert ? ' open' : '')} onClick={() => setMoisOuvert(ouvert ? null : m.mois)}>
                    <span className="chevron">{ouvert ? '▾' : '▸'}</span>
                    <span className="mois-nom">{formatMois(m.mois)}</span>
                    <span className="amount entree">+{formatMontant(m.revenus)}</span>
                    <span className="amount depense">−{formatMontant(m.depenses)}</span>
                    <span className={'mois-solde' + (m.solde < 0 ? ' neg' : '')}>{formatMontant(m.solde)}</span>
                  </button>

                  {ouvert && (
                    <div className="mois-details">
                      <div className="detail-head">
                        <h4>Détails de {formatMois(m.mois)}</h4>
                        <button className="link-btn" onClick={() => { setMois(m.mois); navigate('/gestion') }}>
                          Gérer ce mois <IcRight size={14} />
                        </button>
                      </div>

                      <h5>Revenus</h5>
                      {m.revenusList.length === 0 ? (
                        <p className="muted small">Aucun revenu.</p>
                      ) : (
                        <ul className="tx-list">
                          {m.revenusList.map((r) => (
                            <li key={r.id} className="tx-item">
                              <span className="icon entree"><IcDown size={18} /></span>
                              <div className="meta">
                                <div className="libelle">{r.libelle || 'Revenu'}</div>
                                <div className="date">
                                  {formatDate(r.date_op)}
                                  {partage && r.user_id && mMap.get(r.user_id) && (
                                    <span className="muted"> · par {mMap.get(r.user_id)}</span>
                                  )}
                                </div>
                              </div>
                              <span className="amount entree">+{formatMontant(Number(r.montant))}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <h5>Dépenses</h5>
                      {m.depensesList.length === 0 ? (
                        <p className="muted small">Aucune dépense.</p>
                      ) : (
                        <ul className="tx-list">
                          {m.depensesList.map((d) => {
                            const p = pMap.get(d.poche_id)
                            return (
                              <li key={d.id} className="tx-item">
                                <span className="icon depense">{p ? p.emoji : <IcUp size={18} />}</span>
                                <div className="meta">
                                  <div className="libelle">
                                    {d.libelle || 'Dépense'}
                                    {p && <span className="muted"> · {p.nom}</span>}
                                  </div>
                                  <div className="date">
                                    {formatDate(d.date_op)}
                                    {partage && d.user_id && mMap.get(d.user_id) && (
                                      <span className="muted"> · par {mMap.get(d.user_id)}</span>
                                    )}
                                  </div>
                                </div>
                                <span className="amount depense">−{formatMontant(Number(d.montant))}</span>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
