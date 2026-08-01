import { createContext, useContext, useState, type ReactNode } from 'react'
import {
  getUtilisateur,
  inscrire as apiInscrire,
  connecter as apiConnecter,
  deconnecter as apiDeconnecter,
  type Utilisateur,
} from '../lib/supabase'

interface AuthCtx {
  user: Utilisateur | null
  username: string
  inscrire: (nom: string, mdp: string) => Promise<void>
  connecter: (nom: string, mdp: string) => Promise<void>
  deconnecter: () => void
}

const Ctx = createContext<AuthCtx>({
  user: null,
  username: '',
  inscrire: async () => {},
  connecter: async () => {},
  deconnecter: () => {},
})

// Utilisateur courant (table users maison, persisté en localStorage).
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Utilisateur | null>(() => getUtilisateur())

  async function inscrire(nom: string, mdp: string) {
    setUser(await apiInscrire(nom, mdp))
  }
  async function connecter(nom: string, mdp: string) {
    setUser(await apiConnecter(nom, mdp))
  }
  function deconnecter() {
    apiDeconnecter()
    setUser(null)
  }

  return (
    <Ctx.Provider value={{ user, username: user?.nom ?? '', inscrire, connecter, deconnecter }}>
      {children}
    </Ctx.Provider>
  )
}

export const useAuth = () => useContext(Ctx)
