import { useEffect, useRef, useState } from 'react'
import { api } from '../api/client'
import { SchemaRulesPanel } from './SchemaRulesPanel'

interface Props {
  current: string | null
  busy: boolean
  error: string | null
  onClose: () => void
  onSelect: (schema: string | null, validateExisting: boolean) => Promise<boolean>
}

export function SchemaSelector({ current, busy, error, onClose, onSelect }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [schemas, setSchemas] = useState<string[]>()
  const [loadError, setLoadError] = useState<string>()
  const [selected, setSelected] = useState(current ?? '')
  const [validateExisting, setValidateExisting] = useState(true)

  useEffect(() => {
    dialog.current?.showModal()
    let active = true
    api.schemas().then(
      (values) => { if (active) setSchemas(values) },
      (cause: unknown) => { if (active) setLoadError(cause instanceof Error ? cause.message : String(cause)) }
    )
    return () => { active = false }
  }, [])

  return <dialog ref={dialog} className="editor-dialog schema-dialog" aria-labelledby="schema-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}>
    <form onSubmit={async (event) => {
      event.preventDefault()
      if (await onSelect(selected || null, Boolean(selected) && validateExisting)) onClose()
    }}>
      <header>
        <h2 id="schema-title">Select schema</h2>
        <button type="button" disabled={busy} onClick={onClose} aria-label="Close">×</button>
      </header>
      <div className="schema-fields">
        <select aria-label="Available schemas" size={5} value={selected} disabled={busy || !schemas}
          onChange={(event) => setSelected(event.target.value)}>
          <option value="">None (free mode)</option>
          {current && schemas && !schemas.includes(current) && <option value={current} disabled>{current} (unavailable)</option>}
          {schemas?.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
        <SchemaRulesPanel key={selected} name={selected} />
        <label className="schema-validation">
          <input type="checkbox" checked={Boolean(selected) && validateExisting} disabled={!selected || busy}
            onChange={(event) => setValidateExisting(event.target.checked)} />
          Validate existing diagram against the schema
        </label>
        {(error ?? loadError) && <p className="form-error" role="alert">{error ?? loadError}</p>}
      </div>
      <footer>
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" disabled={busy || !schemas}>OK</button>
      </footer>
    </form>
  </dialog>
}
