import { useEffect, useState } from 'react'
import { useServices } from './useServices'

/** Object URL of a stored file, revoked when the id changes. */
export function useFileUrl(id: string | null | undefined): string | null {
  const { files } = useServices()
  const [loaded, setLoaded] = useState<{ id: string; url: string } | null>(null)
  useEffect(() => {
    if (!id) return
    let url: string | null = null
    let live = true
    void files.get(id).then((blob) => {
      if (!blob || !live) return
      url = URL.createObjectURL(blob)
      setLoaded({ id, url })
    })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [files, id])
  return loaded && loaded.id === id ? loaded.url : null
}
