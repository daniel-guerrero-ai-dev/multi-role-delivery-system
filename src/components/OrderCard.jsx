import { useState } from 'react'
import { collection, query, where, getDocs } from 'firebase/firestore'
import { db, ORG_ID } from '../firebase'
import { updateRequestStatus, generatePedidoId, confirmarDevolucion } from '../hooks/useOrders'

const N8N_NOTIF_DOMI    = 'https://n8n.metawarrioragency.com/webhook/ican-notif-domi'
const N8N_NOTIF_SOLICIT = 'https://n8n.metawarrioragency.com/webhook/ican-notif-solicitante'

const POP_LABELS = {
  hsh: 'HSH',
  trans: 'Mujer trans',
  bisexual: 'Bisexual',
  ts: 'Trab. sexual',
  jovenes_adolescentes: 'Jovenes',
}

// Colores por población para badge
const POP_COLORS = {
  hsh:                  { bg: 'rgba(59,130,246,.15)', color: '#60a5fa', border: 'rgba(59,130,246,.3)' },
  trans:                { bg: 'rgba(232,121,249,.15)', color: '#e879f9', border: 'rgba(232,121,249,.3)' },
  bisexual:             { bg: 'rgba(167,139,250,.15)', color: '#a78bfa', border: 'rgba(167,139,250,.3)' },
  ts:                   { bg: 'rgba(251,191,36,.15)', color: '#fbbf24', border: 'rgba(251,191,36,.3)' },
  jovenes_adolescentes: { bg: 'rgba(52,211,153,.15)', color: '#34d399', border: 'rgba(52,211,153,.3)' },
}

const STATUS_LABELS = {
  pendiente: 'Pendiente',
  aprobado: 'Aprobado',
  aceptado: 'Aceptado',
  rechazado: 'Rechazado',
  en_camino: 'En camino',
  confirmando_entrega: 'Confirmando entrega',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  cancelado_usuario: 'Cancelado por usuario',
  cancelado_domi: 'Cancelado por domiciliario',
  devuelto: 'Devuelto',
}

const STATUS_COLORS = {
  pendiente: '#f59e0b',
  aprobado: '#3b82f6',
  aceptado: '#f97316',
  rechazado: '#ef4444',
  en_camino: '#a78bfa',
  confirmando_entrega: '#f59e0b',
  entregado: '#22c55e',
  cancelado: '#ef4444',
  cancelado_usuario: '#ef4444',
  cancelado_domi: '#f97316',
  devuelto: '#64748b',
}

const ZONA_LABELS = {
  panamericana: 'Zona Panamericana',
  'mocotíes': 'Mocotíes',
  metropolitana: 'Zona Metropolitana',
}

