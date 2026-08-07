import { useState } from 'react'
import { addDepense } from '../lib/supabase'
import { formatDate } from '../lib/format'
import type { Poche } from '../types'
import { IcMinus } from '../lib/icons'

// Ajoute une dépense à une date donnée depuis le calendrier de l'accueil.
// Le mois est déduit de la date ; on choisit la poche qui la finance.
export default function DepenseJourModal({
  date,
  poches,
  onClose,
  onCreated,
}: {
  date: string // 'YYYY-MM-DD'
  poches: Poche[]
  onClose: () => void
  onCreated: () => void
}) {
  const [pocheId, setPocheId] = useState(poches[0]?.id ?? '')
  const [montant, setMontant] = useState('')
  const [libelle, setLibelle] = useState('')
  const [saving, setSaving] = useState(false)
  const [erreur, setErreur] = useState('')

  async function submit() {
    const m = Number(montant)
    if (!m || m <= 0 || !pocheId || saving) return
    setSaving(true)
    setErreur('')
    try {
      await addDepense({ poche_id: pocheId, mois: date.slice(0, 7), montant: m, libelle, date_op: date })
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
        <h3><IcMinus size={18} /> Dépense — {formatDate(date)}</h3>

        {poches.length === 0 ? (
          <div className="reste-info over">Crée d'abord une poche dans l'onglet Gestion.</div>
        ) : (
          <>
            <div className="field">
              <label>Poche</label>
              <select value={pocheId} onChange={(e) => setPocheId(e.target.value)}>
                {poches.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.emoji} {p.nom}
                  </option>
                ))}
              </select>
            </div>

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
          </>
        )}

        {erreur && <div className="reste-info over">{erreur}</div>}

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>Annuler</button>
          <button
            className="btn depense"
            onClick={submit}
            disabled={!montant || Number(montant) <= 0 || !pocheId || saving}
          >
            {saving ? '…' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  )
}
