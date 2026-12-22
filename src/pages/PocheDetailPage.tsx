import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { fetchPoches, fetchMois, fetchMembres, deleteDepense, deletePoche, addAllocation, reduireBudget } from '../lib/supabase'
import type { Poche, Depense, Allocation, Membre } from '../types'
import { formatMontant, formatDate, formatMois } from '../lib/format'
import { useMois } from '../context/MoisContext'
import DepenseModal from '../components/DepenseModal'
import AllocationModal from '../components/AllocationModal'
import { IcLeft, IcPlus, IcMinus, IcDown, IcUp, IcDelete, IcEdit } from '../lib/icons'

export default function PocheDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { mois } = useMois()
  const navigate = useNavigate()
  const [poche, setPoche] = useState<Poche | null>(null)
  const [depenses, setDepenses] = useState<Depense[]>([])
  const [allocations, setAllocations] = useState<Allocation[]>([])
  const [membres, setMembres] = useState<Membre[]>([])
  const [loading, setLoading] = useState(true)
  const [showDepense, setShowDepense] = useState(false)
  const [showAllocation, setShowAllocation] = useState(false)

  async function load() {
    if (!id) return
    setLoading(true)
    const [poches, data, m] = await Promise.all([fetchPoches(), fetchMois(mois), fetchMembres()])
    setPoche(poches.find((p) => p.id === id) ?? null)
    setDepenses(data.depenses.filter((d) => d.poche_id === id))
    setAllocations(data.allocations.filter((a) => a.poche_id === id))
    setMembres(m)
    setLoading(false)
  }

  const mMap = new Map(membres.map((m) => [m.id, m.nom]))
  const partage = membres.length > 1

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, mois])

  async function removeDepense(depId: string) {
    await deleteDepense(depId)
    load()
  }

  async function removePoche() {
    if (!id) return
    if (!confirm('Supprimer cette poche et toutes ses données ?')) return
    await deletePoche(id)
    navigate('/')
  }

  // Ajoute manuellement du budget à la poche pour ce mois (sans revenu global).
  async function ajouterBudget() {
    if (!id) return
    const val = prompt(`Ajouter combien de budget à cette poche pour ${formatMois(mois)} ?`)
    const m = Number(val)
    if (!m || m <= 0) return
    try {
      await addAllocation({ poche_id: id, mois, montant: m })
      load()
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    }
  }

  // Réduit le budget de la poche pour ce mois, sans passer sous les dépenses déjà engagées.
  async function reduireBudgetPoche() {
    if (!id) return
    const budgetAct = allocations.reduce((s, a) => s + Number(a.montant), 0)
    const depenseAct = depenses.reduce((s, d) => s + Number(d.montant), 0)
    const maxReductible = budgetAct - depenseAct
    if (maxReductible <= 0) {
      alert(`Aucun budget disponible à réduire : les dépenses (${formatMontant(depenseAct)}) atteignent déjà le budget.`)
      return
    }
    const val = prompt(
      `Réduire de combien le budget de cette poche pour ${formatMois(mois)} ?\nMaximum réductible : ${formatMontant(maxReductible)}`,
    )
    if (val == null) return
    const m = Number(val)
    if (!m || m <= 0) return
    if (m > maxReductible) {
      alert(
        `Impossible : le budget ne peut pas être inférieur aux dépenses déjà présentes (${formatMontant(depenseAct)}).\nMaximum réductible : ${formatMontant(maxReductible)}.`,
      )
      return
    }
    try {
      await reduireBudget({ poche_id: id, mois, montant: m })
      load()
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    }
  }

  if (loading) return <p className="muted">Chargement…</p>
  if (!poche)
    return (
      <>
        <Link to="/gestion" className="back-link"><IcLeft size={16} /> Retour</Link>
        <div className="empty">Poche introuvable.</div>
      </>
    )

  const budget = allocations.reduce((s, a) => s + Number(a.montant), 0)
  const depense = depenses.reduce((s, d) => s + Number(d.montant), 0)
  const reste = budget - depense
  const depasse = depense > budget

  return (
    <>
      <Link to="/gestion" className="back-link"><IcLeft size={16} /> Retour</Link>

      <div className="solde-global">
        <div className="label">
          <span className="pastille" style={{ background: poche.couleur }}>{poche.emoji}</span>
          {poche.nom} — {formatMois(mois)}
        </div>
        <div className="montant">{formatMontant(reste)}</div>
        <div className="breakdown">
          <div>
            Budget <b>{formatMontant(budget)}</b>
          </div>
          <div>
            Dépensé <b>{formatMontant(depense)}</b>
          </div>
        </div>
      </div>

      {depasse && (
        <div className="banner over-banner">
          ⚠️ Budget dépassé de {formatMontant(depense - budget)} ce mois-ci.
        </div>
      )}

      <div className="seg" style={{ marginBottom: 12 }}>
        <button className="btn depense" onClick={() => setShowDepense(true)}>
          <IcMinus size={16} /> Dépense
        </button>
        <button className="btn entree" onClick={ajouterBudget}>
          <IcPlus size={16} /> Allouer du budget
        </button>
      </div>

      <div className="seg" style={{ marginBottom: 24 }}>
        <button className="btn" onClick={() => setShowAllocation(true)}>
          <IcEdit size={16} /> Modifier l'allocation
        </button>
        <button className="btn ghost" onClick={reduireBudgetPoche}>
          <IcDown size={16} /> Réduire le budget
        </button>
      </div>

      <div className="section-title">
        <h2>Dépenses du mois</h2>
        <button className="btn ghost small" onClick={removePoche}>
          <IcDelete size={15} /> Supprimer
        </button>
      </div>

      {depenses.length === 0 ? (
        <div className="empty">Aucune dépense ce mois-ci.</div>
      ) : (
        <ul className="tx-list">
          {depenses.map((d) => (
            <li key={d.id} className="tx-item">
              <span className="icon depense"><IcUp size={18} /></span>
              <div className="meta">
                <div className="libelle">{d.libelle || 'Dépense'}</div>
                <div className="date">
                  {formatDate(d.date_op)}
                  {partage && d.user_id && mMap.get(d.user_id) && (
                    <span className="muted"> · par {mMap.get(d.user_id)}</span>
                  )}
                </div>
              </div>
              <span className="amount depense">−{formatMontant(Number(d.montant))}</span>
              <button className="del" onClick={() => removeDepense(d.id)} title="Supprimer">
                <IcDelete size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {showDepense && id && (
        <DepenseModal pocheId={id} mois={mois} onClose={() => setShowDepense(false)} onCreated={load} />
      )}
      {showAllocation && id && (
        <AllocationModal
          pocheId={id}
          mois={mois}
          budget={budget}
          depense={depense}
          onClose={() => setShowAllocation(false)}
          onSaved={load}
        />
      )}
    </>
  )
}
