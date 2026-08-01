import { useState } from 'react'
import { createPoche } from '../lib/supabase'

const EMOJIS = ['💰', '🏍️', '🌐', '🍹', '👕', '🐖', '🏠', '🚗', '📚', '🎁', '🍔', '💊']
// Palette douce Dataven (sage, terracotta, lavande, brume, ambre, info, argile).
const COULEURS = ['#5f7a68', '#c78d73', '#a791c7', '#8ca3b8', '#a06f3c', '#6e88a5', '#b45b57']

export default function NewPocheModal({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: () => void
}) {
  const [nom, setNom] = useState('')
  const [emoji, setEmoji] = useState(EMOJIS[0])
  const [couleur, setCouleur] = useState(COULEURS[0])
  const [objectif, setObjectif] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (!nom.trim() || saving) return
    setSaving(true)
    await createPoche({
      nom,
      emoji,
      couleur,
      objectif: objectif ? Number(objectif) : null,
    })
    setSaving(false)
    onCreated()
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Nouvelle poche</h3>

        <div className="field">
          <label>Nom</label>
          <input
            autoFocus
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Ex : Projet moto"
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </div>

        <div className="field">
          <label>Icône</label>
          <div className="emoji-picker">
            {EMOJIS.map((e) => (
              <button key={e} className={e === emoji ? 'on' : ''} onClick={() => setEmoji(e)}>
                {e}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Couleur</label>
          <div className="emoji-picker">
            {COULEURS.map((c) => (
              <button
                key={c}
                className={c === couleur ? 'on' : ''}
                onClick={() => setCouleur(c)}
                style={{ background: c, width: 32, height: 32 }}
              />
            ))}
          </div>
        </div>

        <div className="field">
          <label>Objectif (optionnel)</label>
          <input
            type="number"
            inputMode="numeric"
            value={objectif}
            onChange={(e) => setObjectif(e.target.value)}
            placeholder="Ex : 3000000"
          />
        </div>

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button className="btn primary" onClick={submit} disabled={!nom.trim() || saving}>
            {saving ? '…' : 'Créer'}
          </button>
        </div>
      </div>
    </div>
  )
}
