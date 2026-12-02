import { useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Diagram } from '../api/types'

interface Props {
  filePath: string | null
  onSave: (diagram: Diagram) => void
  onError: (message: string | null) => void
}

export function SaveDiagram({ filePath, onSave, onError }: Props) {
  const [busy, setBusy] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setSavedPath(null)
    onError(null)
    try {
      const path = filePath ? null : await window.editor.chooseFileToSave()
      if (!filePath && !path) return

      let saved: Diagram
      try {
        saved = await api.saveDiagram(path)
      } catch (cause) {
        if (!path || !(cause instanceof ApiError) || cause.status !== 409 ||
            cause.message !== `File '${path}' already exists. Confirm to overwrite it`) throw cause
        if (!await window.editor.confirm(cause.message)) return
        saved = await api.saveDiagram(path, true)
      }
      onSave(saved)
      setSavedPath(saved.filePath)
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button type="button" disabled={busy} onClick={save}>Save</button>
    {savedPath && savedPath === filePath && <span role="status">Saved to {savedPath}</span>}
  </>
}
