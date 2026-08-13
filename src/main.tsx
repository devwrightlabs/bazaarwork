import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// Install the dev Pi SDK mock (no-op in live mode or when the real SDK / QA harness is present)
import './lib/pi-dev-mock'
import App from './App.tsx'
import { AuthProvider } from './context/AuthContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
