import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { Diagram } from '../api/types'
import { ComponentPalette } from './ComponentPalette'
import { ComponentSetPicker } from './ComponentSetPicker'
import { DiagramCanvas } from './DiagramCanvas'
import { SchemaSelector } from './SchemaSelector'
import { StylePanel } from './StylePanel'
import { NewDiagramDialog } from './NewDiagramDialog'
import { SaveDiagram } from './SaveDiagram'

export function MainWindow() {
  const [diagram, setDiagram] = useState<Diagram | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const pending = useRef(true)
  const [documentVersion, setDocumentVersion] = useState(0)
  const [showNew, setShowNew] = useState(false)
  const [showSchemas, setShowSchemas] = useState(false)
  const [tool, setTool] = useState<{ kind: 'block' | 'connector'; type: string } | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [keepProportions, setKeepProportions] = useState(false)
  const [previewSize, setPreviewSize] = useState<{ width: number; height: number } | null>(null)
  const [zoom, setZoom] = useState(100)

  useEffect(() => {
    let active = true
    api.diagram().then(
      (value) => { if (active) setDiagram(value) },
      (cause: unknown) => {
        if (active && !(cause instanceof ApiError && cause.status === 409)) {
          setError(message(cause))
        }
      }
    ).finally(() => {
      if (active) {
        pending.current = false
        setBusy(false)
      }
    })
    return () => { active = false }
  }, [])

  async function change(operation: () => Promise<Diagram | null | undefined>, newDocument = false) {
    if (pending.current) return false
    pending.current = true
    setBusy(true)
    setError(null)
    try {
      const value = await operation()
      if (value === undefined) return false
      setDiagram(value)
      if (newDocument) {
        setDocumentVersion((version) => version + 1)
        setSelected(null)
        setPreviewSize(null)
        setTool(null)
        setZoom(100)
      }
      return true
    } catch (cause) {
      setError(message(cause))
      return false
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function openDiagram() {
    void change(async () => {
      const path = await window.editor.chooseFileToOpen()
      return path ? api.openDiagram(path) : undefined
    }, true)
  }

  function deleteDiagram(filePath: string | null) {
    void change(async () => {
      const prompt = filePath ? `Delete this diagram and its file "${filePath}"?` : 'Delete this unsaved diagram?'
      if (!await window.editor.confirm(prompt)) return
      await api.deleteDiagram()
      return null
    }, true)
  }

  const component = diagram?.blocks.find((block) => block.id === selected)
    ?? diagram?.connectors.find((connector) => connector.id === selected)

  function edit(operation: () => Promise<unknown>) {
    return change(async () => {
      await operation()
      return api.diagram()
    })
  }

  return (
    <div className="main-window">
      <header className="toolbar">
        <button type="button" disabled={busy} onClick={() => { setError(null); setShowNew(true) }}>
          New
        </button>
        <button type="button" disabled={busy} onClick={openDiagram}>Open</button>
        {diagram && <SaveDiagram key={documentVersion} diagram={diagram} busy={busy} onChange={change} />}
        {diagram && <button type="button" disabled={busy} onClick={() => deleteDiagram(diagram.filePath)}>
          Delete diagram
        </button>}
        {diagram && <ComponentSetPicker current={diagram.componentSet} disabled={busy}
          onChange={(updated) => {
            setDiagram(updated)
            setTool(null)
          }}
        />}
        {diagram && <button type="button" disabled={busy} onClick={() => { setError(null); setShowSchemas(true) }}>
          Select schema
        </button>}
      </header>
      {error && !showSchemas && <div className="error" role="alert">
        <span>{error}</span>
        <button type="button" aria-label="Dismiss error" onClick={() => setError(null)}>×</button>
      </div>}
      <ComponentPalette diagram={diagram} tool={tool} busy={busy}
        onTool={(value) => {
          setSelected(null)
          setTool(value)
        }}
      />
      <DiagramCanvas diagram={diagram}
        key={documentVersion}
        busy={busy}
        onZoom={setZoom}
        tool={tool}
        onCancelTool={() => setTool(null)}
        selected={selected}
        onSelect={setSelected}
        keepProportions={keepProportions}
        onPreviewSize={setPreviewSize}
        onMove={(id, point) => { void edit(() => api.move(id, point.x, point.y)) }}
        onResize={(id, width, height) => { void edit(() => api.resize(id, width, height)) }}
        onAddPoint={(id, point) => { void edit(() => api.addInflectionPoint(id, point)) }}
        onMovePoint={(id, index, point) => { void edit(() => api.moveInflectionPoint(id, index, point)) }}
        onAddBlock={(type, point) => { void edit(() => api.addBlock(type, point.x, point.y)) }}
        onConnect={(type, source, target) => { void edit(() => api.addConnector(type, source, target)) }}
      />
      <StylePanel
        busy={busy}
        onApply={(id, style) => edit(() => api.changeStyle(id, style))}
        component={component}
        schema={diagram?.schema}
        previewSize={previewSize}
        keepProportions={keepProportions}
        onKeepProportions={setKeepProportions}
      />
      <footer className="status-bar">
        {diagram ? <>
          <span>Mode: {diagram.mode === 'STRICT' ? 'Strict' : 'Free'}</span>
          <span>Schema: {diagram.schema ?? 'None'}</span>
          <span>Set: {diagram.componentSet}</span>
          <span title={diagram.filePath ?? undefined}>
            {diagram.name ?? diagram.filePath?.split(/[\\/]/).pop() ?? 'Untitled diagram'}
          </span>
          <span>Zoom {zoom}%</span>
        </> : <span>{busy ? 'Loading…' : 'No diagram is open'}</span>}
      </footer>
      {showSchemas && diagram && <SchemaSelector
        current={diagram.schema} busy={busy} error={error}
        onClose={() => { setShowSchemas(false); setError(null) }}
        onSelect={(schema, validateExisting) => change(() => api.selectSchema(schema, validateExisting))}
      />}
      {showNew && <NewDiagramDialog
        busy={busy}
        error={error}
        onClose={() => { setShowNew(false); setError(null) }}
        onCreate={async (componentSet, schema) => {
          if (await change(() => api.createDiagram(componentSet, schema), true)) setShowNew(false)
        }}
      />}
    </div>
  )
}

function message(cause: unknown) {
  return cause instanceof Error ? cause.message : String(cause)
}
