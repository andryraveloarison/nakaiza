import { useState } from 'react'
import { dbReady } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { IcWallet, IcUser, IcLock } from '../lib/icons'

// Écran de connexion / création de compte (nom + mot de passe uniquement).
export default function AuthPage() {
  const { inscrire, connecter } = useAuth()
  const [mode, setMode] = useState<'connexion' | 'inscription'>('connexion')
  const [pseudo, setPseudo] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState('')
  const [busy, setBusy] = useState(false)

  const inscription = mode === 'inscription'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (pseudo.trim().length < 2) return setErreur('Choisis un nom (2 caractères min).')
    if (motDePasse.length < 6) return setErreur('Mot de passe : 6 caractères minimum.')
    setBusy(true)
    setErreur('')
    try {
      if (inscription) await inscrire(pseudo, motDePasse)
      else await connecter(pseudo, motDePasse)
      // Le contexte met à jour l'UI (App affiche l'app une fois connecté).
    } catch (err) {
      setErreur(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo"><IcWallet size={30} /></div>
        <h1>Nakaiza</h1>
        <p className="muted">{inscription ? 'Crée ton compte' : 'Connecte-toi à ton budget'}</p>

        {!dbReady && (
          <div className="banner" style={{ marginTop: 16 }}>
            Base non configurée : renseigne <code>.env</code> puis exécute <code>sql/schema.sql</code>.
          </div>
        )}

        <form onSubmit={submit}>
          <div className="field">
            <label>Nom</label>
            <div className="input-icon">
              <IcUser size={18} />
              <input
                autoFocus
                value={pseudo}
                onChange={(e) => setPseudo(e.target.value)}
                placeholder="ton nom"
                autoCapitalize="none"
                autoComplete="username"
              />
            </div>
          </div>

          <div className="field">
            <label>Mot de passe</label>
            <div className="input-icon">
              <IcLock size={18} />
              <input
                type="password"
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                placeholder="••••••"
                autoComplete={inscription ? 'new-password' : 'current-password'}
              />
            </div>
          </div>

          {erreur && <div className="reste-info over">{erreur}</div>}

          <button className="btn primary block" type="submit" disabled={busy} style={{ marginTop: 6 }}>
            {busy ? '…' : inscription ? 'Créer le compte' : 'Se connecter'}
          </button>
        </form>

        <p className="auth-switch">
          {inscription ? 'Déjà un compte ?' : 'Pas encore de compte ?'}{' '}
          <button
            className="link-btn"
            onClick={() => {
              setErreur('')
              setMode(inscription ? 'connexion' : 'inscription')
            }}
          >
            {inscription ? 'Se connecter' : 'Créer un compte'}
          </button>
        </p>
      </div>
    </div>
  )
}
