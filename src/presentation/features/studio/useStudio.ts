import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { newId } from '@/lib/id'
import { blocksOf, blockSize, measurementsOf, moveParts, withGroups } from '@/domain/blocks'
import type { CabinetSpec } from '@/domain/cabinet'
import type { Asset, Catalog } from '@/domain/catalog'
import type { Target } from '@/domain/detail'
import type { Design, Floor, PlacedItem } from '@/domain/design'
import type { Detection } from '@/domain/detect'
import { compareEstimates, estimate, type Impact } from '@/domain/estimate'
import { layerOfItem, withLayers, type LayerId } from '@/domain/layers'
import { mepOf, type Mep } from '@/domain/mep'
import type { FixtureKind, System } from '@/domain/mepCatalog'
import { contains, type Point } from '@/domain/geometry'
import { disciplineOf, type Project } from '@/domain/project'
import { analyzeFloor, syncRooms } from '@/domain/rooms'
import { hugsWall, snapItem, toGrid } from '@/domain/snap'
import type { ModelTool } from '../../three/Modeler'
import { useStoredLayers } from '../../hooks/useStoredLayers'
import { useServices } from '../../hooks/useServices'
import { useToast } from '../../ui/useToast'

export type View = '2d' | '3d' | 'split' | 'walk'
export type Tool = 'select' | 'calibrate' | 'wall' | 'door' | 'window' | 'measure' | 'fixture' | 'pipe'
export type Panel = 'plan' | 'catalog' | 'cabinet' | 'rooms' | 'mep' | 'layers' | null
export type Selection = { type: 'item' | 'wall' | 'opening' | 'room' | 'fixture' | 'run' | 'block' | 'measurement'; id: string } | null
/** Full height, cut at chest height, or glass so pipes read through them. */
export type WallLook = 'solid' | 'low' | 'glass'
/** What the MEP tools draw next. */
export interface PipeSettings {
  system: System
  circuit: number
  kind: FixtureKind
}
export type SaveState = 'saved' | 'saving' | 'error'

interface History {
  past: Design[]
  present: Design
  future: Design[]
}
type HistoryAction = { type: 'commit'; design: Design } | { type: 'undo' } | { type: 'redo' }

const LIMIT = 100

function history(state: History, action: HistoryAction): History {
  if (action.type === 'commit') return { past: [...state.past.slice(-LIMIT), state.present], present: action.design, future: [] }
  if (action.type === 'undo') {
    const previous = state.past.at(-1)
    return previous ? { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future] } : state
  }
  const [next, ...future] = state.future
  return next ? { past: [...state.past, state.present], present: next, future } : state
}

const AUTOSAVE_MS = 500

