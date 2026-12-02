import { useRef, useState } from 'react'
import { api } from '../api/client'
import type { Diagram } from '../api/types'

interface Props {
  disabled: boolean
  current: string
  onChange: (diagram: Diagram) => void
}

export function ComponentSetPicker({ current, disabled, onChange }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [sets, setSets] = useState<string[]>([])
  const [selected, setSelected] = useState(current)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function open() {
    setBusy(true)
    setError('')
    setSets([])
    setSelected(current)
    dialog.current?.showModal()
    try {
      const available = await api.componentSets()
      setSets(available)
      setSelected(available.includes(current) ? current : available[0] ?? '')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  async function apply() {
    setBusy(true)
    setError('')
    try {
      onChange(await api.selectComponentSet(selected))
      dialog.current?.close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button type="button" disabled={disabled || busy} onClick={open}>Change component set</button>
    <dialog ref={dialog} aria-label="Change component set" onCancel={(event) => {
      if (busy) event.preventDefault()
    }}>
      <label>
        Component set
        <select value={selected} disabled={busy || !sets.length} onChange={(event) => setSelected(event.target.value)}>
          {sets.map((name) => <option key={name}>{name}</option>)}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {!busy && !error && !sets.length && <p>No component sets available</p>}
      <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
      <button type="button" disabled={busy || !sets.includes(selected) || selected === current} onClick={apply}>
        Apply
      </button>
    </dialog>
  </>
}
