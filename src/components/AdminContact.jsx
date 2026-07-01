import { useState, useEffect } from 'react'
import { doc, updateDoc, serverTimestamp, onSnapshot } from 'firebase/firestore'
import { db, ORG_ID } from '../firebase'
import ReauthModal from './ReauthModal'

const CONFIG_REF = () => doc(db, 'orgs', ORG_ID, 'config', 'sistema')
const TOKEN_TTL_MS = 10 * 60 * 1000 // 10 minutos

function generateToken() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

const TG_BOT = 'catedrapaz_admin_bot'
const WA_BOT_NUMBER = '58XXXXXXXXX' // pendiente — Asael debe proveer el número WA de la fundación
const WA_CONFIGURADO = !WA_BOT_NUMBER.includes('X')

function maskWA(num) {
  if (!num) return ''
  const s = String(num)
  return s.slice(0, 4) + ' *** ' + s.slice(-3)
}

function maskTG(id) {
  if (!id) return ''
  const s = String(id)
  return s.slice(0, 3) + '***' + s.slice(-2)
}

export default function AdminContact() {
  const [config, setConfig] = useState({})
  const [reauth, setReauth] = useState(null)

  // Escucha cambios en config (detecta cuando el bot vincula)
  useEffect(() => {
    return onSnapshot(CONFIG_REF(), snap => {
      if (snap.exists()) setConfig(snap.data())
    })
  }, [])

  // ─── WA ───────────────────────────────────────────
  const [waState, setWaState] = useState('idle') // idle | pending | done
  const [waToken, setWaToken] = useState('')

  async function startVincularWA() {
    const token = generateToken()
    setWaToken(token)
    await updateDoc(CONFIG_REF(), {
      pendingWaToken: token,
      pendingWaExpiry: Date.now() + TOKEN_TTL_MS,
    })
    setWaState('pending')
  }

  async function cancelVincularWA() {
    await updateDoc(CONFIG_REF(), { pendingWaToken: null, pendingWaExpiry: null })
    setWaState('idle')
    setWaToken('')
  }

  function desvincularWA() {
    setReauth({
      label: 'Desvincular WhatsApp del administrador',
      onConfirmed: async () => {
        await updateDoc(CONFIG_REF(), { adminWhatsapp: '', pendingWaToken: null })
        setReauth(null)
      },
    })
  }

  // Detecta cuando el bot WA vinculó el número
  useEffect(() => {
    if (waState === 'pending' && config.adminWhatsapp && !config.pendingWaToken) {
      setWaState('idle')
      setWaToken('')
    }
  }, [config.adminWhatsapp, config.pendingWaToken, waState])

  // ─── TG ───────────────────────────────────────────
  const [tgState, setTgState] = useState('idle')
  const [tgToken, setTgToken] = useState('')

  async function startVincularTG() {
    const token = generateToken()
    setTgToken(token)
    await updateDoc(CONFIG_REF(), {
      pendingTgToken: token,
      pendingTgExpiry: Date.now() + TOKEN_TTL_MS,
    })
    setTgState('pending')
  }

  async function cancelVincularTG() {
    await updateDoc(CONFIG_REF(), { pendingTgToken: null, pendingTgExpiry: null })
    setTgState('idle')
    setTgToken('')
  }

  function desvincularTG() {
    setReauth({
      label: 'Desvincular Telegram del administrador',
      onConfirmed: async () => {
        await updateDoc(CONFIG_REF(), { adminTelegramId: '', pendingTgToken: null })
        setReauth(null)
      },
    })
  }

  // Detecta cuando el bot TG vinculó el chat_id
  useEffect(() => {
    if (tgState === 'pending' && config.adminTelegramId && !config.pendingTgToken) {
      setTgState('idle')
      setTgToken('')
    }
  }, [config.adminTelegramId, config.pendingTgToken, tgState])

  return (
    <div className="admin-contact-wrap">
      {reauth && (
        <ReauthModal
          actionLabel={reauth.label}
          onConfirmed={reauth.onConfirmed}
          onCancel={() => setReauth(null)}
        />
      )}

      {/* WhatsApp */}
      <div className="contact-channel-card">
        <div className="contact-channel-header">
          <div className="contact-channel-info">
            <span className="contact-channel-name">WhatsApp</span>
            {config.adminWhatsapp
              ? <span className="contact-linked-badge">Vinculado · {maskWA(config.adminWhatsapp)}</span>
              : !WA_CONFIGURADO
                ? <span className="contact-unlinked-badge">Pendiente — número de la fundación no configurado</span>
                : <span className="contact-unlinked-badge">No vinculado</span>
            }
          </div>
          {config.adminWhatsapp
            ? <button className="btn-ghost btn-sm btn-red-ghost" onClick={desvincularWA}>Desvincular</button>
            : WA_CONFIGURADO && waState === 'idle'
              ? <button className="btn-primary" style={{ fontSize: '0.85rem', padding: '0.45rem 1rem' }} onClick={startVincularWA}>Vincular WhatsApp</button>
              : null
          }
        </div>

        {!WA_CONFIGURADO && !config.adminWhatsapp && (
          <p style={{ fontSize: '0.82rem', color: 'var(--muted)', padding: '0.5rem 0 0.25rem' }}>
            Disponible cuando Asael confirme el número WhatsApp de la fundación. Telegram ya está vinculado y es suficiente para los códigos OTP.
          </p>
        )}

        {WA_CONFIGURADO && waState === 'pending' && (
          <div className="contact-pending-box">
            <p className="contact-pending-title">Desde tu WhatsApp personal envía este mensaje al número de la fundación:</p>
            <div className="contact-token-row">
              <code className="contact-token">{waToken}</code>
              <button className="btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(waToken)}>Copiar</button>
            </div>
            <p className="contact-pending-hint">Número: <strong>{WA_BOT_NUMBER}</strong> · Válido 10 minutos</p>
            <div className="contact-pending-status">
              <span className="contact-spinner" /> Esperando confirmación del bot...
            </div>
            <button className="btn-ghost btn-sm" onClick={cancelVincularWA}>Cancelar</button>
          </div>
        )}
      </div>

      {/* Telegram */}
      <div className="contact-channel-card">
        <div className="contact-channel-header">
          <div className="contact-channel-info">
            <span className="contact-channel-name">Telegram</span>
            {config.adminTelegramId
              ? <span className="contact-linked-badge">Vinculado · ID {maskTG(config.adminTelegramId)}</span>
              : <span className="contact-unlinked-badge">No vinculado</span>
            }
          </div>
          {config.adminTelegramId
            ? <button className="btn-ghost btn-sm btn-red-ghost" onClick={desvincularTG}>Desvincular</button>
            : tgState === 'idle'
              ? <button className="btn-primary" style={{ fontSize: '0.85rem', padding: '0.45rem 1rem' }} onClick={startVincularTG}>Vincular Telegram</button>
              : null
          }
        </div>

        {tgState === 'pending' && (
          <div className="contact-pending-box">
            <p className="contact-pending-title">Un clic abre el bot con tu cuenta ya vinculada.</p>
            <a
              href={`https://t.me/${TG_BOT}?start=${tgToken}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-tg-deep-link"
            >
              Abrir en Telegram
            </a>
            <div className="contact-pending-status">
              <span className="contact-spinner" /> Esperando confirmación...
            </div>
            <button className="btn-ghost btn-sm" onClick={cancelVincularTG}>Cancelar</button>
          </div>
        )}
      </div>
    </div>
  )
}
