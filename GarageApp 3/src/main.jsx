import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import Snow from './Snow.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <Snow />
  </StrictMode>,
)
