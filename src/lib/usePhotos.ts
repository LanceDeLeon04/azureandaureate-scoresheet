import { useEffect, useState } from 'react'
import { getPhotos } from './api'
import type { Photos } from './types'

const EMPTY: Photos = { candidates: {}, judges: {} }

/**
 * Photos are heavy, so they are not part of the polled snapshots. They are fetched once and
 * re-fetched only when `sig` (a string built from each entity's photo_ver) changes.
 */
export function usePhotos(token: string, sig: string): Photos {
  const [photos, setPhotos] = useState<Photos>(EMPTY)
  useEffect(() => {
    let live = true
    getPhotos(token)
      .then((p) => live && setPhotos({ candidates: p.candidates ?? {}, judges: p.judges ?? {} }))
      .catch(() => undefined) // photos are cosmetic: never block scoring on them
    return () => {
      live = false
    }
  }, [token, sig])
  return photos
}

export const photoSig = (items: { id: string; photo_ver?: number }[]) => items.map((i) => `${i.id}:${i.photo_ver ?? 0}`).join(',')
