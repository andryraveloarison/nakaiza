import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { fetchMembres } from '../lib/supabase'
import type { Membre } from '../types'
import { IcUser, IcUserAdd, IcClose } from '../lib/icons'

// Gestion de l'espace partagé : partager son code, rejoindre un autre compte,
// et voir les membres qui partagent la même gestion d'argent.
export default function EspaceModal({ onClose, onJoined }: { onClose: () => void; onJoined: () => void }) {
  const { user, code, rejoindre } = useAuth()
  const [membres, setMembres] = useState<Membre[]>([])
  const [codeSaisi, setCodeSaisi] = useState('')
  const [saving, setSaving] = useState(false)
  const [erreur, setErreur] = useState('')
  const [copie, setCopie] = useState(false)

  async function chargerMembres() {
    setMembres(await fetchMembres())
  }

  useEffect(() => {
    chargerMembres()
  }, [])

  async function copier() {
    try {
      await navigator.clipboard.writeText(code)
      setCopie(true)
      setTimeout(() => setCopie(false), 1500)
    } catch {
      /* clipboard indisponible : l'utilisateur copie à la main */
    }
  }

  async function rejoindreEspace() {
    const c = codeSaisi.trim()
    if (!c || saving) return
    setSaving(true)
    setErreur('')
    try {
      await rejoindre(c)
      setCodeSaisi('')
      await chargerMembres()
      onJoined()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3><IcUser size={18} /> Espace partagé</h3>

        <div className="field">
          <label>Ton code d'invitation</label>
          <div className="code-box">
            <span className="code-val">{code || '—'}</span>
            <button className="btn ghost small" onClick={copier} disabled={!code}>
              {copie ? 'Copié ✓' : 'Copier'}
            </button>
          </div>
          <p className="muted small">Partage ce code : l'autre compte le saisit pour gérer l'argent avec toi.</p>
        </div>

        <div className="field">
          <label>Rejoindre un autre compte</label>
          <div className="seg">
            <input
              value={codeSaisi}
              onChange={(e) => setCodeSaisi(e.target.value.toUpperCase())}
              placeholder="Code reçu (ex : A1B2C3)"
              onKeyDown={(e) => e.key === 'Enter' && rejoindreEspace()}
            />
            <button className="btn primary" onClick={rejoindreEspace} disabled={!codeSaisi.trim() || saving}>
              <IcUserAdd size={16} /> {saving ? '…' : 'Relier'}
            </button>
          </div>
          <p className="muted small">Tes données rejoignent alors la gestion commune.</p>
        </div>

        {erreur && <div className="reste-info over">{erreur}</div>}

        <div className="field">
          <label>Membres de l'espace ({membres.length})</label>
          <ul className="membres-list">
            {membres.map((m) => (
              <li key={m.id}>
                <span className="pastille-user">{m.nom.charAt(0).toUpperCase()}</span>
                <span className="nom">{m.nom}</span>
                {m.id === user?.id && <span className="muted small">toi</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}><IcClose size={16} /> Fermer</button>
        </div>
      </div>
    </div>
  )
}
