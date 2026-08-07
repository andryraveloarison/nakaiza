import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  getUtilisateur,
  inscrire as apiInscrire,
  connecter as apiConnecter,
  deconnecter as apiDeconnecter,
  rejoindreEspace as apiRejoindre,
  rafraichirUtilisateur as apiRafraichir,
  type Utilisateur,
} from '../lib/supabase'

interface AuthCtx {
  user: Utilisateur | null
  username: string
  code: string
  inscrire: (nom: string, mdp: string) => Promise<void>
  connecter: (nom: string, mdp: string) => Promise<void>
  rejoindre: (code: string) => Promise<void>
  deconnecter: () => void
}

const Ctx = createContext<AuthCtx>({
  user: null,
  username: '',
  code: '',
  inscrire: async () => {},
  connecter: async () => {},
  rejoindre: async () => {},
  deconnecter: () => {},
})

// Utilisateur courant (table users maison, persisté en localStorage).
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Utilisateur | null>(() => getUtilisateur())

  // Répare les anciennes sessions (sans espace_id) au démarrage : on recharge
  // une fois pour que toutes les pages refassent leurs requêtes avec l'espace.
  useEffect(() => {
    if (user && !user.espace_id) {
      apiRafraichir().then((u) => {
        if (u) window.location.reload()
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function inscrire(nom: string, mdp: string) {
    setUser(await apiInscrire(nom, mdp))
  }
  async function connecter(nom: string, mdp: string) {
    setUser(await apiConnecter(nom, mdp))
  }
  async function rejoindre(code: string) {
    setUser(await apiRejoindre(code))
  }
  function deconnecter() {
    apiDeconnecter()
    setUser(null)
  }

  return (
    <Ctx.Provider
      value={{ user, username: user?.nom ?? '', code: user?.code ?? '', inscrire, connecter, rejoindre, deconnecter }}
    >
      {children}
    </Ctx.Provider>
  )
}

export const useAuth = () => useContext(Ctx)