function formatDate(ts) {
  if (!ts) return '—'
  const d = ts.toDate ? ts.toDate() : new Date(ts)
  return d.toLocaleDateString('es-VE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function notificarDomi(payload) {
  fetch(N8N_NOTIF_DOMI, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(e => console.warn('notif-domi n8n:', e))
}

function notificarSolicitante(payload) {
  fetch(N8N_NOTIF_SOLICIT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(e => console.warn('notif-solicitante n8n:', e))
}

export default function OrderCard({ order }) {
  const {
    id, status, nombre, email, whatsapp, zona,
    poblaciones, poblacion, populationKey,
    cedula, direccion, deliveryInfo,
    phone, telegramUserId,
    cantidad, canal, createdAt, domiciliarioNombre, pedidoId,
    cancelMotivo, canceladoPor, devolucionPendiente,
  } = order

  const [loading, setLoading] = useState(false)
  const [domiOptions, setDomiOptions] = useState(null)
  const [expanded, setExpanded] = useState(false)
  const [devLoading, setDevLoading] = useState(false)

  // Unifica campos: formulario LP1 vs bots WA/TG
  const contactPhone = whatsapp || phone || ''
  const contactTG    = telegramUserId || ''
  const direccionRes = direccion || deliveryInfo || ''

  // Resuelve la población — form (poblacion), bot (populationKey), legacy (poblaciones[])
  const pobKey = poblacion || populationKey || (Array.isArray(poblaciones) && poblaciones[0]) || null
  const pobLabel = pobKey ? (POP_LABELS[pobKey] || pobKey) : null
  const pobStyle = pobKey ? POP_COLORS[pobKey] : null

  async function handleAprobar() {
    setLoading(true)
    try {
      const col = collection(db, 'orgs', ORG_ID, 'domiciliarios')
      const q = query(col, where('activo', '==', true))
      const snap = await getDocs(q)
      const todos = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      const deZona = todos.filter(d => d.zona === zona)
      const otros = todos.filter(d => d.zona !== zona)
      setDomiOptions([...deZona, ...otros])
    } finally {
      setLoading(false)
    }
  }

  async function asignarDomi(domi) {
    setLoading(true)
    setDomiOptions(null)
    try {
      // Si ya tiene pedidoId (asignado al crear desde LP1) lo reutiliza; si no, genera uno nuevo
      const pid = pedidoId || await generatePedidoId()
      await updateRequestStatus(id, 'aprobado', {
        pedidoId: pid,
        domiciliarioId: domi.id,
        domiciliarioNombre: domi.nombre,
        domiciliarioTelegram: domi.telegramChatId || '',
      })
      notificarDomi({
        solicitudId: id,
        pedidoId: pid,
        nombre: nombre || '—',
        zona: zona || '—',
        cantidad: cantidad || 1,
        domiNombre: domi.nombre,
        domiTelegramId: domi.telegramChatId || domi.telegram || '',
      })
    } finally {
      setLoading(false)
    }
  }

  async function rechazar() {
    if (confirm(`¿Rechazar la solicitud de ${nombre || 'este usuario'}?`)) {
      await updateRequestStatus(id, 'rechazado')
      notificarSolicitante({
        solicitudId: id,
        pedidoId,
        nombre: nombre || '—',
        whatsapp: contactPhone || '',
        tipo: 'rechazado',
      })
    }
  }

  async function marcarAceptado() {
    await updateRequestStatus(id, 'aceptado')
  }

  async function marcarEnCamino() {
    await updateRequestStatus(id, 'en_camino')
    notificarSolicitante({
      solicitudId: id,
      pedidoId,
      nombre: nombre || '—',
      whatsapp: whatsapp || '',
      domiNombre: domiciliarioNombre || '—',
    })
  }

  async function marcarEntregado() {
    await updateRequestStatus(id, 'entregado')
    notificarSolicitante({
      solicitudId: id,
      pedidoId,
      nombre: nombre || '—',
      whatsapp: contactPhone || '',
      tipo: 'entregado',
    })
  }

  async function handleDevolucion() {
    if (!confirm(`Confirmar que ${domiciliarioNombre || 'el domiciliario'} devolvió el kit.\nEsto sumará ${cantidad || 1} condón(es) al stock.`)) return
    setDevLoading(true)
    try {
      await confirmarDevolucion(id, cantidad || 1)
    } catch (e) {
      alert('Error al confirmar devolución: ' + e.message)
    } finally {
      setDevLoading(false)
    }
  }

  const hasDetails = contactPhone || contactTG || email || direccionRes

  return (
    <div className="order-card">

      {/* HEADER: status + fecha + zona */}
      <div className="order-header">
        <span className="order-badge" style={{ background: STATUS_COLORS[status] }}>
          {STATUS_LABELS[status] || status}
        </span>
        <span className="order-date">{formatDate(createdAt)}</span>
        {zona && <span className="zona-badge">{ZONA_LABELS[zona] || zona}</span>}
      </div>

      {/* ID del pedido — siempre visible si existe */}
      {pedidoId
        ? <span className="pedido-id">{pedidoId}</span>
        : status === 'pendiente'
          ? <span className="pedido-id pedido-id-pending">ID asignado al aprobar</span>
          : null
      }

      {/* CUERPO PRINCIPAL */}
      <div className="order-body">

        {/* Nombre + población en la misma línea */}
        <div className="order-nombre-row">
          <p className="order-nombre">{nombre || '—'}</p>
          {pobLabel && (
            <span className="pob-chip" style={pobStyle
              ? { background: pobStyle.bg, color: pobStyle.color, border: `1px solid ${pobStyle.border}` }
              : {}
            }>
              {pobLabel}
            </span>
          )}
        </div>

        {/* Contacto — visible en compacto solo si NO hay datos expandibles */}
        {contactPhone && !hasDetails && (
          <span className="contact-item">WA {contactPhone}</span>
        )}

        {/* Condones */}
        <div className="order-item">
          <span>Condones</span>
          <span className="order-qty">x{cantidad || 1}</span>
        </div>

        {/* Domiciliario asignado */}
        {domiciliarioNombre && (
          <p className="domi-assigned">Domiciliario: {domiciliarioNombre}</p>
        )}

        {/* Motivo de cancelación */}
        {cancelMotivo && (
          <div className="cancel-motivo-row">
            <span className="cancel-motivo-label">
              {canceladoPor === 'domiciliario' ? 'Motivo domi:' : 'Motivo:'}
            </span>
            <span className="cancel-motivo">{cancelMotivo}</span>
          </div>
        )}

        {/* Alerta devolución pendiente */}
        {(status === 'cancelado_domi' || status === 'cancelado_usuario') && devolucionPendiente && (
          <div className="devolucion-alert">
            Kit pendiente de devolver a la fundacion
          </div>
        )}
      </div>

      {/* SECCIÓN EXPANDIBLE — datos completos */}
      {hasDetails && (
        <button
          className="order-expand-btn"
          onClick={() => setExpanded(e => !e)}
        >
          {expanded ? 'Ocultar datos' : 'Ver datos completos'}
          <svg
            width="12" height="12" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2.5"
            style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}
          >
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </button>
      )}

      {expanded && (
        <div className="order-details">
          {contactPhone && (
            <div className="order-detail-row">
              <span className="order-detail-label">WhatsApp</span>
              <span className="order-detail-val">{contactPhone}</span>
            </div>
          )}
          {contactTG && (
            <div className="order-detail-row">
              <span className="order-detail-label">Telegram ID</span>
              <span className="order-detail-val">{contactTG}</span>
            </div>
          )}
          {email && (
            <div className="order-detail-row">
              <span className="order-detail-label">Email</span>
              <span className="order-detail-val">{email}</span>
            </div>
          )}
          {canal && (
            <div className="order-detail-row">
              <span className="order-detail-label">Canal</span>
              <span className="order-detail-val">{canal}</span>
            </div>
          )}
          {direccionRes && (
            <div className="order-detail-row order-detail-row--stack">
              <span className="order-detail-label">Dirección</span>
              <span className="order-detail-val">{direccionRes}</span>
            </div>
          )}
        </div>
      )}

      {/* PICKER de domiciliarios */}
      {domiOptions !== null && (
        <div className="domi-picker">
          {domiOptions.length === 0 ? (
            <>
              <p className="domi-picker-warn">No hay domiciliarios activos. Ve a Domiciliarios para agregar uno.</p>
              <button className="btn-ghost btn-sm" onClick={() => setDomiOptions(null)}>Cerrar</button>
            </>
          ) : (
            <>
              <p className="domi-picker-label">Asignar domiciliario:</p>
              {domiOptions.map(d => (
                <button
                  key={d.id}
                  className={`btn-domi-option ${d.zona === zona ? 'domi-match' : 'domi-other'}`}
                  onClick={() => asignarDomi(d)}
                  disabled={loading}
                >
                  <span>{d.nombre} {d.apellido || ''}</span>
                  <span className="domi-zona-hint">
                    {d.zona === zona ? '✓ ' : ''}{ZONA_LABELS[d.zona] || d.zona}
                  </span>
                </button>
              ))}
              <button className="btn-ghost btn-sm" onClick={() => setDomiOptions(null)}>Cancelar</button>
            </>
          )}
        </div>
      )}

      {/* ACCIONES */}
      <div className="order-actions">
        {status === 'pendiente' && domiOptions === null && (
          <>
            <button className="btn-advance" onClick={handleAprobar} disabled={loading}>
              {loading ? 'Verificando...' : 'Aprobar'}
            </button>
            <button className="btn-cancel" onClick={rechazar} disabled={loading}>Rechazar</button>
          </>
        )}
        {status === 'aprobado' && (
          <div className="aprobado-wait">
            <span className="aprobado-wait-label">Esperando que el domiciliario acepte via Telegram</span>
            <button className="btn-ghost btn-sm" onClick={marcarAceptado}>Marcar aceptado (manual)</button>
          </div>
        )}
        {status === 'aceptado' && (
          <button className="btn-advance" onClick={marcarEnCamino}>Recogido por domiciliario</button>
        )}
        {status === 'en_camino' && (
          <button className="btn-advance btn-green" onClick={marcarEntregado}>Marcar entregado</button>
        )}
        {status === 'confirmando_entrega' && (
          <div className="aprobado-wait">
            <span className="aprobado-wait-label">Esperando confirmacion del beneficiario via WhatsApp</span>
            <button className="btn-ghost btn-sm" onClick={marcarEntregado}>Confirmar entrega (manual)</button>
          </div>
        )}
        {(status === 'cancelado_domi' || status === 'cancelado_usuario') && devolucionPendiente && (
          <button className="btn-devolucion" onClick={handleDevolucion} disabled={devLoading}>
            {devLoading ? 'Confirmando...' : 'Confirmar devolucion recibida'}
          </button>
        )}
        {(status === 'entregado' || status === 'rechazado'
          || status === 'cancelado_usuario' || status === 'cancelado'
          || (status === 'cancelado_domi' && !devolucionPendiente)
          || status === 'devuelto') && (
          <span className="order-closed">Cerrado</span>
        )}
      </div>
    </div>
  )
}
