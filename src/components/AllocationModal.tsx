import { useState } from 'react'
import { addAllocation, reduireBudget } from '../lib/supabase'
import { formatMontant, formatMois } from '../lib/format'
import { IcEdit } from '../lib/icons'

// Modifie le budget total alloué à une poche pour le mois : on saisit le nouveau
// montant, et seul l'écart est ajouté ou retiré des allocations existantes.
export default function AllocationModal({
  pocheId,
  mois,
  budget,
  depense,
  onClose,
  onSaved,
}: {
  pocheId: string
  mois: string
  budget: number
  depense: number
  onClose: () => void
  onSaved: () => void
}) {
  const [montant, setMontant] = useState(String(budget))
  const [saving, setSaving] = useState(false)
  const [erreur, setErreur] = useState('')

  const nouveau = Number(montant)
  const ecart = Math.round((nouveau - budget) * 100) / 100
  // On ne peut pas réduire sous les dépenses déjà engagées.
  const tropBas = ecart < 0 && nouveau < depense
  const invalide = montant.trim() === '' || !Number.isFinite(nouveau) || nouveau < 0 || ecart === 0 || tropBas

  async function submit() {
    if (invalide || saving) return
    setSaving(true)
    setErreur('')
    try {
      if (ecart > 0) await addAllocation({ poche_id: pocheId, mois, montant: ecart })
      else await reduireBudget({ poche_id: pocheId, mois, montant: -ecart })
      onSaved()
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
        <h3><IcEdit size={18} /> Modifier l'allocation — {formatMois(mois)}</h3>

        <div className="field">
          <label>Budget alloué à la poche</label>
          <input
            autoFocus
            type="number"
            inputMode="numeric"
            min={0}
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
            placeholder="0"
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </div>

        <div className={'reste-info' + (tropBas ? ' over' : '')}>
          {tropBas ? (
            <>Le budget ne peut pas être inférieur aux dépenses déjà présentes ({formatMontant(depense)}).</>
          ) : (
            <>Actuel : <b>{formatMontant(budget)}</b> · Dépensé : <b>{formatMontant(depense)}</b></>
          )}
        </div>

        {erreur && <div className="reste-info over">{erreur}</div>}

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button className="btn primary" onClick={submit} disabled={invalide || saving}>
            {saving ? '…' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  )
}
