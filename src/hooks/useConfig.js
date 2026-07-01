import { useEffect, useState } from 'react'
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore'
import { db, ORG_ID } from '../firebase'

const CONFIG_REF = () => doc(db, 'orgs', ORG_ID, 'config', 'sistema')

export const DEFAULT_CUOTA = 186

export function useConfig() {
  const [config, setConfig] = useState({ cuotaMes: DEFAULT_CUOTA })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsub = onSnapshot(CONFIG_REF(), snap => {
      if (snap.exists()) setConfig(snap.data())
      else setConfig({ cuotaMes: DEFAULT_CUOTA })
      setLoading(false)
    }, () => setLoading(false))
    return unsub
  }, [])

  return { config, loading }
}

export async function saveConfig(updates) {
  await setDoc(CONFIG_REF(), { ...updates, updatedAt: serverTimestamp() }, { merge: true })
}
