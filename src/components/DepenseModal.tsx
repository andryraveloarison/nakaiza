import { useState } from 'react'
import { addDepense } from '../lib/supabase'
import { formatMois } from '../lib/format'
import { IcMinus } from '../lib/icons'

// Ajoute une dépense qui puise dans le budget d'une poche pour le mois.
export default function DepenseModal({
  pocheId,
  mois,
  onClose,
  onCreated,
}: {
  pocheId: string
  mois: string
  onClose: () => void
  onCreated: () => void
}) {
  const [montant, setMontant] = useState('')
  const [libelle, setLibelle] = useState('')
  // Par défaut : aujourd'hui si on est sur le mois courant, sinon le 1er du mois.
  const auj = new Date().toISOString().slice(0, 10)
  const [date, setDate] = useState(auj.startsWith(mois) ? auj : mois + '-01')
  const [saving, setSaving] = useState(false)
  const [erreur, setErreur] = useState('')

  async function submit() {
    const m = Number(montant)
    if (!m || m <= 0 || saving) return
    setSaving(true)
    setErreur('')
    try {
      await addDepense({ poche_id: pocheId, mois, montant: m, libelle, date_op: date })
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
        <h3><IcMinus size={18} /> Dépense — {formatMois(mois)}</h3>

        <div className="field">
          <label>Montant</label>
          <input
            autoFocus
            type="number"
            inputMode="numeric"
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
            placeholder="0"
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </div>

        <div className="field">
          <label>Libellé (optionnel)</label>
          <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Ex : Courses" />
        </div>

        <div className="field">
          <label>Date</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>

        {erreur && <div className="reste-info over">{erreur}</div>}

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button className="btn depense" onClick={submit} disabled={!montant || Number(montant) <= 0 || saving}>
            {saving ? '…' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  )
}
