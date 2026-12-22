import { useEffect, useState } from 'react'
import { fetchPoches, fetchMois, fetchTotaux } from '../lib/supabase'
import type { Poche, Revenu, DonneesMois, PocheMois, Totaux } from '../types'
import { formatMontant, formatDate, formatMois } from '../lib/format'
import { useMois } from '../context/MoisContext'
import PocheCard from '../components/PocheCard'
import NewPocheModal from '../components/NewPocheModal'
import RevenuModal from '../components/RevenuModal'
import MonthSelector from '../components/MonthSelector'
import ConfigBanner from '../components/ConfigBanner'
import { IcPlus, IcWallet, IcDown, IcEdit } from '../lib/icons'

// Onglet Gestion : budget du mois courant (revenus, poches, dépenses).
export default function GestionPage() {
  const { mois } = useMois()
  const [poches, setPoches] = useState<Poche[]>([])
  const [data, setData] = useState<DonneesMois>({ revenus: [], allocations: [], depenses: [] })
  const [totaux, setTotaux] = useState<Totaux>({ revenus: 0, depenses: 0, alloue: 0, solde: 0, parPoche: {} })
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  const [showRevenu, setShowRevenu] = useState(false)
  const [revenuEdit, setRevenuEdit] = useState<Revenu | null>(null)

  async function load() {
    setLoading(true)
    const [p, d, t] = await Promise.all([fetchPoches(), fetchMois(mois), fetchTotaux()])
    setPoches(p)
    setData(d)
    setTotaux(t)
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mois])

  const revenuTotal = data.revenus.reduce((s, r) => s + Number(r.montant), 0)
  const alloue = data.allocations.reduce((s, a) => s + Number(a.montant), 0)
  const depense = data.depenses.reduce((s, d) => s + Number(d.montant), 0)
  const solde = revenuTotal - depense
  const nonAlloue = revenuTotal - alloue

  const pochesMois: PocheMois[] = poches.map((p) => {
    const budget = data.allocations.filter((a) => a.poche_id === p.id).reduce((s, a) => s + Number(a.montant), 0)
    const dep = data.depenses.filter((d) => d.poche_id === p.id).reduce((s, d) => s + Number(d.montant), 0)
    return { ...p, budget, depense: dep, reste: budget - dep }
  })

  return (
    <>
      <div className="section-title" style={{ marginTop: 6 }}>
        <h1 className="page-title" style={{ margin: 0 }}>Gestion</h1>
        <MonthSelector />
      </div>

      <ConfigBanner />

      <div className="solde-global">
        <div className="label"><IcWallet size={15} /> Solde disponible — {formatMois(mois)}</div>
        <div className="montant">{formatMontant(solde)}</div>
        <div className="breakdown">
          <div>Revenu <b>{formatMontant(revenuTotal)}</b></div>
          <div>Dépensé <b>{formatMontant(depense)}</b></div>
          <div>Non alloué <b>{formatMontant(nonAlloue)}</b></div>
        </div>
      </div>

      <div className="cta-card">
        <div className="cta-txt">
          <b>Ajouter un revenu</b>
          <span>Répartis-le entre tes poches</span>
        </div>
        <button className="btn primary" onClick={() => setShowRevenu(true)} disabled={poches.length === 0}>
          <IcPlus size={16} /> Nouveau
        </button>
      </div>

      {!loading && data.revenus.length > 0 && (
        <>
          <div className="section-title">
            <h2>Revenus du mois</h2>
          </div>
          <ul className="tx-list">
            {data.revenus.map((r) => (
              <li key={r.id} className="tx-item">
                <span className="icon entree"><IcDown size={18} /></span>
                <div className="meta">
                  <div className="libelle">{r.libelle || 'Revenu'}</div>
                  <div className="date">{formatDate(r.date_op)}</div>
                </div>
                <span className="amount entree">+{formatMontant(Number(r.montant))}</span>
                <button className="btn small" onClick={() => setRevenuEdit(r)}>
                  <IcEdit size={15} /> Modifier
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="section-title">
        <h2>Mes poches</h2>
        <button className="btn ghost small" onClick={() => setShowNew(true)}>
          <IcPlus size={15} /> Nouvelle
        </button>
      </div>

      {loading ? (
        <p className="muted">Chargement…</p>
      ) : poches.length === 0 ? (
        <div className="empty">
          Aucune poche pour l'instant.
          <br />
          Crée ta première enveloppe (Projet moto, Internet, Sorties…).
        </div>
      ) : (
        <div className="poches-grid">
          {pochesMois.map((p) => (
            <PocheCard key={p.id} poche={p} totalReste={totaux.parPoche[p.id]?.reste ?? 0} />
          ))}
        </div>
      )}

      {showNew && <NewPocheModal onClose={() => setShowNew(false)} onCreated={load} />}
      {showRevenu && (
        <RevenuModal mois={mois} poches={poches} onClose={() => setShowRevenu(false)} onCreated={load} />
      )}
      {revenuEdit && (
        <RevenuModal
          mois={revenuEdit.mois}
          poches={poches}
          revenu={revenuEdit}
          onClose={() => setRevenuEdit(null)}
          onCreated={load}
        />
      )}
    </>
  )
}
