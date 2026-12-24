import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

const root = document.getElementById('root')!
const app = <StrictMode><App /></StrictMode>

// The build already holds the finished page (see vite.config.ts), so React only attaches to it
if (import.meta.env.PROD) hydrateRoot(root, app)
else createRoot(root).render(app)
