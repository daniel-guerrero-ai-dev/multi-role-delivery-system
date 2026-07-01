import { useState, useMemo } from 'react'
import { useRequests } from '../hooks/useOrders'

const STATUS_LABELS = {
  pendiente: 'Pendiente',
  aprobado: 'Aprobado',
  aceptado: 'Aceptado',
  rechazado: 'Rechazado',
  en_camino: 'En camino',
  confirmando_entrega: 'Confirmando entrega',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  cancelado_usuario: 'Canc. usuario',
  cancelado_domi: 'Canc. domiciliario',
  devuelto: 'Devuelto',
}

const ZONA_LABELS = {
  panamericana: 'Panamericana',
  'mocotíes': 'Mocotíes',
  metropolitana: 'Metropolitana',
}

const POP_LABELS = {
  hsh: 'HSH', lgbt: 'LGBT+', trans: 'Trans', bisexual: 'Bisexual',
  ts: 'Trab. Sexual', jovenes_adolescentes: 'Jóvenes', jovenes: 'Jóvenes',
}

function formatDate(ts) {
  if (!ts) return '—'
  const d = ts.toDate ? ts.toDate() : new Date(ts)
  return d.toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function getMes(r) {
  return r.mes || r.createdAt?.toDate?.()?.toISOString?.()?.slice(0, 7) || ''
}

function exportCSV(rows) {
  const headers = ['PedidoId', 'Fecha', 'Nombre', 'WhatsApp', 'Canal', 'Zona', 'Comunidad', 'Cantidad', 'Estado', 'Domiciliario', 'Motivo', 'Devol.Pendiente']
  const lines = [headers.join(',')]
  for (const r of rows) {
    const fecha = r.createdAt?.toDate ? r.createdAt.toDate().toISOString().slice(0, 16).replace('T', ' ') : ''
    const line = [
      r.pedidoId || '',
      fecha,
      (r.nombre || '').replace(/,/g, ' '),
      r.whatsapp || r.phone || '',
      r.canal || '',
      ZONA_LABELS[r.zona] || r.zona || '',
      POP_LABELS[r.populationKey || r.poblacion] || r.populationKey || '',
      r.cantidad || '',
      STATUS_LABELS[r.status] || r.status || '',
      (r.domiciliarioNombre || '').replace(/,/g, ' '),
      (r.cancelMotivo || '').replace(/,/g, ' '),
      r.devolucionPendiente ? 'Si' : '',
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')
    lines.push(line)
  }
  const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `auditoria-catedra-paz-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function Auditoria() {
  const { requests: allRequests, loading } = useRequests(null)
  const [filterMes, setFilterMes]       = useState('')
  const [filterZona, setFilterZona]     = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterCanal, setFilterCanal]   = useState('')

  const meses = useMemo(() => {
    const set = new Set(allRequests.map(r => getMes(r)).filter(Boolean))
    return [...set].sort().reverse()
  }, [allRequests])

  const filtered = useMemo(() => allRequests.filter(r => {
    if (filterMes    && getMes(r) !== filterMes)   return false
    if (filterZona   && r.zona    !== filterZona)  return false
    if (filterStatus && r.status  !== filterStatus) return false
    if (filterCanal  && r.canal   !== filterCanal) return false
    return true
  }), [allRequests, filterMes, filterZona, filterStatus, filterCanal])

  const summary = useMemo(() => {
    const c = {}
    for (const r of filtered) c[r.status] = (c[r.status] || 0) + 1
    return Object.entries(c).sort((a, b) => b[1] - a[1])
  }, [filtered])

  const totalCondones = useMemo(
    () => filtered.filter(r => r.status === 'entregado').reduce((s, r) => s + (r.cantidad || 0), 0),
    [filtered]
  )

  return (
    <div className="module-wrap">
      <div className="module-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <h2 className="module-title">Auditoría</h2>
        <button className="btn-export" onClick={() => exportCSV(filtered)}>
          Exportar CSV ({filtered.length} registros)
        </button>
      </div>

      {/* Filtros */}
      <div className="audit-filters">
        <select value={filterMes} onChange={e => setFilterMes(e.target.value)}>
          <option value="">Todos los meses</option>
          {meses.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <select value={filterZona} onChange={e => setFilterZona(e.target.value)}>
          <option value="">Todas las zonas</option>
          <option value="metropolitana">Metropolitana</option>
          <option value="panamericana">Panamericana</option>
          <option value="mocotíes">Mocotíes</option>
        </select>
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="">Todos los estados</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={filterCanal} onChange={e => setFilterCanal(e.target.value)}>
          <option value="">Todos los canales</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="telegram">Telegram</option>
          <option value="lp1">Formulario web</option>
        </select>
      </div>

      {/* Resumen por estado */}
      <div className="audit-summary">
        {summary.map(([st, cnt]) => (
          <div key={st} className="audit-sum-chip">
            <span className="audit-sum-num">{cnt}</span>
            <span className="audit-sum-label">{STATUS_LABELS[st] || st}</span>
          </div>
        ))}
        <div className="audit-sum-chip audit-sum-total">
          <span className="audit-sum-num">{totalCondones}</span>
          <span className="audit-sum-label">Condones entregados</span>
        </div>
      </div>

      {/* Tabla */}
      {loading ? (
        <p className="loading">Cargando registros...</p>
      ) : (
        <div className="audit-table-wrap">
          <table className="audit-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Fecha</th>
                <th>Nombre</th>
                <th>Zona</th>
                <th>Comunidad</th>
                <th>Cant.</th>
                <th>Canal</th>
                <th>Estado</th>
                <th>Domiciliario</th>
                <th>Motivo cancelacion</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r => (
                <tr key={r.id}>
                  <td className="audit-id">{r.pedidoId || '—'}</td>
                  <td className="audit-date">{formatDate(r.createdAt)}</td>
                  <td>{r.nombre || '—'}</td>
                  <td>{ZONA_LABELS[r.zona] || r.zona || '—'}</td>
                  <td>{POP_LABELS[r.populationKey || r.poblacion] || r.populationKey || '—'}</td>
                  <td className="audit-center">{r.cantidad || 1}</td>
                  <td className="audit-canal">{r.canal || '—'}</td>
                  <td>
                    <span className="audit-status-chip" data-status={r.status}>
                      {STATUS_LABELS[r.status] || r.status}
                    </span>
                  </td>
                  <td>{r.domiciliarioNombre || '—'}</td>
                  <td className="audit-motivo">{r.cancelMotivo || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <p className="empty" style={{ padding: '1.5rem' }}>Sin registros para estos filtros.</p>}
        </div>
      )}
    </div>
  )
}
