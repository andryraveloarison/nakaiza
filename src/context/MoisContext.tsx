import { createContext, useContext, useState, type ReactNode } from 'react'
import { moisCourant } from '../lib/format'

interface MoisCtx {
  mois: string
  setMois: (m: string) => void
}

const Ctx = createContext<MoisCtx>({ mois: moisCourant(), setMois: () => {} })

// Mois sélectionné, partagé entre les pages et persisté en localStorage.
export function MoisProvider({ children }: { children: ReactNode }) {
  const [mois, setMoisState] = useState(
    () => localStorage.getItem('nakaiza.mois') || moisCourant(),
  )
  function setMois(m: string) {
    localStorage.setItem('nakaiza.mois', m)
    setMoisState(m)
  }
  return <Ctx.Provider value={{ mois, setMois }}>{children}</Ctx.Provider>
}

export const useMois = () => useContext(Ctx)
