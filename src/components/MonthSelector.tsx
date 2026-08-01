import { useMois } from '../context/MoisContext'
import { decalerMois, formatMois, moisCourant } from '../lib/format'
import { IcLeft, IcRight, IcCalendar } from '../lib/icons'

// Navigation ◀ Mois ▶ (revient au mois courant en cliquant sur le libellé).
export default function MonthSelector() {
  const { mois, setMois } = useMois()
  return (
    <div className="month-selector">
      <button className="btn ghost small" onClick={() => setMois(decalerMois(mois, -1))} aria-label="Mois précédent">
        <IcLeft size={18} />
      </button>
      <button className="month-label" onClick={() => setMois(moisCourant())} title="Revenir au mois courant">
        <IcCalendar size={15} /> {formatMois(mois)}
      </button>
      <button className="btn ghost small" onClick={() => setMois(decalerMois(mois, 1))} aria-label="Mois suivant">
        <IcRight size={18} />
      </button>
    </div>
  )
}
