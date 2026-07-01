import { useState, useEffect } from 'react'
import {
  collection, onSnapshot, deleteDoc, doc,
  query, where, writeBatch, serverTimestamp, getDocs
} from 'firebase/firestore'
import { db, ORG_ID } from '../firebase'
import { useConfig, saveConfig, DEFAULT_CUOTA } from '../hooks/useConfig'
import ReauthModal from '../components/ReauthModal'
import AdminContact from '../components/AdminContact'

const ZONA_LABELS = {
  panamericana: 'Zona Panamericana',
  'mocotíes': 'Mocotíes',
  metropolitana: 'Zona Metropolitana',
}

function useDomiciliarios() {
  const [list, setList] = useState([])
  useEffect(() => {
    const col = collection(db, 'orgs', ORG_ID, 'domiciliarios')
    return onSnapshot(col, snap => setList(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [])
  return list
}

function getCurrentMonth() {
  return new Date().toISOString().slice(0, 7)
}

export default function Configuracion() {
  const { config, loading: cfgLoading } = useConfig()
  const domis = useDomiciliarios()

  // Reauth modal
  const [reauth, setReauth] = useState(null) // { label, onConfirmed }

  function withReauth(label, fn) {
    setReauth({ label, onConfirmed: () => { setReauth(null); fn() } })
  }

  // Cuota mensual
  const [cuotaVal, setCuotaVal] = useState('')
  const [cuotaSaving, setCuotaSaving] = useState(false)
  const [cuotaSaved, setCuotaSaved] = useState(false)
  const [cuotaError, setCuotaError] = useState('')

  useEffect(() => {
    if (!cfgLoading) setCuotaVal(String(config.cuotaMes ?? DEFAULT_CUOTA))
  }, [cfgLoading, config.cuotaMes])

  function handleSaveCuota(e) {
    e.preventDefault()
    const val = parseInt(cuotaVal)
    if (isNaN(val) || val < 1) return
    withReauth('Cambiar cuota mensual', () => execSaveCuota(val))
  }

  async function execSaveCuota(val) {
    setCuotaSaving(true)
    setCuotaError('')
    try {
      await saveConfig({ cuotaMes: val })
      setCuotaSaved(true)
      setTimeout(() => setCuotaSaved(false), 2500)
    } catch (err) {
      setCuotaError(err.message || 'Error al guardar.')
    } finally {
      setCuotaSaving(false)
    }
  }

  // Eliminar domiciliario
  const [deletingId, setDeletingId] = useState(null)
  async function handleDelete(d) {
    if (!confirm(`¿Eliminar permanentemente a ${d.nombre}? Esta acción no se puede deshacer.`)) return
    setDeletingId(d.id)
    await deleteDoc(doc(db, 'orgs', ORG_ID, 'domiciliarios', d.id))
    setDeletingId(null)
  }

  // Reset contador mensual
  const [resetting, setResetting] = useState(false)
  const [resetDone, setResetDone] = useState(false)
  function handleResetMes() {
    withReauth('Resetear contador mensual', execResetMes)
  }
  async function execResetMes() {
    setResetting(true)
    await saveConfig({ lastReset: serverTimestamp(), resetBy: 'manual' })
    setResetting(false)
    setResetDone(true)
    setTimeout(() => setResetDone(false), 3000)
  }

  // Sync / forzar actualización Firestore
  const [syncing, setSyncing] = useState(false)
  const [syncDone, setSyncDone] = useState(false)
  function handleSync() {
    withReauth('Sincronizar registros', execSync)
  }
  async function execSync() {
    setSyncing(true)
    const col = collection(db, 'orgs', ORG_ID, 'solicitudes')
    const snap = await getDocs(col)
    const batch = writeBatch(db)
    let count = 0
    snap.docs.forEach(d => {
      const data = d.data()
      if (!data.mes && data.createdAt) {
        const ts = data.createdAt.toDate?.() ?? new Date(data.createdAt)
        const docMes = ts.toISOString().slice(0, 7)
        batch.update(d.ref, { mes: docMes })
        count++
      }
    })
    if (count > 0) await batch.commit()
    setSyncing(false)
    setSyncDone(true)
    setTimeout(() => setSyncDone(false), 3000)
  }

  return (
    <div className="module-wrap">
      {reauth && (
        <ReauthModal
          actionLabel={reauth.label}
          onConfirmed={reauth.onConfirmed}
          onCancel={() => setReauth(null)}
        />
      )}

      {/* CUOTA MENSUAL */}
      <section className="cfg-section">
        <div className="cfg-section-header">
          <h3 className="cfg-section-title">Cuota mensual</h3>
          <p className="cfg-section-sub">Número máximo de pedidos aprobados por mes. Actualmente: <strong>{config.cuotaMes ?? DEFAULT_CUOTA}</strong></p>
        </div>
        <form onSubmit={handleSaveCuota} className="cfg-form-inline">
          <input
            type="number"
            min="1"
            max="9999"
            value={cuotaVal}
            onChange={e => setCuotaVal(e.target.value)}
            style={{ width: '120px' }}
          />
          <button type="submit" className="btn-primary" disabled={cuotaSaving}>
            {cuotaSaving ? 'Guardando...' : cuotaSaved ? 'Guardado ✓' : 'Guardar'}
          </button>
        </form>
        {cuotaError && <p style={{ color: 'var(--red)', fontSize: '0.82rem', marginTop: '0.25rem' }}>{cuotaError}</p>}
      </section>

      <div className="cfg-divider" />

      {/* CONTACTO ADMIN — para OTP */}
      <section className="cfg-section">
        <div className="cfg-section-header">
          <h3 className="cfg-section-title">Contacto del administrador</h3>
          <p className="cfg-section-sub">Número y Telegram donde se envían los códigos de verificación de acciones críticas.</p>
        </div>
        <AdminContact />
      </section>

      <div className="cfg-divider" />

      {/* DOMICILIARIOS — gestión */}
      <section className="cfg-section">
        <div className="cfg-section-header">
          <h3 className="cfg-section-title">Gestión de domiciliarios</h3>
          <p className="cfg-section-sub">Elimina registros o revisa el estado de cada domiciliario.</p>
        </div>
        {domis.length === 0 && <p className="empty" style={{ textAlign: 'left', padding: '0.5rem 0' }}>No hay domiciliarios registrados.</p>}
        <div className="cfg-domi-list">
          {domis.map(d => (
            <div key={d.id} className="cfg-domi-row">
              <div className="cfg-domi-info">
                <span className="cfg-domi-name">{d.nombre}</span>
                <span className="cfg-domi-meta">{ZONA_LABELS[d.zona] || d.zona}</span>
                {d.telegram && <span className="cfg-domi-meta">{d.telegram}</span>}
              </div>
              <div className="cfg-domi-actions">
                <span className={`cfg-domi-status ${d.activo === false ? 'inactive' : 'active'}`}>
                  {d.activo === false ? 'Inactivo' : 'Activo'}
                </span>
                <button
                  className="btn-ghost btn-sm btn-red-ghost"
                  onClick={() => handleDelete(d)}
                  disabled={deletingId === d.id}
                >
                  {deletingId === d.id ? 'Eliminando...' : 'Eliminar'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="cfg-divider" />

      {/* BASE DE DATOS */}
      <section className="cfg-section">
        <div className="cfg-section-header">
          <h3 className="cfg-section-title">Base de datos</h3>
          <p className="cfg-section-sub">Operaciones de mantenimiento sobre los datos del sistema.</p>
        </div>
        <div className="cfg-actions-col">
          <div className="cfg-action-row">
            <div>
              <p className="cfg-action-title">Sincronizar registros</p>
              <p className="cfg-action-desc">Repara solicitudes que no tienen el campo de mes asignado. Útil después de importar datos.</p>
            </div>
            <button className="btn-ghost" onClick={handleSync} disabled={syncing}>
              {syncing ? 'Sincronizando...' : syncDone ? 'Listo' : 'Sincronizar'}
            </button>
          </div>
          <div className="cfg-action-row">
            <div>
              <p className="cfg-action-title">Resetear contador mensual</p>
              <p className="cfg-action-desc">Fuerza el reinicio del contador antes del día 1 del mes. Solo usar si hay un error en el conteo.</p>
            </div>
            <button className="btn-ghost btn-red-ghost" onClick={handleResetMes} disabled={resetting}>
              {resetting ? 'Reseteando...' : resetDone ? 'Reseteado' : 'Resetear'}
            </button>
          </div>
        </div>
      </section>

    </div>
  )
}

