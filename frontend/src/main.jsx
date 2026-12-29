import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import RenderBoundary from './components/RenderBoundary.jsx'
import './house.css'
import './guest.css'
import './operations.css'
import './management.css'
import './desks.css'
import './motion.css'
import './casa.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RenderBoundary><App /></RenderBoundary>
  </StrictMode>,
)
