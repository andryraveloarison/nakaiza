import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav'
import EspaceModal from './EspaceModal'
import { useAuth } from '../context/AuthContext'
import { IcWallet, IcLogout, IcUser } from '../lib/icons'

export default function Layout() {
  const { username, deconnecter } = useAuth()
  const [showEspace, setShowEspace] = useState(false)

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
        <div className="header-actions">
          <button className="icon-btn" aria-label="Espace partagé" onClick={() => setShowEspace(true)} title="Espace partagé">
            <IcUser size={20} />
          </button>
          <button className="icon-btn" aria-label="Se déconnecter" onClick={seDeconnecter} title="Se déconnecter">
            <IcLogout size={20} />
          </button>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
      <BottomNav />

      {showEspace && (
        <EspaceModal onClose={() => setShowEspace(false)} onJoined={() => window.location.reload()} />
      )}
    </>
  )
}
