import {
  Background, ConnectionMode, Controls, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow, ViewportPortal,
} from '@xyflow/react'
import {
  useMemo,
  useRef,
  useEffect,
  useState,
  type PointerEvent,
} from 'react'
import type {
  Diagram,
  Block,
  Connector,
  Point,
  PortRef,
} from '../api/types'
import { DiagramBlock, type BlockNode, type ResizeDirection } from './DiagramBlock'
import { DEFAULT_PORTS, handleId, portAnchor, portKey } from '../../../shared/ports'
import { useConnectorRoutes } from './useConnectorRoutes'
import { DiagramConnector, type ConnectorEdge } from './DiagramConnector'
import { usePointerDrag } from './usePointerDrag'

const nodeTypes = { block: DiagramBlock }
const edgeTypes = { connector: DiagramConnector }

interface Props {
  diagram: Diagram | null
  busy: boolean
  onZoom: (percent: number) => void
  tool: { kind: 'block' | 'connector'; type: string } | null
  selected: string | null
  onSelect: (id: string | null) => void
  keepProportions: boolean
  onPreviewSize: (size: { width: number; height: number } | null) => void
  onMove: (id: string, point: Point) => void
  onResize: (id: string, width: number, height: number) => void
  onAddPoint: (id: string, point: Point) => void
  onMovePoint: (id: string, index: number, point: Point) => void
  onCancelTool: () => void
  onAddBlock: (type: string, point: Point) => void
  onConnect: (type: string, source: PortRef, target: PortRef) => void
}

export function DiagramCanvas(props: Props) {
  if (!props.diagram) return <main className="canvas empty">No diagram is open</main>

  return <ReactFlowProvider>
    <Canvas {...props} diagram={props.diagram} />
  </ReactFlowProvider>
}

