import { useLocation, useNavigate } from 'react-router-dom'
import { IcHome, IcGrid } from '../lib/icons'

// Deux onglets : Accueil (tableau de bord du total) et Gestion.
export default function BottomNav() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const gestionActif = pathname.startsWith('/gestion') || pathname.startsWith('/poche')
  const accueilActif = !gestionActif

  return (
    <nav className="bottom-nav">
      <a className={accueilActif ? 'active' : ''} onClick={() => navigate('/')}>
        <IcHome size={19} />
        Accueil
      </a>
      <a className={gestionActif ? 'active' : ''} onClick={() => navigate('/gestion')}>
        <IcGrid size={19} />
        Gestion
      </a>
    </nav>
  )
}
