import { useEffect, useState } from 'react'
import { fetchPoches, fetchTotaux } from '../lib/supabase'
import type { Poche, Totaux } from '../types'
import HistoriqueCumule from '../components/HistoriqueCumule'
import MonthlyCharts from '../components/MonthlyCharts'
import ConfigBanner from '../components/ConfigBanner'
import CalendrierDepenses from '../components/CalendrierDepenses'
import MonthSelector from '../components/MonthSelector'

// Onglet Accueil : tableau de bord du TOTAL + graphes par mois.
export default function AccueilPage() {
  const [poches, setPoches] = useState<Poche[]>([])
  const [totaux, setTotaux] = useState<Totaux>({ revenus: 0, depenses: 0, alloue: 0, solde: 0, parPoche: {} })

  useEffect(() => {
    ;(async () => {
      const [p, t] = await Promise.all([fetchPoches(), fetchTotaux()])
      setPoches(p)
      setTotaux(t)
    })()
  }, [])

  return (
    <>
      <h1 className="page-title">Tableau de bord</h1>
      <ConfigBanner />

      <HistoriqueCumule poches={poches} totaux={totaux} />

      <div className="section-title">
        <h2>Calendrier</h2>
        <MonthSelector />
      </div>

      <CalendrierDepenses />

      <div className="section-title">
        <h2>Par mois</h2>
        <span className="muted" style={{ fontSize: 12 }}>6 derniers mois</span>
      </div>

      <MonthlyCharts />
    </>
  )
}