function Canvas({
  diagram,
  busy,
  onZoom,
  tool, onCancelTool,
  onAddBlock, onConnect,
  onAddPoint, onMovePoint,
  selected, onSelect,
  keepProportions, onPreviewSize, onResize, onMove,
}: Props & { diagram: Diagram }) {
  const fitOnOpen = useRef(diagram.blocks.length > 0)
  const { screenToFlowPosition } = useReactFlow()
  const beginDrag = usePointerDrag()
  const [pointPreview, setPointPreview] = useState<{ id: string; index: number; point: Point }>()
  const [pathMenu, setPathMenu] = useState<{ id: string; screen: Point; point: Point }>()
  const [blockPreview, setBlockPreview] = useState<Block>()
  const [source, setSource] = useState<PortRef>()
  const [wire, setWire] = useState<{ source: PortRef; point: Point }>()

  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      setPathMenu(undefined)
      if (tool) onCancelTool()
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [tool, onCancelTool])

  useEffect(() => {
    setSource(undefined)
    setPathMenu(undefined)
  }, [tool])

  function flowPoint(event: { clientX: number; clientY: number }) {
    return screenToFlowPosition({ x: event.clientX, y: event.clientY })
  }

  function startMove(event: PointerEvent<HTMLDivElement>, block: Block) {
    if (event.button !== 0) return
    selectComponent(block.id)
    const start = flowPoint(event)
    const position = (next: globalThis.PointerEvent) => {
      const point = flowPoint(next)
      return { x: block.x + point.x - start.x, y: block.y + point.y - start.y }
    }
    beginDrag(event, (next) => setBlockPreview({ ...block, ...position(next) }), (next, moved) => {
      if (moved) onMove(block.id, position(next))
    }, () => setBlockPreview(undefined))
  }

  function startResize(event: PointerEvent<HTMLButtonElement>, block: Block, direction: ResizeDirection) {
    if (busy) return
    const start = flowPoint(event)
    const size = (next: globalThis.PointerEvent) => {
      const point = flowPoint(next)
      let width = direction === 'south' ? block.width : Math.max(1, Math.round(block.width + point.x - start.x))
      let height = direction === 'east' ? block.height : Math.max(1, Math.round(block.height + point.y - start.y))
      if (keepProportions || next.shiftKey) {
        const horizontal = width / block.width
        const vertical = height / block.height
        const factor = direction === 'east' || Math.abs(horizontal - 1) >= Math.abs(vertical - 1)
          ? horizontal
          : vertical
        width = Math.max(1, Math.round(block.width * factor))
        height = Math.max(1, Math.round(block.height * factor))
      }
      return { width, height }
    }
    beginDrag(event, (next) => {
      const dimensions = size(next)
      setBlockPreview({ ...block, ...dimensions })
      onPreviewSize(dimensions)
    }, (next, moved) => {
      if (!moved) return
      const { width, height } = size(next)
      if (width !== block.width || height !== block.height) onResize(block.id, width, height)
    }, () => {
      setBlockPreview(undefined)
      onPreviewSize(null)
    })
  }

  function startPoint(event: PointerEvent<HTMLButtonElement>, connector: Connector, index: number) {
    if (busy) return
    const start = flowPoint(event)
    const original = connector.points[index]
    const position = (next: globalThis.PointerEvent) => {
      const point = flowPoint(next)
      return { x: original.x + point.x - start.x, y: original.y + point.y - start.y }
    }
    beginDrag(event, (next) => setPointPreview({ id: connector.id, index, point: position(next) }),
      (next, moved) => { if (moved) onMovePoint(connector.id, index, position(next)) },
      () => setPointPreview(undefined))
  }

  function choosePort(port: PortRef) {
    if (!tool || tool.kind !== 'connector' || busy) return
    if (!source) {
      setSource(port)
    } else if (portKey(source) !== portKey(port)) {
      connect(source, port)
    }
  }

  function connect(from: PortRef, to: PortRef) {
    if (!tool || tool.kind !== 'connector' || busy || portKey(from) === portKey(to)) return
    onCancelTool()
    onConnect(tool.type, from, to)
  }

  function startPort(event: PointerEvent<HTMLDivElement>, port: PortRef) {
    if (busy) return
    beginDrag(event, (next) => {
      setWire({ source: port, point: flowPoint(next) })
    }, (next, moved) => {
      if (!moved) {
        choosePort(port)
        return
      }
      const element = document.elementFromPoint(next.clientX, next.clientY)
        ?.closest<HTMLElement>('[data-editor-port]')
      const target = ports.get(element?.dataset.editorPort ?? '')
      if (target) connect(port, target)
    }, () => {
      setWire(undefined)
    })
  }

  const connecting = tool?.kind === 'connector'
  const ports = new Map<string, PortRef>()

  const blocks = useMemo(() => blockPreview
    ? diagram.blocks.map(block => block.id === blockPreview.id ? blockPreview : block)
    : diagram.blocks, [diagram.blocks, blockPreview])

  const nodes: BlockNode[] = blocks.map((block) => {
    const blockPorts = new Map(block.ports.map((port) => [handleId(port), port]))
    if (connecting) {
      for (const preset of DEFAULT_PORTS) {
        const port = { blockId: block.id, ...preset }
        if (!blockPorts.has(handleId(port))) blockPorts.set(handleId(port), port)
      }
      for (const port of blockPorts.values()) ports.set(portKey(port), port)
    }
    return {
      id: block.id,
      type: 'block',
      position: { x: block.x, y: block.y },
      width: block.width,
      height: block.height,
      selected: selected === block.id,
      data: {
        block: { ...block, ports: [...blockPorts.values()] },
        move: !busy && !tool ? (event) => startMove(event, block) : undefined,
        resize: selected === block.id && !busy && !tool ? (event, direction) => startResize(event, block, direction) : undefined,
        connecting,
        onPortDown: startPort,
        source,
        onPortKey: choosePort,
      }
    }
  })

  const connectors = useMemo(() => pointPreview
    ? diagram.connectors.map(connector => connector.id === pointPreview.id ? {
      ...connector,
      points: connector.points.map((point, index) => index === pointPreview.index ? pointPreview.point : point)
    } : connector)
    : diagram.connectors, [diagram.connectors, pointPreview])
  const routes = useConnectorRoutes(blocks, connectors)
  const edges: ConnectorEdge[] = connectors.map((connector) => ({
    id: connector.id,
    type: 'connector',
    source: connector.source.blockId,
    target: connector.target.blockId,
    sourceHandle: handleId(connector.source),
    targetHandle: handleId(connector.target),
    markerEnd: { type: MarkerType.ArrowClosed, color: connector.style.borderColor },
    selected: selected === connector.id,
    ariaLabel: connector.type,
    data: { connector, route: routes?.[connector.id] }
  }))

  const selectedConnector = connectors.find(connector => connector.id === selected)

  const origin = wire && diagram.blocks.find((block) => block.id === wire.source.blockId)
  const wireStart = origin && wire ? portAnchor(origin, wire.source) : undefined

  function selectComponent(id: string) {
    setPathMenu(undefined)
    if (!tool) onSelect(id)
  }

  return <main className="canvas"
    data-placing={tool?.kind === 'block'}
    onDragOver={(event) => {
      if (!busy && event.dataTransfer.types.includes('application/x-diagram-block')) {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
      }
    }}
    onDrop={(event) => {
      const type = event.dataTransfer.getData('application/x-diagram-block')
      if (busy || tool?.kind !== 'block' || tool.type !== type) return
      event.preventDefault()
      onCancelTool()
      onAddBlock(type, flowPoint(event))
    }}
  >
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      nodesDraggable={false} nodesConnectable={false} connectionMode={ConnectionMode.Loose}
      deleteKeyCode={null} fitView={fitOnOpen.current} fitViewOptions={{ maxZoom: 1 }}
      onViewportChange={({ zoom }) => onZoom(Math.round(zoom * 100))}
      onNodeClick={(_event, node) => selectComponent(node.id)}
      onEdgeClick={(_event, edge) => selectComponent(edge.id)}
      onEdgeContextMenu={(event, edge) => {
        event.preventDefault()
        if (busy || tool) return
        onSelect(edge.id)
        const bounds = event.currentTarget.closest('.canvas')?.getBoundingClientRect()
        if (bounds) setPathMenu({
          id: edge.id,
          screen: { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
          point: flowPoint(event)
        })
      }}
      onPaneClick={(event) => {
        setPathMenu(undefined)
        if (tool?.kind === 'block' && !busy) {
          onCancelTool()
          onAddBlock(tool.type, flowPoint(event))
          return
        }
        onSelect(null)
      }}
    >
      <Background />
      <Controls showInteractive={false} />
      {selectedConnector && <ViewportPortal>
        {selectedConnector.points.map((point, index) => (
          <button key={index} type="button" className="path-point nodrag nopan nokey"
            aria-label={`Inflection point ${index + 1}`}
            style={{ transform: `translate(${point.x}px, ${point.y}px) translate(-50%, -50%)` }}
            onPointerDown={(event) => startPoint(event, selectedConnector, index)} />
        ))}
      </ViewportPortal>}
      {wire && wireStart && <ViewportPortal>
        <svg className="wire-preview" aria-hidden="true">
          <line x1={wireStart.x} y1={wireStart.y} x2={wire.point.x} y2={wire.point.y} />
        </svg>
      </ViewportPortal>}
    </ReactFlow>
    {connecting && <div className="canvas-hint" role="status">
      {source ? 'Select target port · Esc to cancel' :
        'Select a source port or drag between ports · Esc to cancel'
      }
    </div>}
    {pathMenu && selected === pathMenu.id && !tool && <div className="path-menu" style={{ left: pathMenu.screen.x, top: pathMenu.screen.y }}>
      <button type="button" disabled={busy} onClick={() => {
        setPathMenu(undefined)
        onAddPoint(pathMenu.id, pathMenu.point)
      }}>Add point</button>
    </div>}
  </main>
}
