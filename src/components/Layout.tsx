import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav'
import { IcWallet, IcBell } from '../lib/icons'

export default function Layout() {
  return (
    <>
      <header className="app-header">
        <div className="greet">
          <div className="avatar">
            <IcWallet size={22} />
          </div>
          <div>
            <span className="hi">Bonjour 👋</span>
            <b className="who">Nakaiza</b>
          </div>
        </div>
        <button className="icon-btn" aria-label="Notifications">
          <IcBell size={20} />
        </button>
      </header>
      <main className="container">
        <Outlet />
      </main>
      <BottomNav />
    </>
  )
}
