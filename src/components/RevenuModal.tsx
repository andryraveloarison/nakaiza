import { useEffect, useState } from 'react'
import { addRevenu, updateRevenu, fetchAllocationsRevenu } from '../lib/supabase'
import type { Poche, Revenu } from '../types'
import { formatMontant, formatMois } from '../lib/format'
import { IcPlus, IcEdit } from '../lib/icons'

// Saisie d'un revenu du mois + répartition (budget) entre les poches.
// En mode édition (prop `revenu`), le formulaire est pré-rempli et enregistre
// via updateRevenu (le mois reste celui du revenu, pas celui affiché).
export default function RevenuModal({
  mois,
  poches,
  revenu,
  onClose,
  onCreated,
}: {
  mois: string
  poches: Poche[]
  revenu?: Revenu
  onClose: () => void
  onCreated: () => void
}) {
  const edition = !!revenu
  const moisRevenu = revenu?.mois ?? mois
  const [montant, setMontant] = useState(revenu ? String(revenu.montant) : '')
  const [libelle, setLibelle] = useState(revenu?.libelle ?? '')
  const [date, setDate] = useState(revenu?.date_op ?? new Date().toISOString().slice(0, 10))
  const [parts, setParts] = useState<Record<string, string>>({})
  // Tant que la répartition n'est pas chargée, enregistrer l'effacerait.
  const [pret, setPret] = useState(!revenu)
  const [saving, setSaving] = useState(false)
  const [erreur, setErreur] = useState('')

  // En édition : charge la répartition existante du revenu pour la pré-remplir.
  useEffect(() => {
    if (!revenu) return
    fetchAllocationsRevenu(revenu.id)
      .then((allocs) => {
        const next: Record<string, string> = {}
        for (const a of allocs) next[a.poche_id] = String(Number(a.montant))
        setParts(next)
        setPret(true)
      })
      .catch((e) => setErreur(e instanceof Error ? e.message : String(e)))
  }, [revenu])

  const total = Number(montant) || 0
  const reparti = poches.reduce((s, p) => s + (Number(parts[p.id]) || 0), 0)
  const reste = total - reparti
  const trop = reparti > total

  function setPart(id: string, val: string) {
    setParts((p) => ({ ...p, [id]: val }))
  }

  // Répartit le reliquat non alloué à parts égales entre les poches.
  function repartirEgal() {
    if (!poches.length || total <= 0) return
    const part = Math.floor(total / poches.length)
    const next: Record<string, string> = {}
    poches.forEach((p, i) => {
      next[p.id] = String(i === poches.length - 1 ? total - part * (poches.length - 1) : part)
    })
    setParts(next)
  }

  async function submit() {
    if (total <= 0 || trop || saving || !pret) return
    setSaving(true)
    setErreur('')
    const repartition = poches.map((p) => ({ poche_id: p.id, montant: Number(parts[p.id]) || 0 }))
    try {
      if (revenu) {
        await updateRevenu({ id: revenu.id, mois: moisRevenu, montant: total, libelle, date_op: date, repartition })
      } else {
        await addRevenu({ mois: moisRevenu, montant: total, libelle, date_op: date, repartition })
      }
      onCreated()
      onClose()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>
          {edition ? <IcEdit size={18} /> : <IcPlus size={18} />}
          {edition ? ' Modifier le revenu' : ' Revenu'} — {formatMois(moisRevenu)}
        </h3>

        <div className="field">
          <label>Montant total reçu</label>
          <input
            autoFocus
            type="number"
            inputMode="numeric"
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
            placeholder="Ex : 1500000"
          />
        </div>

        <div className="field">
          <label>Libellé (optionnel)</label>
          <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Ex : Salaire" />
        </div>

        <div className="field">
          <label>Date</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>

        <div className="field">
          <label style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Répartition par poche (budget du mois)</span>
            <button type="button" className="link-btn" onClick={repartirEgal}>
              Répartir également
            </button>
          </label>
          <div className="repartition">
            {poches.map((p) => (
              <div className="repartition-row" key={p.id}>
                <span className="emoji">{p.emoji}</span>
                <span className="nom">{p.nom}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={parts[p.id] ?? ''}
                  onChange={(e) => setPart(p.id, e.target.value)}
                  placeholder="0"
                />
              </div>
            ))}
          </div>
        </div>

        <div className={'reste-info' + (trop ? ' over' : '')}>
          {trop ? (
            <>Réparti {formatMontant(reparti)} — dépasse le revenu de {formatMontant(-reste)}</>
          ) : (
            <>Non alloué : <b>{formatMontant(reste)}</b></>
          )}
        </div>

        {erreur && <div className="reste-info over">{erreur}</div>}

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button className="btn primary" onClick={submit} disabled={total <= 0 || trop || saving || !pret}>
            {saving ? '…' : edition ? 'Enregistrer les modifications' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  )
}
