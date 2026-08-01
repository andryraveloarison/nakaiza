import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav'
import { useAuth } from '../context/AuthContext'
import { IcWallet, IcLogout } from '../lib/icons'

export default function Layout() {
  const { username, deconnecter } = useAuth()

  function seDeconnecter() {
    if (confirm('Se déconnecter ?')) deconnecter()
  }

  return (
    <>
      <header className="app-header">
        <div className="greet">
          <div className="avatar">
            <IcWallet size={22} />
          </div>
          <div>
            <span className="hi">Bonjour 👋</span>
            <b className="who">{username || 'Nakaiza'}</b>
          </div>
        </div>
        <button className="icon-btn" aria-label="Se déconnecter" onClick={seDeconnecter} title="Se déconnecter">
          <IcLogout size={20} />
        </button>
      </header>
      <main className="container">
        <Outlet />
      </main>
      <BottomNav />
    </>
  )
}
