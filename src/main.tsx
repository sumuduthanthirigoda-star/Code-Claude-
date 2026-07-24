import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AssessmentTake } from './pages/AssessmentTake.tsx'

// No router library in this app; candidate assessment links are the only
// route outside the main dashboard, so a simple path check is enough.
// netlify.toml's SPA fallback already sends every path to index.html.
const assessmentMatch = window.location.pathname.match(/^\/assessment\/([^/]+)\/?$/)

const rootElement = assessmentMatch ? (
  <AssessmentTake token={assessmentMatch[1]} />
) : (
  <App />
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>{rootElement}</StrictMode>,
)
