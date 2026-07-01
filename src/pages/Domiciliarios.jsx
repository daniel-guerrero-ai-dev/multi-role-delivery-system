import { useState, useEffect } from 'react'
import { collection, onSnapshot, updateDoc, doc, serverTimestamp, addDoc } from 'firebase/firestore'
import { db, ORG_ID } from '../firebase'
import { usePendingDeliveries } from '../hooks/useOrders'

const ZONAS = [
  { key: 'panamericana', label: 'Zona Panamericana', sub: 'El Tramol, Vigía, Tucaní' },
  { key: 'mocotíes', label: 'Mocotíes', sub: 'Tobarsea, Bailadores, Santa Cruz' },
  { key: 'metropolitana', label: 'Zona Metropolitana', sub: 'Mérida ciudad' },
]

const ZONA_COLORS = {
  panamericana: '#38bdf8',
  'mocotíes': '#a78bfa',
  metropolitana: '#34d399',
}

const TG_BOT = 'catedrapaz_domi_bot'
const INVITE_TTL_MS = 48 * 60 * 60 * 1000
const WEBHOOK_APROBAR = 'https://metawarrioragency.com/webhook/catedra-domi-aprobado'

function generateToken() {
  return 'domi_' + Math.random().toString(36).slice(2, 9).toUpperCase()
}

function useDomiciliarios() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const col = collection(db, 'orgs', ORG_ID, 'domiciliarios')
    return onSnapshot(col, snap => {
      setList(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      setLoading(false)
    }, () => setLoading(false))
  }, [])
  return { list, loading }
}

const PENDING_LABELS = {
  aceptado: 'Aceptado — pendiente recoger',
  en_camino: 'En camino',
  cancelado_domi: 'Devolver kit',
}

