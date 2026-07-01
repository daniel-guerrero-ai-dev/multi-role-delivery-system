import { useEffect, useState } from 'react'
import {
  collection, onSnapshot, query, orderBy, where,
  doc, updateDoc, getDocs, serverTimestamp, runTransaction
} from 'firebase/firestore'
import { db, ORG_ID } from '../firebase'

export function useRequests(statusFilter = null) {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const col = collection(db, 'orgs', ORG_ID, 'solicitudes')
    const q = query(col, orderBy('createdAt', 'desc'))

    const unsub = onSnapshot(q, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      setRequests(statusFilter ? docs.filter(r => r.status === statusFilter) : docs)
      setLoading(false)
    }, () => setLoading(false))

    return unsub
  }, [statusFilter])

  return { requests, loading }
}

export async function updateRequestStatus(requestId, status, extra = {}) {
  const ref = doc(db, 'orgs', ORG_ID, 'solicitudes', requestId)
  await updateDoc(ref, { status, updatedAt: serverTimestamp(), ...extra })
}

export async function generatePedidoId() {
  const configRef = doc(db, 'orgs', ORG_ID, 'config', 'sistema')
  return await runTransaction(db, async (tx) => {
    const snap = await tx.get(configRef)
    const current = snap.exists() ? (snap.data().pedidoCounter || 0) : 0
    const next = current + 1
    tx.set(configRef, { pedidoCounter: next }, { merge: true })
    return String(next).padStart(4, '0')
  })
}

export async function getDomiciliariosForZona(zona) {
  const col = collection(db, 'orgs', ORG_ID, 'domiciliarios')
  const q = query(col, where('zona', '==', zona), where('activo', '==', true))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

// Confirmar devolución de kit: status → devuelto + stock +cantidad
export async function confirmarDevolucion(solicitudId, cantidad = 1) {
  const solicRef = doc(db, 'orgs', ORG_ID, 'solicitudes', solicitudId)
  const invRef = doc(db, 'orgs', ORG_ID, 'inventario', 'condones')
  await runTransaction(db, async (tx) => {
    const invSnap = await tx.get(invRef)
    const current = invSnap.exists() ? (invSnap.data().cantidad || 0) : 0
    tx.update(solicRef, {
      status: 'devuelto',
      devolucionPendiente: false,
      devolucionConfirmada: true,
      devolucionConfirmadaAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    tx.set(invRef, { cantidad: current + cantidad }, { merge: true })
  })
}

// Hook: pedidos activos asignados a domiciliarios (aceptado, en_camino, cancelado_domi pendiente devolver)
export function usePendingDeliveries() {
  const [pendingDeliveries, setPendingDeliveries] = useState([])

  useEffect(() => {
    const col = collection(db, 'orgs', ORG_ID, 'solicitudes')
    const q = query(col, where('status', 'in', ['aceptado', 'en_camino', 'confirmando_entrega', 'cancelado_domi', 'cancelado_usuario']))
    return onSnapshot(q, snap => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      // Solo incluir cancelado_domi si el kit aún no fue devuelto
      const filtered = docs.filter(d => {
        if (d.status === 'cancelado_domi' && !d.devolucionPendiente) return false
        if (d.status === 'cancelado_usuario' && !d.devolucionPendiente) return false
        return true
      })
      setPendingDeliveries(filtered)
    })
  }, [])

  const pendingCount = pendingDeliveries.length
  const pendingByDomi = pendingDeliveries.reduce((acc, s) => {
    if (s.domiciliarioId) acc[s.domiciliarioId] = (acc[s.domiciliarioId] || 0) + 1
    return acc
  }, {})

  return { pendingDeliveries, pendingCount, pendingByDomi }
}

// Hook liviano: sólo cuenta solicitudes 'pendiente' para burbuja en nav
export function usePendingCount() {
  const [count, setCount] = useState(0)
  useEffect(() => {
    const col = collection(db, 'orgs', ORG_ID, 'solicitudes')
    const q = query(col, where('status', '==', 'pendiente'))
    return onSnapshot(q, snap => setCount(snap.size))
  }, [])
  return count
}

// Legacy aliases
export const useOrders = useRequests
export const updateOrderStatus = updateRequestStatus
