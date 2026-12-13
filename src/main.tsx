import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Inicio from './pages/Inicio'
import Panel from './pages/Panel'
import Tienda from './pages/Tienda'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/t/:slug" element={<Tienda />} />
        <Route path="/panel" element={<Panel />} />
        <Route path="*" element={<Inicio />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