export default function Domiciliarios() {
  const { list, loading } = useDomiciliarios()
  const { pendingDeliveries, pendingByDomi } = usePendingDeliveries()
  const [profile, setProfile] = useState(null)
  const [inviteTg, setInviteTg] = useState(null)
  const [inviteWa, setInviteWa] = useState(null)
  const [generatingTg, setGeneratingTg] = useState(false)
  const [generatingWa, setGeneratingWa] = useState(false)
  const [copied, setCopied] = useState('')

  useEffect(() => {
    if (profile) {
      const updated = list.find(d => d.id === profile.id)
      if (updated) setProfile(updated)
    }
  }, [list])

  async function generarInviteTG() {
    setGeneratingTg(true)
    try {
      const token = generateToken()
      await addDoc(collection(db, 'orgs', ORG_ID, 'domiciliario_invites'), {
        token, canal: 'telegram',
        expiry: Date.now() + INVITE_TTL_MS,
        createdAt: serverTimestamp(), usado: false,
      })
      setInviteTg({ token, link: `https://t.me/${TG_BOT}?start=${token}` })
      setInviteWa(null)
    } catch (err) {
      alert('Error generando invitación: ' + (err.message || err.code))
    } finally {
      setGeneratingTg(false)
    }
  }

  async function generarInviteWA() {
    setGeneratingWa(true)
    try {
      const token = generateToken()
      await addDoc(collection(db, 'orgs', ORG_ID, 'domiciliario_invites'), {
        token, canal: 'whatsapp',
        expiry: Date.now() + INVITE_TTL_MS,
        createdAt: serverTimestamp(), usado: false,
      })
      setInviteWa({ token, link: `https://wa.me/58XXXXXXXXX?text=${encodeURIComponent(token)}` })
      setInviteTg(null)
    } catch (err) {
      alert('Error generando invitación: ' + (err.message || err.code))
    } finally {
      setGeneratingWa(false)
    }
  }

  function copiar(text, key) {
    navigator.clipboard?.writeText(text)
    setCopied(key)
    setTimeout(() => setCopied(''), 2000)
  }

  async function toggleActivo(d) {
    await updateDoc(doc(db, 'orgs', ORG_ID, 'domiciliarios', d.id), {
      activo: !d.activo, updatedAt: serverTimestamp()
    })
    if (profile?.id === d.id) setProfile(prev => ({ ...prev, activo: !d.activo }))
  }

  const pendientes = list.filter(d => d.status === 'pendiente')
  const activos = list.filter(d => d.status !== 'pendiente')

  return (
    <div className="module-wrap">

      {/* INVITAR — ancho completo */}
      <div className="domi-invite-full">
        <div className="domi-invite-header">
          <div>
            <h2 className="module-title">Domiciliarios</h2>
            <p className="domi-invite-sub">Genera un enlace de invitación. El domiciliario llena su registro desde el bot.</p>
          </div>
          <div className="domi-invite-btns">
            <button className="btn-invite-tg" onClick={generarInviteTG} disabled={generatingTg}>
              {generatingTg ? 'Generando...' : 'Invitar por Telegram'}
            </button>
            <button className="btn-invite-wa" onClick={generarInviteWA} disabled={generatingWa}>
              {generatingWa ? 'Generando...' : 'Invitar por WhatsApp'}
            </button>
          </div>
        </div>

        {inviteTg && (
          <div className="domi-invite-box-full">
            <div className="domi-invite-box-meta">
              <p className="domi-invite-box-label">Enlace Telegram · válido 48h</p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn-ghost btn-sm" onClick={() => copiar(inviteTg.link, 'tg')}>
                  {copied === 'tg' ? 'Copiado ✓' : 'Copiar'}
                </button>
                <button className="btn-ghost btn-sm" onClick={() => setInviteTg(null)}>Cerrar</button>
              </div>
            </div>
            <code className="contact-token" style={{ fontSize: '0.85rem', display: 'block', wordBreak: 'break-all' }}>
              {inviteTg.link}
            </code>
            <a href={inviteTg.link} target="_blank" rel="noopener noreferrer"
              className="btn-tg-deep-link" style={{ width: 'fit-content', fontSize: '0.85rem', padding: '0.5rem 1.25rem' }}>
              Abrir en Telegram para probar
            </a>
          </div>
        )}

        {inviteWa && (
          <div className="domi-invite-box-full">
            <div className="domi-invite-box-meta">
              <p className="domi-invite-box-label">Enlace WhatsApp · válido 48h</p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn-ghost btn-sm" onClick={() => copiar(inviteWa.link, 'wa')}>
                  {copied === 'wa' ? 'Copiado ✓' : 'Copiar'}
                </button>
                <button className="btn-ghost btn-sm" onClick={() => setInviteWa(null)}>Cerrar</button>
              </div>
            </div>
            <code className="contact-token" style={{ fontSize: '0.85rem', display: 'block', wordBreak: 'break-all' }}>
              {inviteWa.link}
            </code>
          </div>
        )}
      </div>

      {/* LISTA + PERFIL */}
      <div className="domi-layout">

        <div className="domi-col">
          {loading && <p className="loading">Cargando...</p>}
          {!loading && list.length === 0 && (
            <p className="empty">Ningún domiciliario registrado aún.</p>
          )}

          {pendientes.length > 0 && (
            <>
              <p className="domi-section-label">Pendientes de activar</p>
              <div className="domi-card-list">
                {pendientes.map(d => (
                  <div key={d.id}
                    className={`domi-card ${profile?.id === d.id ? 'domi-selected' : ''}`}
                    onClick={() => setProfile(d)}
                  >
                    <div className="domi-header">
                      <span className="domi-name">{d.nombre} {d.apellido}</span>
                      <span className="cfg-domi-status inactive">Pendiente</span>
                    </div>
                    <div className="domi-info">
                      {d.zona && <span>{ZONAS.find(z => z.key === d.zona)?.label || d.zona}</span>}
                      {d.canal && <span>vía {d.canal}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activos.length > 0 && (
            <>
              <p className="domi-section-label">Activos</p>
              <div className="domi-card-list">
                {activos.map(d => {
                  const domiPendingCount = pendingByDomi[d.id] || 0
                  return (
                    <div key={d.id}
                      className={`domi-card ${profile?.id === d.id ? 'domi-selected' : ''} ${d.activo === false ? 'domi-inactive' : ''}`}
                      onClick={() => setProfile(d)}
                    >
                      <div className="domi-header">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span className="domi-name">{d.nombre} {d.apellido}</span>
                          {domiPendingCount > 0 && (
                            <span className="domi-pending-badge">{domiPendingCount}</span>
                          )}
                        </div>
                        {d.zona && (
                          <span className="zona-pill" style={{
                            background: (ZONA_COLORS[d.zona] || '#64748b') + '22',
                            color: ZONA_COLORS[d.zona] || '#64748b',
                            borderColor: (ZONA_COLORS[d.zona] || '#64748b') + '44',
                          }}>
                            {ZONAS.find(z => z.key === d.zona)?.label || d.zona}
                          </span>
                        )}
                      </div>
                      <div className="domi-info">
                        {d.telefono && <span>WA {d.telefono}</span>}
                        {d.telegramChatId && <span>TG vinculado</span>}
                      </div>
                      <span className={`cfg-domi-status ${d.activo === false ? 'inactive' : 'active'}`}>
                        {d.activo === false ? 'Inactivo' : 'Activo'}
                      </span>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>

        {/* PERFIL LATERAL */}
        {profile && (
          <div className="domi-panel">
            <div className="domi-panel-header">
              <h3 className="cfg-section-title">{profile.nombre} {profile.apellido}</h3>
              <button className="btn-ghost btn-sm" onClick={() => setProfile(null)}>✕</button>
            </div>
            <div className="domi-profile-view">
              {profile.zona && (
                <div className="domi-profile-zona" style={{ borderColor: ZONA_COLORS[profile.zona] || '#64748b' }}>
                  <span style={{ color: ZONA_COLORS[profile.zona] || '#94a3b8', fontWeight: 700, fontSize: '0.9rem' }}>
                    {ZONAS.find(z => z.key === profile.zona)?.label || profile.zona}
                  </span>
                  <span style={{ color: 'var(--muted)', fontSize: '0.78rem' }}>
                    {ZONAS.find(z => z.key === profile.zona)?.sub}
                  </span>
                </div>
              )}
              <div className="domi-profile-fields">
                {profile.cedula && <ProfileField label="Cédula" value={profile.cedula} />}
                {profile.telefono && <ProfileField label="WhatsApp" value={profile.telefono} />}
                {profile.telegramChatId && <ProfileField label="Telegram ID" value={profile.telegramChatId} />}
                {profile.direccion && <ProfileField label="Dirección" value={profile.direccion} />}
                {profile.canal && <ProfileField label="Registrado vía" value={profile.canal} />}
                {profile.inviteToken && <ProfileField label="Token invite" value={profile.inviteToken} />}
              </div>
              {/* PEDIDOS PENDIENTES DEL DOMI */}
              {(() => {
                const domiPending = pendingDeliveries.filter(s => s.domiciliarioId === profile.id)
                if (domiPending.length === 0) return null
                return (
                  <div className="domi-pending-panel">
                    <p className="domi-section-label">Pedidos pendientes ({domiPending.length})</p>
                    <div className="domi-pending-list">
                      {domiPending.map(s => (
                        <div key={s.id} className="domi-pending-item">
                          <span className="domi-pending-id">{s.pedidoId || '#' + s.id.slice(-4)}</span>
                          <span className={`domi-pending-status ${s.status === 'cancelado_domi' ? 'devolver' : ''}`}>
                            {PENDING_LABELS[s.status] || s.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}

              <div className="domi-profile-actions">
                {profile.status === 'pendiente' && (
                  <button className="btn-primary" onClick={async () => {
                    await updateDoc(doc(db, 'orgs', ORG_ID, 'domiciliarios', profile.id), {
                      status: 'activo', activo: true, updatedAt: serverTimestamp()
                    })
                    setProfile(prev => ({ ...prev, status: 'activo', activo: true }))
                    if (profile.telegramChatId) {
                      fetch(WEBHOOK_APROBAR, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ telegramChatId: profile.telegramChatId, nombre: profile.nombre }),
                      }).catch(() => {})
                    }
                  }}>Activar domiciliario</button>
                )}
                {profile.status !== 'pendiente' && (
                  <button
                    className={`btn-ghost ${profile.activo === false ? 'btn-green-ghost' : 'btn-red-ghost'}`}
                    onClick={() => toggleActivo(profile)}
                  >
                    {profile.activo === false ? 'Activar' : 'Desactivar'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

function ProfileField({ label, value }) {
  return (
    <div className="profile-field">
      <span className="profile-field-label">{label}</span>
      <span className="profile-field-value">{value}</span>
    </div>
  )
}
