import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import AccueilPage from './pages/AccueilPage'
import GestionPage from './pages/GestionPage'
import PocheDetailPage from './pages/PocheDetailPage'
import AuthPage from './pages/AuthPage'
import { useAuth } from './context/AuthContext'

export default function App() {
  const { user } = useAuth()

  if (!user) return <AuthPage />

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<AccueilPage />} />
        <Route path="/gestion" element={<GestionPage />} />
        <Route path="/poche/:id" element={<PocheDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
