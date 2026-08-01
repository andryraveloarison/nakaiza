import { Link } from 'react-router-dom'
import type { PocheMois } from '../types'
import { formatMontant } from '../lib/format'

// Carte d'une poche : budget/dépensé/reste du mois + solde cumulé de l'enveloppe.
export default function PocheCard({ poche, totalReste }: { poche: PocheMois; totalReste: number }) {
  const { budget, depense, reste } = poche
  const pct = budget > 0 ? Math.min(100, (depense / budget) * 100) : depense > 0 ? 100 : 0
  const depasse = depense > budget

  return (
    <Link
      to={`/poche/${poche.id}`}
      className="poche-card"
      style={{ ['--accent' as string]: poche.couleur }}
    >
      <div className="top">
        <span className="emoji">{poche.emoji}</span>
        <span className="nom">{poche.nom}</span>
      </div>

      <div className={'solde' + (reste < 0 ? ' neg' : '')}>{formatMontant(reste)}</div>
      <small className="muted">reste sur {formatMontant(budget)}</small>

      <div className="objectif">
        <div className="bar">
          <i
            style={{ width: `${pct}%`, background: depasse ? 'var(--depense)' : undefined }}
          />
        </div>
        <small className={depasse ? 'over' : 'muted'}>
          Dépensé {formatMontant(depense)}
          {depasse && ' — dépassement !'}
        </small>
      </div>

      <div className="poche-total">
        <span className="muted">Solde cumulé</span>
        <b className={totalReste < 0 ? 'neg' : ''}>{formatMontant(totalReste)}</b>
      </div>
    </Link>
  )
}
