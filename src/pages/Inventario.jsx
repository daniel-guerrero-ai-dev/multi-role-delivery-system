import { useState, useEffect } from 'react'
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore'
import { collection, query, where, getCountFromServer } from 'firebase/firestore'
import { db, ORG_ID } from '../firebase'
import { useConfig, DEFAULT_CUOTA } from '../hooks/useConfig'
import { calcDisponibles } from '../hooks/useInventory'
import ReauthModal from '../components/ReauthModal'

const ITEMS = [
  { key: 'condones', label: 'Condones', activo: true },
  { key: 'condones_f', label: 'Condones femeninos', activo: false },
  { key: 'lubricantes', label: 'Lubricantes', activo: false },
  { key: 'material_educativo', label: 'Material educativo', activo: false },
  { key: 'pruebas_vih', label: 'Pruebas rápidas VIH', activo: false },
  { key: 'jeringas', label: 'Jeringas estériles (PUDI)', activo: false },
]

function getNextReset() {
  const now = new Date()
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  return next.toLocaleDateString('es-VE', { day: '2-digit', month: 'long' })
}

function getCurrentMonth() {
  return new Date().toISOString().slice(0, 7)
}

export default function Inventario() {
  const { config } = useConfig()
  const CUOTA_MES = config.cuotaMes ?? DEFAULT_CUOTA
  const [selected, setSelected] = useState('condones')
  const [stock, setStock] = useState(null)
  const [editing, setEditing] = useState(false)
  const [newStock, setNewStock] = useState('')
  const [saving, setSaving] = useState(false)
  const [entregados, setEntregados] = useState(0)
  const [reauth, setReauth] = useState(null)

  useEffect(() => {
    const ref = doc(db, 'orgs', ORG_ID, 'inventario', 'condones')
    const unsub = onSnapshot(ref, snap => {
      setStock(snap.exists() ? snap.data() : { cantidad: 0 })
    })
    return unsub
  }, [])

  useEffect(() => {
    async function fetchCount() {
      try {
        const mes = getCurrentMonth()
        const col = collection(db, 'orgs', ORG_ID, 'solicitudes')
        const q = query(col, where('status', '==', 'entregado'), where('mes', '==', mes))
        const snap = await getCountFromServer(q)
        setEntregados(snap.data().count)
      } catch {
        setEntregados(0)
      }
    }
    fetchCount()
  }, [])

  function guardarStock(e) {
    e.preventDefault()
    const val = parseInt(newStock)
    if (isNaN(val) || val < 0) return
    setReauth({
      label: `Actualizar stock de condones a ${val} unidades`,
      onConfirmed: () => execGuardarStock(val),
    })
  }

  async function execGuardarStock(val) {
    setSaving(true)
    try {
      // setDoc con merge crea el documento si no existe, actualiza si ya existe
      await setDoc(doc(db, 'orgs', ORG_ID, 'inventario', 'condones'), {
        cantidad: val,
        updatedAt: serverTimestamp(),
      }, { merge: true })
      setEditing(false)
      setNewStock('')
    } catch (err) {
      console.error('Error guardando stock:', err)
      alert('Error al guardar el stock. Verifica tu conexión.')
    } finally {
      setSaving(false)
    }
  }

  const stockActual = stock?.cantidad ?? 0
  const disponibles = calcDisponibles(stockActual, CUOTA_MES, entregados)
  const pct = Math.min(100, Math.round((entregados / CUOTA_MES) * 100))
  const cuotaColor = pct >= 90 ? '#ef4444' : pct >= 70 ? '#f59e0b' : '#22c55e'
  const sinStock = stockActual === 0

  return (
    <div className="inv-layout">
      {reauth && (
        <ReauthModal
          actionLabel={reauth.label}
          onConfirmed={() => { reauth.onConfirmed(); setReauth(null) }}
          onCancel={() => setReauth(null)}
        />
      )}

      {/* MAIN — detalle del ítem activo */}
      <div className="inv-main">
        {selected === 'condones' ? (
          <>
            <div className="inv-stats-row">
              <div className="inv-stat">
                <span className="inv-stat-num">{stockActual}</span>
                <span className="inv-stat-label">En bodega</span>
              </div>
              <div className="inv-stat">
                <span className="inv-stat-num" style={{ color: cuotaColor }}>{entregados}</span>
                <span className="inv-stat-label">Entregados este mes</span>
              </div>
              <div className="inv-stat">
                <span className="inv-stat-num" style={{ color: disponibles === 0 ? '#ef4444' : '#22c55e' }}>
                  {disponibles}
                </span>
                <span className="inv-stat-label">Cupos disponibles</span>
              </div>
            </div>

            <div style={{ marginTop: '0.5rem' }}>
              <div className="cuota-header">
                <span className="cuota-label">Cuota mensual</span>
                <span className="cuota-num" style={{ color: cuotaColor }}>{entregados} / {CUOTA_MES}</span>
              </div>
              <div className="cuota-track" style={{ margin: '0.5rem 0 0.35rem' }}>
                <div className="cuota-fill" style={{ width: `${pct}%`, background: cuotaColor }} />
              </div>
              <p className="cuota-sub">Resetea el {getNextReset()}</p>
            </div>

            {sinStock && (
              <div className="inv-alert" style={{ borderColor: '#ef444488', color: '#fca5a5' }}>
                Sin stock en bodega. Actualiza el inventario para habilitar nuevos pedidos.
              </div>
            )}
            {!sinStock && disponibles === 0 && (
              <div className="inv-alert">
                Límite mensual alcanzado. El formulario LP1 está cerrado hasta el próximo mes.
              </div>
            )}

            <div style={{ marginTop: '1rem' }}>
              {!editing ? (
                <button className="btn-ghost btn-sm" onClick={() => { setEditing(true); setNewStock(String(stockActual)) }}>
                  Actualizar stock en bodega
                </button>
              ) : (
                <form onSubmit={guardarStock} className="inv-edit-form">
                  <input type="number" min="0" value={newStock} onChange={e => setNewStock(e.target.value)} placeholder="Nueva cantidad" />
                  <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</button>
                  <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>Cancelar</button>
                </form>
              )}
            </div>
          </>
        ) : (
          <div className="inv-locked-main">
            <span className="inv-lock-icon">🔒</span>
            <p className="inv-lock-text">Próximamente disponible</p>
            <p className="inv-lock-sub">Este ítem se activará cuando la fundación reciba la dotación correspondiente.</p>
          </div>
        )}
      </div>

      {/* SIDEBAR DERECHO — lista de ítems */}
      <aside className="inv-sidebar">
        {ITEMS.map(item => (
          <button
            key={item.key}
            className={`inv-sidebar-item ${selected === item.key ? 'selected' : ''} ${!item.activo ? 'locked' : ''}`}
            onClick={() => item.activo && setSelected(item.key)}
            disabled={!item.activo}
          >
            <div className="inv-sidebar-left">
              <span className="inv-sidebar-label">{item.label}</span>
              {/* Muestra unidades solo para ítems activos con stock conocido */}
              {item.key === 'condones' && stock !== null && (
                <span className="inv-sidebar-units">
                  {stockActual === 0
                    ? 'Sin stock'
                    : `${stockActual} uds.`}
                </span>
              )}
            </div>
            {item.activo
              ? <span className={`inv-sidebar-badge active ${item.key === 'condones' && stockActual === 0 ? 'badge-warn' : ''}`}>
                  Activo
                </span>
              : <span className="inv-sidebar-badge locked">Próximo</span>
            }
          </button>
        ))}
      </aside>

    </div>
  )
}
