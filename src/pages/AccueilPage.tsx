import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchPoches, fetchTotaux } from '../lib/supabase'
import type { Poche, Totaux } from '../types'
import { formatMontant } from '../lib/format'
import HistoriqueCumule from '../components/HistoriqueCumule'
import ConfigBanner from '../components/ConfigBanner'
import { IcRight } from '../lib/icons'

// Onglet Accueil : tableau de bord du TOTAL (cumulé, tous mois).
export default function AccueilPage() {
  const navigate = useNavigate()
  const [poches, setPoches] = useState<Poche[]>([])
  const [totaux, setTotaux] = useState<Totaux>({ revenus: 0, depenses: 0, alloue: 0, solde: 0, parPoche: {} })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const [p, t] = await Promise.all([fetchPoches(), fetchTotaux()])
      setPoches(p)
      setTotaux(t)
      setLoading(false)
    })()
  }, [])

  return (
    <>
      <h1 className="page-title">Tableau de bord</h1>
      <ConfigBanner />

      <HistoriqueCumule poches={poches} totaux={totaux} />

      <div className="section-title">
        <h2>Soldes par poche</h2>
        <span className="muted" style={{ fontSize: 12 }}>cumulés</span>
      </div>

      {loading ? (
        <p className="muted">Chargement…</p>
      ) : poches.length === 0 ? (
        <div className="empty">Aucune poche. Crée-en dans l'onglet Gestion.</div>
      ) : (
        <div className="solde-list">
          {poches.map((p) => {
            const reste = totaux.parPoche[p.id]?.reste ?? 0
            return (
              <div
                key={p.id}
                className="solde-row"
                style={{ ['--accent' as string]: p.couleur }}
                onClick={() => navigate(`/poche/${p.id}`)}
                role="button"
              >
                <span className="emoji">{p.emoji}</span>
                <span className="nom">{p.nom}</span>
                <span className={'val' + (reste < 0 ? ' neg' : '')}>{formatMontant(reste)}</span>
                <span className="chev"><IcRight size={18} /></span>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
