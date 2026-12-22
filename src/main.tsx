import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/shrikhand/latin-400.css'
import './ui/tokens.css'
import App from './App.tsx'
import { avviaOnline } from './online/online'
import { restoreWork } from './state/useBeat'

// prima si riprende il beat lasciato a metà, così non si vede per un attimo quello di partenza
void restoreWork().finally(() => {
  avviaOnline()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