/** Everything the plan editor, the 3D view and the panels share while one project is open. */
export function useStudioState(project: Project, initialCatalog: Catalog, initialRoom: string | null, initialFloor: string | null, openMep: boolean) {
  const { projects, catalog: catalogs } = useServices()
  const [catalog, setCatalog] = useState(initialCatalog)
  // An edit made right after a catalog change must be priced with the new list, before React renders again.
  const prices = useRef(initialCatalog)
  const toast = useToast()
  const [{ past, present: design, future }, dispatch] = useReducer(history, { past: [], present: project.design, future: [] })
  const [floorId, setFloorId] = useState(() => (project.design.floors.find((f) => f.id === initialFloor || f.rooms.some((r) => r.id === initialRoom)) ?? project.design.floors[0]!).id)
  const [draft, setDraft] = useState<Floor | null>(null)
  const drawn = project.design.floors.some((f) => f.walls.length)
  const startMep = openMep || (drawn && !initialFloor && ['plumbing', 'electrical'].includes(disciplineOf(project)))
  const [view, setView] = useState<View>(!initialFloor && !startMep && drawn ? '3d' : '2d')
  const [tool, setToolState] = useState<Tool>('select')
  const [mepMode, setMepMode] = useState(startMep)
  const [hidden, setHidden] = useStoredLayers(project.id)
  const [wallLook, setWallLook] = useState<WallLook>(startMep ? 'glass' : 'solid')
  const [pipe, setPipeState] = useState<PipeSettings>({ system: 'cold', circuit: 1, kind: 'basin' })
  const [panel, setPanelState] = useState<Panel>(() => (matchMedia('(max-width: 767px)').matches ? null : startMep ? 'mep' : !initialFloor && drawn ? 'catalog' : 'plan'))
  const [picked, setPicked] = useState<Selection>(initialRoom ? { type: 'room', id: initialRoom } : null)
  /** Shapes selected next to the picked one. */
  const [others, setOthers] = useState<readonly string[]>([])
  const select = useCallback((next: Selection, also: readonly string[] = []) => {
    setPicked(next)
    setOthers(also)
  }, [])
  const [modelTool, setModelToolState] = useState<ModelTool>('select')
  const [copying, setCopying] = useState(false)
  const [paintId, setPaintId] = useState<string | null>(null)
  const [proposal, setProposal] = useState<{ drawing: string; value: Detection } | null>(null)
  /** Counts undo and redo, so a half-drawn line knows its start may be gone. */
  const [rewinds, setRewinds] = useState(0)
  const [change, setChange] = useState<{ label: string; impact: Impact; id: string } | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('saved')

  const saved = design.floors.find((f) => f.id === floorId) ?? design.floors[0]!
  const floor = draft ?? saved
  const analysis = useMemo(() => analyzeFloor(floor), [floor])
  // Walls read from a drawing fit that drawing at that scale only.
  const { plan } = saved
  const drawing = plan ? [saved.id, plan.imageId, plan.mmPerPx, plan.x, plan.y].join('|') : ''
  const detection = proposal?.drawing === drawing ? proposal.value : null
  const setDetection = (value: Detection | null) => setProposal(value && { drawing, value })
  // Undo can take the selected part away.
  const parts = { item: floor.items, wall: floor.walls, opening: floor.openings, room: analysis.rooms.map((r) => r.settings), fixture: mepOf(floor).points, run: mepOf(floor).runs, block: blocksOf(floor), measurement: measurementsOf(floor) }
  const selection = picked && parts[picked.type].some((p) => p.id === picked.id) ? picked : null
  const blockIds = selection?.type === 'block' ? withGroups(floor, [selection.id, ...others]) : []
  const budget = useMemo(() => estimate(design, catalog, project.rates), [design, catalog, project.rates])

  const replace = useCallback(
    (label: string, next: Design) => {
      const impact = compareEstimates(estimate(design, prices.current, project.rates), estimate(next, prices.current, project.rates))
      setChange(impact.changes.length ? { label, impact, id: newId('change') } : null)
      setDraft(null)
      dispatch({ type: 'commit', design: next })
    },
    [design, project.rates],
  )
  /** Records one undoable step on the open floor. */
  const commit = useCallback(
    (label: string, edit: (floor: Floor) => Floor) => {
      const next = syncRooms(edit(saved), saved)
      replace(label, { floors: design.floors.map((f) => (f.id === saved.id ? next : f)) })
    },
    [design, saved, replace],
  )

  const pending = useRef<Design | null>(null)
  /** The design the store holds, or is about to. */
  const stored = useRef<Design | null>(design)
  const flush = useCallback(async () => {
    const waiting = pending.current
    if (!waiting) return
    pending.current = null
    stored.current = waiting
    try {
      await projects.saveDesign(project.id, waiting)
      if (!pending.current) setSaveState('saved')
    } catch (error) {
      pending.current ??= waiting
      stored.current = null
      setSaveState('error')
      toast({ tone: 'danger', title: 'The design could not be saved', description: error instanceof Error ? error.message : undefined })
    }
  }, [projects, project.id, toast])
  useEffect(() => {
    // Also true when a reload of the code runs this effect again. Saving then would undo work from another tab.
    if (design === stored.current) {
      pending.current = null
      setSaveState('saved')
      return
    }
    pending.current = design
    setSaveState('saving')
    const timer = setTimeout(() => void flush(), AUTOSAVE_MS)
    return () => clearTimeout(timer)
  }, [design, flush])
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current) e.preventDefault()
    }
    addEventListener('beforeunload', warn)
    return () => {
      removeEventListener('beforeunload', warn)
      void flush()
    }
  }, [flush])

  /** Brings back a layer that is about to be drawn on. */
  const reveal = useCallback((...layers: LayerId[]) => {
    if (layers.some((l) => hidden.includes(l))) setHidden(withLayers(hidden, layers, true))
  }, [hidden, setHidden])

  const setTool = useCallback((next: Tool) => {
    setToolState(next)
    setModelToolState('select')
    if (next === 'wall') reveal('walls')
    if (next === 'door' || next === 'window') reveal('walls', 'openings')
    if (next !== 'select') {
      setView((v) => (v === 'split' ? v : '2d'))
      select(null)
    }
  }, [reveal, select])

  /** The tools of the 3D view. Choosing one brings that view up. */
  const setModelTool = useCallback((next: ModelTool) => {
    setModelToolState(next)
    setToolState('select')
    setCopying(false)
    if (next === 'select') return
    // On a phone the side panel covers half the model.
    if (matchMedia('(max-width: 767px)').matches) setPanelState(null)
    reveal('blocks', ...(next === 'measure' ? ['dimensions' as const] : []))
    setView((v) => (v === 'split' ? v : '3d'))
  }, [reveal])

  /** Puts the chosen material on whatever was clicked. */
  function paint(target: Target) {
    const material = catalog.materials.find((m) => m.id === paintId)
    const refuse = (title: string) => toast({ tone: 'danger', title })
    if (!material) return refuse('Choose a material first.')
    const label = `${material.name} applied`
    if (target.type === 'block') {
      const ids = withGroups(saved, [target.id])
      return commit(label, (f) => ({ ...f, blocks: blocksOf(f).map((b) => (ids.includes(b.id) ? { ...b, materialId: material.id } : b)) }))
    }
    if (target.type === 'opening') return refuse('Doors and windows keep their own finish.')
    const needs = target.type === 'item' ? 'finish' : target.type
    if (material.kind !== needs) return refuse(`${material.name} is not a ${needs} material.`)
    if (target.type === 'item') {
      if (saved.items.find((i) => i.id === target.id)?.cabinet) return refuse('Set the finish of custom furniture under “Construction”.')
      return commit(label, (f) => ({ ...f, items: f.items.map((i) => (i.id === target.id ? { ...i, finishId: material.id } : i)) }))
    }
    const roomId = target.type === 'wall' ? target.roomId : target.id
    if (!roomId) return refuse('Paint walls from inside a room.')
    const field = { floor: 'floorId', wall: 'wallId', ceiling: 'ceilingId' }[target.type]
    commit(label, (f) => ({ ...f, rooms: f.rooms.map((r) => (r.id === roomId ? { ...r, [field]: material.id } : r)) }))
  }

  /** Removes a shape with its group, a piece of furniture or a dimension. */
  const erase = (id: string) => {
    const ids = [id, ...withGroups(saved, [id])]
    const name = [...saved.items, ...blocksOf(saved)].find((p) => p.id === id)?.name ?? 'Dimension'
    commit(`${name} deleted`, (f) => ({ ...f, items: f.items.filter((i) => i.id !== id), blocks: f.blocks?.filter((b) => !ids.includes(b.id)), measurements: f.measurements?.filter((m) => m.id !== id) }))
  }

  /** The MEP panel swaps what the canvas reacts to. Closing it, or opening the layer list, keeps that mode. */
  const setPanel = useCallback((next: Panel) => {
    setPanelState(next)
    if (!next || next === 'layers') return
    setMepMode(next === 'mep')
    if ((next === 'mep') !== mepMode) setWallLook(next === 'mep' ? 'glass' : 'solid')
    setToolState((t) => ((t === 'fixture' || t === 'pipe') && next !== 'mep' ? 'select' : t))
  }, [mepMode])
  const editMep = (label: string, edit: (mep: Mep) => Mep) => commit(label, (f) => ({ ...f, mep: edit(mepOf(f)) }))

  const categoryOf = (item: PlacedItem) => (item.cabinet ? null : (catalog.assets.find((a) => a.id === item.assetId)?.category ?? 'decor'))
  const snapped = (on: Floor, item: PlacedItem, p: Point) => snapItem(on, item, p, item.elevation < on.height - 500 && hugsWall(categoryOf(item)))

  /** Where a clicked catalog item lands: the room being worked in, else the largest one. */
  function workSpot(): Point {
    const item = selection?.type === 'item' && floor.items.find((i) => i.id === selection.id)
    const room = analysis.rooms.find((r) => (item ? contains(r.outline, item) : selection?.type === 'room' && r.settings.id === selection.id))
      ?? analysis.rooms.toSorted((a, b) => b.areaM2 - a.areaM2)[0]
    return room?.settings.anchor ?? { x: 0, y: 0 }
  }

  function place(item: PlacedItem, at?: Point) {
    const target = at ?? workSpot()
    reveal(layerOfItem(item))
    commit(`${item.name} added`, (f) => ({ ...f, items: [...f.items, snapped(f, item, target)] }))
    select({ type: 'item', id: item.id })
  }

  return {
    project, catalog, design, floor, analysis, budget, change, saveState,
    view, setView, tool, setTool, modelTool, setModelTool, copying, setCopying, paintId, setPaintId, paint, erase, blockIds, panel, setPanel, selection, select, detection, setDetection,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo: () => {
      setDraft(null)
      setChange(null)
      setRewinds((n) => n + 1)
      dispatch({ type: 'undo' })
    },
    redo: () => {
      setDraft(null)
      setChange(null)
      setRewinds((n) => n + 1)
      dispatch({ type: 'redo' })
    },
    rewinds,
    preview: setDraft,
    commit,
    editMep,
    mepMode,
    hidden,
    /** Hiding a layer drops the selection, so Delete never removes something out of sight. */
    setHidden: (next: LayerId[]) => {
      if (next.some((l) => !hidden.includes(l))) select(null)
      setHidden(next)
    },
    reveal,
    wallLook,
    setWallLook,
    pipe,
    setPipe: (patch: Partial<PipeSettings>) => setPipeState((p) => ({ ...p, ...patch })),
    /** Runs a catalog mutation and shows its result in the open studio. */
    updateCatalog: async (job: () => Promise<unknown>) => {
      await job()
      prices.current = await catalogs.get()
      setCatalog(prices.current)
    },
    replace,
    flush,
    openFloor: (id: string) => {
      setFloorId(id)
      setDraft(null)
      setDetection(null)
      select(null)
    },
    addAsset: (asset: Asset, at?: Point) =>
      place({ id: newId('item'), assetId: asset.id, cabinet: null, name: asset.name, x: 0, y: 0, elevation: asset.elevation, rotation: 0, w: asset.w, d: asset.d, h: asset.h, finishId: null }, at),
    addCabinet: (name: string, spec: CabinetSpec) =>
      place({ id: newId('item'), assetId: null, cabinet: spec, name, x: 0, y: 0, elevation: spec.type === 'wall' ? 1500 : 0, rotation: 0, w: spec.width, d: spec.depth, h: spec.height, finishId: null }),
    /** The item as it would sit at `p`, for live dragging. */
    dragItem: (id: string, p: Point): Floor => {
      const block = blocksOf(saved).find((b) => b.id === id)
      if (block) {
        const { center } = blockSize([block])
        const ids = blockIds.includes(id) ? blockIds : withGroups(saved, [id])
        return moveParts(saved, ids, { x: toGrid(p.x - center.x), y: toGrid(p.y - center.y), z: 0 }).floor
      }
      return { ...saved, items: saved.items.map((i) => (i.id === id ? snapped(saved, i, p) : i)) }
    },
    pickBlock: (id: string, add: boolean) => {
      if (!add || selection?.type !== 'block') return select({ type: 'block', id })
      const rest = blockIds.filter((b) => !withGroups(floor, [id]).includes(b))
      // Shift on a selected shape takes it out again.
      if (!blockIds.includes(id)) select(selection, [...others, id])
      else select(rest[0] ? { type: 'block', id: rest[0] } : null, rest.slice(1))
    },
    editItem: (id: string, label: string, patch: Partial<PlacedItem>) => commit(label, (f) => ({ ...f, items: f.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
    removeSelection: () => {
      if (!selection || selection.type === 'room') return
      const { id } = selection
      if (selection.type === 'item' || selection.type === 'measurement') erase(id)
      if (selection.type === 'block') commit(blockIds.length > 1 ? `${blockIds.length} shapes deleted` : 'Shape deleted', (f) => ({ ...f, blocks: blocksOf(f).filter((b) => !blockIds.includes(b.id)) }))
      if (selection.type === 'opening') commit('Opening deleted', (f) => ({ ...f, openings: f.openings.filter((o) => o.id !== id) }))
      if (selection.type === 'wall') commit('Wall deleted', (f) => ({ ...f, walls: f.walls.filter((w) => w.id !== id), openings: f.openings.filter((o) => o.wallId !== id) }))
      if (selection.type === 'fixture') editMep('MEP point deleted', (m) => ({ ...m, points: m.points.filter((p) => p.id !== id) }))
      if (selection.type === 'run') editMep('Line deleted', (m) => ({ ...m, runs: m.runs.filter((r) => r.id !== id) }))
      select(null)
    },
  }
}

export type Studio = ReturnType<typeof useStudioState>

export const StudioContext = createContext<Studio | null>(null)

export function useStudio(): Studio {
  const studio = useContext(StudioContext)
  if (!studio) throw new Error('useStudio needs a <StudioContext.Provider> above it')
  return studio
}

/** MIME type of a dragged catalog card. */
export const ASSET_DRAG = 'application/x-redroom-asset'
