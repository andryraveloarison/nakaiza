import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { MoisProvider } from './context/MoisContext'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MoisProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </MoisProvider>
  </React.StrictMode>,
)
