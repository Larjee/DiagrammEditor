import { useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Diagram } from '../api/types'

interface Props {
  diagram: Diagram
  busy: boolean
  onChange: (operation: () => Promise<Diagram | null>) => Promise<boolean>
}

export function SaveDiagram({ diagram, busy, onChange }: Props) {
  const [lastSaved, setLastSaved] = useState<Diagram | null>(null)

  function save() {
    void onChange(async () => {
      setLastSaved(null)
      const path = diagram.filePath ? null : await window.editor.chooseFileToSave()
      if (!diagram.filePath && !path) return null

      let saved: Diagram
      try {
        saved = await api.saveDiagram(path)
      } catch (cause) {
        if (!path || !(cause instanceof ApiError) || cause.status !== 409 ||
            cause.message !== `File '${path}' already exists. Confirm to overwrite it`) throw cause
        if (!await window.editor.confirm(cause.message)) return null
        saved = await api.saveDiagram(path, true)
      }
      setLastSaved(saved)
      return saved
    })
  }

  return <>
    <button type="button" disabled={busy} onClick={save}>Save</button>
    {lastSaved === diagram && <span role="status">Saved to {diagram.filePath}</span>}
  </>
}
