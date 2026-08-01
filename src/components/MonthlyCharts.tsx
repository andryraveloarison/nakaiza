import { useEffect, useState } from 'react'
import { fetchHistorique } from '../lib/supabase'
import { decalerMois, moisCourant, formatCompact } from '../lib/format'
import { IcRight } from '../lib/icons'

interface Pt {
  mois: string
  label: string
  revenus: number
  depenses: number
  solde: number
}

function moisCourt(m: string): string {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '').slice(0, 3)
}

// Deux graphes « par mois » (6 derniers mois) : barres de dépenses + courbe de solde.
export default function MonthlyCharts() {
  const [pts, setPts] = useState<Pt[]>([])

  useEffect(() => {
    ;(async () => {
      const { revenus, depenses } = await fetchHistorique()
      const rev: Record<string, number> = {}
      const dep: Record<string, number> = {}
      for (const r of revenus) rev[r.mois] = (rev[r.mois] || 0) + Number(r.montant)
      for (const d of depenses) dep[d.mois] = (dep[d.mois] || 0) + Number(d.montant)
      const out: Pt[] = []
      for (let i = 5; i >= 0; i--) {
        const m = decalerMois(moisCourant(), -i)
        const rr = rev[m] || 0
        const dd = dep[m] || 0
        out.push({ mois: m, label: moisCourt(m), revenus: rr, depenses: dd, solde: rr - dd })
      }
      setPts(out)
    })()
  }, [])

  const dernier = pts[pts.length - 1]

  return (
    <div className="mini-cards">
      <BarCard pts={pts} />
      <LineCard pts={pts} dernier={dernier} />
    </div>
  )
}

// ── Carte 1 : barres des dépenses par mois ──────────────────────────────────
function BarCard({ pts }: { pts: Pt[] }) {
  const max = Math.max(1, ...pts.map((p) => p.depenses))
  const n = Math.max(1, pts.length)
  const gap = 7
  const bw = (200 - gap * (n - 1)) / n
  const total = pts.reduce((s, p) => s + p.depenses, 0)

  return (
    <div className="mini-card">
      <div className="head">
        <div>
          <b>Dépenses</b>
          <span>6 derniers mois</span>
        </div>
        <IcRight size={16} className="chev" />
      </div>
      <div className="mini-stat">{formatCompact(total)}</div>
      <svg viewBox="0 0 200 96" className="mini-chart" preserveAspectRatio="none">
        {pts.map((p, i) => {
          const h = (p.depenses / max) * 66
          const x = i * (bw + gap)
          const last = i === pts.length - 1
          return (
            <g key={p.mois}>
              <rect
                x={x}
                y={72 - h}
                width={bw}
                height={Math.max(2, h)}
                rx={3}
                fill={last ? 'var(--primary)' : 'var(--primary-soft)'}
              />
              <text x={x + bw / 2} y={90} textAnchor="middle" className="mini-x">
                {p.label}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// ── Carte 2 : courbe du solde par mois + point mis en évidence ──────────────
function LineCard({ pts, dernier }: { pts: Pt[]; dernier?: Pt }) {
  const n = pts.length
  const vals = pts.map((p) => p.solde)
  const min = Math.min(0, ...vals)
  const max = Math.max(1, ...vals)
  const span = max - min || 1
  const W = 200
  const y = (v: number) => 62 - ((v - min) / span) * 52 + 6
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W)

  const coords = pts.map((p, i) => ({ x: x(i), y: y(p.solde) }))
  const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')
  const area = `${line} L ${W} 74 L 0 74 Z`
  const last = coords[coords.length - 1]

  return (
    <div className="mini-card">
      <div className="head">
        <div>
          <b>Solde</b>
          <span>par mois</span>
        </div>
        <IcRight size={16} className="chev" />
      </div>
      <div className="mini-stat">{dernier ? formatCompact(dernier.solde) : '—'}</div>
      <svg viewBox="0 0 200 96" className="mini-chart" preserveAspectRatio="none">
        <path d={area} fill="var(--primary-soft)" opacity="0.6" />
        <path d={line} fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {last && (
          <>
            <circle cx={last.x} cy={last.y} r="3.5" fill="var(--primary)" stroke="#fff" strokeWidth="1.5" />
            {pts.map((p, i) => (
              <text key={p.mois} x={x(i)} y={90} textAnchor="middle" className="mini-x">
                {p.label}
              </text>
            ))}
          </>
        )}
      </svg>
    </div>
  )
}
