import { dbReady } from '../lib/supabase'

// Affiché quand Supabase n'est pas configuré (comme le fallback de subLive).
export default function ConfigBanner() {
  if (dbReady) return null
  return (
    <div className="banner">
      ⚠️ Base de données non configurée. Copie <code>.env.example</code> en{' '}
      <code>.env</code>, renseigne <code>VITE_SUPABASE_URL</code> et{' '}
      <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>, puis exécute{' '}
      <code>sql/schema.sql</code> dans Supabase.
    </div>
  )
}
