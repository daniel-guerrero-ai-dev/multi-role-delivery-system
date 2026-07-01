import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { signOut } from 'firebase/auth'
import { auth } from './firebase'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Domiciliarios from './pages/Domiciliarios'
import Inventario from './pages/Inventario'
import Configuracion from './pages/Configuracion'
import Auditoria from './pages/Auditoria'
import { usePendingCount, usePendingDeliveries } from './hooks/useOrders'
import './App.css'

export default function App() {
  const [user, setUser] = useState(undefined)
  const [page, setPage] = useState('solicitudes')
  const pendingSolicitudes = usePendingCount()
  const { pendingCount: pendingDomis } = usePendingDeliveries()

  useEffect(() => {
    return onAuthStateChanged(auth, u => setUser(u))
  }, [])

  if (user === undefined) return <div className="splash">ican</div>
  if (!user) return <Login />

  const NAV = [
    { key: 'solicitudes', label: 'Solicitudes', badge: pendingSolicitudes },
    { key: 'domiciliarios', label: 'Domiciliarios', badge: pendingDomis },
    { key: 'inventario', label: 'Inventario', badge: 0 },
    { key: 'configuracion', label: 'Configuración', badge: 0 },
    { key: 'auditoria', label: 'Auditoría', badge: 0 },
  ]

  return (
    <div className="app-shell">
      <nav className="top-nav">
        <div className="nav-logo">ican <span>/ Cátedra de la Paz</span></div>
        <div className="nav-links">
          {NAV.map(n => (
            <button
              key={n.key}
              className={`nav-btn ${page === n.key ? 'active' : ''}`}
              onClick={() => setPage(n.key)}
            >
              {n.label}
              {n.badge > 0 && <span className="nav-badge">{n.badge}</span>}
            </button>
          ))}
        </div>
        <button className="btn-logout" onClick={() => signOut(auth)}>Salir</button>
      </nav>

      <main className="app-main">
        {page === 'solicitudes' && <Dashboard />}
        {page === 'domiciliarios' && <Domiciliarios />}
        {page === 'inventario' && <Inventario />}
        {page === 'configuracion' && <Configuracion />}
        {page === 'auditoria' && <Auditoria />}
      </main>
    </div>
  )
}
