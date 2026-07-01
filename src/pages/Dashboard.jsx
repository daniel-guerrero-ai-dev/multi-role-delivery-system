import { useState } from 'react'
import { useRequests } from '../hooks/useOrders'
import { useConfig, DEFAULT_CUOTA } from '../hooks/useConfig'
import { useInventory, calcDisponibles } from '../hooks/useInventory'
import OrderCard from '../components/OrderCard'

const TABS = [
  { key: null, label: 'Todas' },
  { key: 'pendiente', label: 'Pendientes' },
  { key: 'aprobado', label: 'Aprobadas' },
  { key: 'aceptado', label: 'Aceptadas' },
  { key: 'en_camino', label: 'En camino' },
  { key: 'entregado', label: 'Entregadas' },
  { key: 'sin_entrega', label: 'Sin entrega' },
  { key: 'devolucion', label: 'Devol. pendiente' },
]

const SIN_ENTREGA_STATUSES = ['rechazado', 'cancelado', 'cancelado_usuario', 'cancelado_domi', 'devuelto']

function getCurrentMonth() {
  return new Date().toISOString().slice(0, 7)
}

export default function Dashboard() {
  const [tab, setTab] = useState(null)
  const isAggregateTab = tab === null || tab === 'sin_entrega' || tab === 'en_camino' || tab === 'devolucion'
  const { requests: rawRequests, loading: filterLoading } = useRequests(isAggregateTab ? null : tab)
  const { requests: allRequests, loading: allLoading } = useRequests(null)
  const loading = isAggregateTab ? allLoading : filterLoading
  const { config } = useConfig()
  const { stockCondones } = useInventory()
  const CUOTA_MES = config.cuotaMes ?? DEFAULT_CUOTA

  const thisMonth = getCurrentMonth()
  const monthCount = allRequests.filter(r => {
    const mes = r.mes || r.createdAt?.toDate?.()?.toISOString?.()?.slice(0, 7)
    if (mes !== thisMonth) return false
    if (['aprobado', 'aceptado', 'en_camino', 'confirmando_entrega', 'entregado'].includes(r.status)) return true
    // cancelados con condones aún fuera — cuentan hasta confirmar devolución
    if (['cancelado_domi', 'cancelado_usuario'].includes(r.status) && r.devolucionPendiente === true) return true
    return false
  }).length

  const requests =
    tab === null ? allRequests :
    tab === 'sin_entrega' ? allRequests.filter(r => SIN_ENTREGA_STATUSES.includes(r.status)) :
    tab === 'en_camino' ? allRequests.filter(r => r.status === 'en_camino' || r.status === 'confirmando_entrega') :
    tab === 'devolucion' ? allRequests.filter(r => r.devolucionPendiente === true) :
    rawRequests

  const devolucionCount = allRequests.filter(r => r.devolucionPendiente === true).length
  const disponibles = calcDisponibles(stockCondones, CUOTA_MES, monthCount)
  const pct = Math.min(100, Math.round((monthCount / CUOTA_MES) * 100))
  const cuotaColor = pct >= 90 ? '#ef4444' : pct >= 70 ? '#f59e0b' : '#22c55e'

  const counts = {
    pendiente: allRequests.filter(r => r.status === 'pendiente').length,
    aprobado: allRequests.filter(r => r.status === 'aprobado').length,
    aceptado: allRequests.filter(r => r.status === 'aceptado').length,
    en_camino: allRequests.filter(r => r.status === 'en_camino' || r.status === 'confirmando_entrega').length,
    entregado: allRequests.filter(r => r.status === 'entregado').length,
    sin_entrega: allRequests.filter(r => SIN_ENTREGA_STATUSES.includes(r.status)).length,
  }


  return (
    <div className="module-wrap">
      <div className="module-header">
        <h2 className="module-title">Solicitudes</h2>
      </div>

      <div className="dash-stats">
        <div className="stat-card">
          <span className="stat-num" style={{ color: '#f59e0b' }}>{counts.pendiente}</span>
          <span className="stat-label">Pendientes</span>
        </div>
        <div className="stat-card">
          <span className="stat-num" style={{ color: '#3b82f6' }}>{counts.aprobado}</span>
          <span className="stat-label">Aprobadas</span>
        </div>
        <div className="stat-card">
          <span className="stat-num" style={{ color: '#f97316' }}>{counts.aceptado}</span>
          <span className="stat-label">Aceptadas</span>
        </div>
        <div className="stat-card">
          <span className="stat-num" style={{ color: '#a78bfa' }}>{counts.en_camino}</span>
          <span className="stat-label">En camino</span>
        </div>
        <div className="stat-card">
          <span className="stat-num" style={{ color: '#22c55e' }}>{counts.entregado}</span>
          <span className="stat-label">Entregadas</span>
        </div>
      </div>

      <div className="cuota-bar-wrap">
        <div className="cuota-header">
          <span className="cuota-label">Cuota mensual</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {devolucionCount > 0 && (
              <button className="devol-chip" onClick={() => setTab('devolucion')}>
                ↩ {devolucionCount} pendiente{devolucionCount !== 1 ? 's' : ''} de devolucion
              </button>
            )}
            <span className="cuota-num" style={{ color: cuotaColor }}>{monthCount} / {CUOTA_MES}</span>
          </div>
        </div>
        <div className="cuota-track">
          <div className="cuota-fill" style={{ width: `${pct}%`, background: cuotaColor }} />
        </div>
        <p className="cuota-sub">
          {stockCondones === 0
            ? 'Sin stock en bodega — actualiza el inventario'
            : `${disponibles} cupos disponibles este mes`}
        </p>
      </div>

      <div className="dash-tabs">
        {TABS.map(t => {
          const badge = t.key === 'pendiente' ? counts.pendiente
                      : t.key === 'sin_entrega' ? counts.sin_entrega
                      : t.key === 'devolucion' ? devolucionCount
                      : 0
          return (
            <button
              key={String(t.key)}
              className={`tab-btn ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
              {badge > 0 && (
                <span className="tab-count" style={t.key !== 'pendiente' ? { background: 'var(--red)' } : {}}>
                  {badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="orders-grid">
        {loading && <p className="loading">Cargando solicitudes...</p>}
        {!loading && requests.length === 0 && (
          <p className="empty">No hay solicitudes en esta categoría.</p>
        )}
        {requests.map(r => (
          <OrderCard key={r.id} order={r} />
        ))}
      </div>
    </div>
  )
}
