import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { MoisProvider } from './context/MoisContext'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <MoisProvider>
        <HashRouter>
          <App />
        </HashRouter>
      </MoisProvider>
    </AuthProvider>
  </React.StrictMode>,
)
