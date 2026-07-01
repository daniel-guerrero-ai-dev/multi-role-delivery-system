import { useState, useRef } from 'react'
import { reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db, ORG_ID } from '../firebase'

const OTP_WEBHOOK = 'https://metawarrioragency.com/webhook/otp-catedra-admin'
const OTP_TTL_MS = 5 * 60 * 1000 // 5 minutos

function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

export default function ReauthModal({ actionLabel, onConfirmed, onCancel }) {
  const [view, setView] = useState('password') // 'password' | 'otp_sending' | 'otp_input' | 'otp_error'
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authLoading, setAuthLoading] = useState(false)

  const [otpInput, setOtpInput] = useState('')
  const [otpError, setOtpError] = useState('')
  const [otpSending, setOtpSending] = useState(false)
  const [otpChannels, setOtpChannels] = useState([]) // ['WA', 'TG']

  const otpRef = useRef({ code: '', expiry: 0 })

  const userEmail = auth.currentUser?.email || ''

  // PLAN A — contraseña
  async function handlePassword(e) {
    e.preventDefault()
    setAuthError('')
    setAuthLoading(true)
    try {
      const credential = EmailAuthProvider.credential(userEmail, password)
      await reauthenticateWithCredential(auth.currentUser, credential)
      onConfirmed()
    } catch {
      setAuthError('Contraseña incorrecta. Acceso denegado.')
    } finally {
      setAuthLoading(false)
    }
  }

  // PLAN B — OTP vía WA + TG
  async function handleSendOTP() {
    setOtpSending(true)
    setOtpError('')
    try {
      // Leer contactos del admin desde Firestore
      const cfgSnap = await getDoc(doc(db, 'orgs', ORG_ID, 'config', 'sistema'))
      const cfg = cfgSnap.exists() ? cfgSnap.data() : {}
      const adminWa = cfg.adminWhatsapp || ''
      const adminTg = cfg.adminTelegramId || ''

      if (!adminWa && !adminTg) {
        setOtpError('No hay canales de contacto configurados. Ve a Configuración > Contacto del administrador.')
        setOtpSending(false)
        return
      }

      const code = generateCode()
      otpRef.current = { code, expiry: Date.now() + OTP_TTL_MS }

      await fetch(OTP_WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, adminWhatsapp: adminWa, adminTelegramId: adminTg, actionLabel }),
      })

      const channels = []
      if (adminWa) channels.push(`WhatsApp (...${adminWa.slice(-4)})`)
      if (adminTg) channels.push('Telegram')
      setOtpChannels(channels)
      setView('otp_input')
    } catch {
      setOtpError('Error al enviar el código. Verifica tu conexión.')
    } finally {
      setOtpSending(false)
    }
  }

  // Verificar código ingresado
  function handleVerifyOTP(e) {
    e.preventDefault()
    if (Date.now() > otpRef.current.expiry) {
      setOtpError('El código expiró. Solicita uno nuevo.')
      setView('password')
      return
    }
    if (otpInput.trim() !== otpRef.current.code) {
      setOtpError('Código incorrecto. Intenta de nuevo.')
      return
    }
    onConfirmed()
  }

  return (
    <div className="reauth-overlay" onClick={onCancel}>
      <div className="reauth-modal" onClick={e => e.stopPropagation()}>

        {/* PLAN A — contraseña */}
        {view === 'password' && (
          <>
            <p className="reauth-title">Confirmar identidad</p>
            <p className="reauth-sub">
              Ingresa tu contraseña para ejecutar:<br />
              <strong>{actionLabel}</strong>
            </p>
            <form onSubmit={handlePassword} className="reauth-form">
              <input
                type="password"
                placeholder="Tu contraseña"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoFocus
                required
              />
              {authError && <p className="reauth-error">{authError}</p>}
              <div className="reauth-actions">
                <button type="submit" className="btn-primary" disabled={authLoading}>
                  {authLoading ? 'Verificando...' : 'Confirmar'}
                </button>
                <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
              </div>
            </form>
            <div className="reauth-divider" />
            <div className="reauth-planb">
              <p className="reauth-planb-label">¿No recuerdas tu contraseña?</p>
              <button
                className="btn-ghost btn-sm"
                onClick={handleSendOTP}
                disabled={otpSending}
              >
                {otpSending ? 'Enviando código...' : 'Enviarme un código de confirmación'}
              </button>
              {otpError && <p className="reauth-error">{otpError}</p>}
            </div>
          </>
        )}

        {/* PLAN B — ingreso del código */}
        {view === 'otp_input' && (
          <>
            <p className="reauth-title">Código enviado</p>
            <p className="reauth-sub">
              Enviamos un código de 6 dígitos a:<br />
              <strong style={{ color: 'var(--accent)' }}>{otpChannels.join(' y ')}</strong>
            </p>
            <p className="reauth-sub" style={{ marginTop: '-0.25rem' }}>
              Válido por 5 minutos. Ingresa el código para continuar.
            </p>
            <form onSubmit={handleVerifyOTP} className="reauth-form">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={otpInput}
                onChange={e => setOtpInput(e.target.value.replace(/\D/g, ''))}
                autoFocus
                style={{ letterSpacing: '0.3em', fontSize: '1.2rem', textAlign: 'center' }}
                required
              />
              {otpError && <p className="reauth-error">{otpError}</p>}
              <div className="reauth-actions">
                <button type="submit" className="btn-primary">Verificar</button>
                <button type="button" className="btn-ghost" onClick={() => { setView('password'); setOtpInput(''); setOtpError('') }}>
                  Volver
                </button>
              </div>
            </form>
            <div className="reauth-divider" />
            <button className="btn-ghost btn-sm" onClick={handleSendOTP} disabled={otpSending} style={{ width: 'fit-content' }}>
              {otpSending ? 'Enviando...' : 'Reenviar código'}
            </button>
          </>
        )}

      </div>
    </div>
  )
}
