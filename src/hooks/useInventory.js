import { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db, ORG_ID } from '../firebase'

export function useInventory() {
  const [stock, setStock] = useState(null)

  useEffect(() => {
    const ref = doc(db, 'orgs', ORG_ID, 'inventario', 'condones')
    return onSnapshot(ref, snap => {
      setStock(snap.exists() ? snap.data() : { cantidad: 0 })
    })
  }, [])

  return { stock, stockCondones: stock?.cantidad ?? 0 }
}

// Cupos reales = min(stock en bodega, cuota mensual restante)
// Si no hay stock físico, no hay cupos sin importar la meta mensual
export function calcDisponibles(stockCondones, cuotaMes, entregadosMes) {
  const cuotaRestante = Math.max(0, cuotaMes - entregadosMes)
  return Math.min(stockCondones, cuotaRestante)
}
