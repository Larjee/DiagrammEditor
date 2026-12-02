import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { SchemaRules } from '../api/types'

export function SchemaRulesPanel({ name }: { name: string }) {
  const [rules, setRules] = useState<SchemaRules>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (!name) return
    let active = true
    api.schemaRules(name).then(
      (value) => { if (active) setRules(value) },
      (cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : String(cause)) }
    )
    return () => { active = false }
  }, [name])

  const sizes = Object.entries(rules?.sizeLimits ?? {})
  const styles = Object.entries(rules?.allowedStyles ?? {})
  const ports = Object.entries(rules?.maxPorts ?? {}).map(([type, limit]) => `${type}: ${limit}`)

  return <section className="schema-rules" aria-label="Schema rules" aria-live="polite">
    <h3>Schema rules</h3>
    {!name && <p>Free mode has no schema restrictions.</p>}
    {error && <p className="form-error">{error}</p>}
    {name && !rules && !error && <p>Loading rules…</p>}
    {rules && <>
      <p>Allowed blocks: {rules.allowedBlockTypes.join(', ') || 'None'}</p>
      <p>Allowed connectors: {rules.allowedConnectorTypes.join(', ') || 'None'}</p>
      <p>Max ports per block: {ports.join(', ') || 'Unlimited'}</p>
      {rules.connectionRules && rules.connectionRules.length > 0 && <ul>
        {rules.connectionRules.map((rule, index) => <li key={index}>
          {rule.connectorType}: {rule.sourceBlockType} → {rule.targetBlockType}
        </li>)}
      </ul>}
      {sizes.length > 0 && <details>
        <summary>Size limits</summary>
        <ul>{sizes.map(([type, size]) => <li key={type}>{type}: {size.width} × {size.height} px</li>)}</ul>
      </details>}
      {styles.length > 0 && <details>
        <summary>Allowed styles</summary>
        {styles.map(([type, allowed]) => <div key={type}>
          <p>{type}</p>
          <ul>{allowed.map((style, index) => <li key={index}>
            {style.lineType}, {style.borderWidth} px {style.borderColor}, fill {style.backgroundColor}, {style.font} {style.fontSize} pt
          </li>)}</ul>
        </div>)}
      </details>}
    </>}
  </section>
}
