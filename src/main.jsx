import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './life.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'

document.documentElement.dataset.theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
