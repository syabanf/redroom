import type { BimElement, BimModel, Solid } from './bim'
import { signedArea, type Point } from './geometry'
import { SYSTEM_LABEL, SYSTEMS, type FixtureKind, type System } from './mepCatalog'

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'

/** An IFC GlobalId that stays the same for the same part, so other BIM tools follow it between exports. */
export function ifcGuid(key: string): string {
  // Four FNV-1a hashes with different seeds make the 128 bits.
  const words = [0, 1, 2, 3].map((seed) => {
    let h = 0x811c9dc5 ^ (seed * 0x9e3779b9)
    for (const c of `${key}|${seed}`) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193)
    h ^= h >>> 15
    h = Math.imul(h, 0x85ebca6b)
    return BigInt((h ^ (h >>> 13)) >>> 0)
  })
  let bits = words.reduce((sum, w) => (sum << 32n) | w, 0n)
  let text = ''
  for (let i = 0; i < 22; i++) {
    text = DIGITS[Number(bits & 63n)]! + text
    bits >>= 6n
  }
  return text
}

/** A STEP string: quotes doubled, everything outside ASCII as UTF-16 code units. */
const text = (value: string) =>
  `'${value.replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/[^ -~]+/g, (run) => `\\X2\\${Array.from({ length: run.length }, (_, i) => run.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join('')}\\X0\\`)}'`
const real = (n: number) => {
  const s = String(Math.round(n * 1e4) / 1e4)
  return /[.e]/.test(s) ? s : `${s}.`
}
const list = (refs: readonly string[]) => `(${refs.join(',')})`

/** IFC4 class and type of each MEP point. */
const FIXTURE_CLASS: Record<FixtureKind, readonly [string, string]> = {
  meter: ['IFCTANK', 'STORAGE'], heater: ['IFCELECTRICAPPLIANCE', 'FREESTANDINGWATERHEATER'], basin: ['IFCSANITARYTERMINAL', 'WASHHANDBASIN'], sink: ['IFCSANITARYTERMINAL', 'SINK'], shower: ['IFCSANITARYTERMINAL', 'SHOWER'], toilet: ['IFCSANITARYTERMINAL', 'TOILETPAN'],
  washer: ['IFCELECTRICAPPLIANCE', 'WASHINGMACHINE'], tap: ['IFCVALVE', 'FAUCET'], drain: ['IFCWASTETERMINAL', 'FLOORTRAP'], stack: ['IFCPIPESEGMENT', 'RIGIDSEGMENT'], panel: ['IFCELECTRICDISTRIBUTIONBOARD', 'DISTRIBUTIONBOARD'], lamp: ['IFCLIGHTFIXTURE', 'POINTSOURCE'],
  switch: ['IFCSWITCHINGDEVICE', 'TOGGLESWITCH'], exhaust: ['IFCFAN', 'NOTDEFINED'], outlet: ['IFCOUTLET', 'POWEROUTLET'], ac: ['IFCUNITARYEQUIPMENT', 'SPLITSYSTEM'], outdoor: ['IFCCONDENSER', 'AIRCOOLED'], riser: ['IFCPIPESEGMENT', 'RIGIDSEGMENT'], sprinkler: ['IFCFIRESUPPRESSIONTERMINAL', 'SPRINKLER'],
}
const SYSTEM_CLASS: Record<System, string> = { cold: 'DOMESTICCOLDWATER', hot: 'DOMESTICHOTWATER', waste: 'WASTEWATER', light: 'LIGHTING', power: 'ELECTRICAL', ac: 'REFRIGERATION', fire: 'FIREPROTECTION' }

function classOf(e: BimElement): readonly [string, string] {
  if (e.category === 'wall') return ['IFCWALL', 'STANDARD']
  if (e.category === 'slab') return ['IFCSLAB', 'FLOOR']
  if (e.category === 'ceiling') return ['IFCCOVERING', 'CEILING']
  if (e.category === 'fixture') return FIXTURE_CLASS[e.fixture!]
  if (e.category === 'pipe') return e.system === 'light' || e.system === 'power' ? ['IFCCABLECARRIERSEGMENT', 'CONDUITSEGMENT'] : ['IFCPIPESEGMENT', 'RIGIDSEGMENT']
  if (e.category === 'shape') return ['IFCBUILDINGELEMENTPROXY', 'USERDEFINED']
  if (e.asset === 'sanitary') return ['IFCSANITARYTERMINAL', 'NOTDEFINED']
  if (e.asset === 'lighting') return ['IFCLIGHTFIXTURE', 'NOTDEFINED']
  return e.asset === 'appliance' ? ['IFCELECTRICAPPLIANCE', 'NOTDEFINED'] : ['IFCFURNITURE', 'NOTDEFINED']
}

/** Measure set and quantities by the names buildingSMART gives them, for the classes that have one. */
const QUANTITIES: Partial<Record<BimElement['category'], { set: string; length?: string; area?: string; volume?: string }>> = {
  wall: { set: 'Qto_WallBaseQuantities', length: 'Length', area: 'NetSideArea', volume: 'NetVolume' },
  slab: { set: 'Qto_SlabBaseQuantities', area: 'NetArea', volume: 'NetVolume' },
  ceiling: { set: 'Qto_CoveringBaseQuantities', area: 'NetArea' },
  space: { set: 'Qto_SpaceBaseQuantities', area: 'NetFloorArea', volume: 'NetVolume' },
}

/** Writes the model as an IFC4 file in millimetres. The plan's y axis turns, because IFC counts it upward. */
export function writeIfc(model: BimModel, project: { id: string; name: string; location: string }, now: string, colorOf: (e: BimElement) => string): string {
  const lines: string[] = []
  const add = (type: string, ...args: string[]) => `#${lines.push(`#${lines.length + 1}=${type}(${args.join(',')});`)}`
  const guid = (key: string) => text(ifcGuid(`${project.id}/${key}`))

  const point = (...n: number[]) => add('IFCCARTESIANPOINT', list(n.map(real)))
  const direction = (...n: number[]) => add('IFCDIRECTION', `(${n.map((v) => real(Math.round(v * 1e9) / 1e9)).join(',')})`)
  const [origin, up, east] = [point(0, 0, 0), direction(0, 0, 1), direction(1, 0, 0)]
  const frame = add('IFCAXIS2PLACEMENT3D', origin, up, east)
  const placeAt = (z: number, parent: string) => add('IFCLOCALPLACEMENT', parent, z === 0 ? frame : add('IFCAXIS2PLACEMENT3D', point(0, 0, z), up, east))

  const person = add('IFCPERSON', '$', '$', "'Redroom'", '$', '$', '$', '$', '$')
  const maker = add('IFCORGANIZATION', '$', "'Redroom'", '$', '$', '$')
  const owner = add('IFCOWNERHISTORY', add('IFCPERSONANDORGANIZATION', person, maker, '$'), add('IFCAPPLICATION', maker, "'1.0'", "'Redroom'", "'Redroom'"), '$', '.NOCHANGE.', '$', '$', '$', String(Math.floor(Date.parse(now) / 1000)))
  const units = add('IFCUNITASSIGNMENT', list([
    add('IFCSIUNIT', '*', '.LENGTHUNIT.', '.MILLI.', '.METRE.'), add('IFCSIUNIT', '*', '.AREAUNIT.', '$', '.SQUARE_METRE.'), add('IFCSIUNIT', '*', '.VOLUMEUNIT.', '$', '.CUBIC_METRE.'), add('IFCSIUNIT', '*', '.PLANEANGLEUNIT.', '$', '.RADIAN.'),
  ]))
  const context = add('IFCGEOMETRICREPRESENTATIONCONTEXT', '$', "'Model'", '3', '1.E-05', frame, '$')
  const [body, flat] = [['Body', 'MODEL_VIEW'], ['FootPrint', 'PLAN_VIEW']].map(([id, view]) => add('IFCGEOMETRICREPRESENTATIONSUBCONTEXT', `'${id}'`, "'Model'", '*', '*', '*', '*', context, '$', `.${view}.`, '$')) as [string, string]
  const root = (key: string, name: string) => [guid(key), owner, text(name)]
  const site = placeAt(0, '$')

  const top = add('IFCPROJECT', ...root('project', project.name), '$', '$', '$', '$', list([context]), units)
  const land = add('IFCSITE', ...root('site', project.location || 'Location'), '$', '$', site, '$', '$', '.ELEMENT.', '$', '$', '$', '$', '$')
  const buildingPlace = placeAt(0, site)
  const building = add('IFCBUILDING', ...root('building', project.name), '$', '$', buildingPlace, '$', '$', '.ELEMENT.', '$', '$', '$')
  const storeys = model.levels.map((level) => {
    const place = placeAt(level.elevation, buildingPlace)
    return { level, place, ref: add('IFCBUILDINGSTOREY', ...root(level.id, level.name), '$', '$', place, '$', '$', '.ELEMENT.', real(level.elevation)) }
  })
  const holds = (key: string, parent: string, parts: readonly string[]) => {
    if (parts.length) add('IFCRELAGGREGATES', guid(`has-${key}`), owner, '$', '$', parent, list(parts))
  }
  holds('site', top, [land])
  holds('building', land, [building])
  holds('storeys', building, storeys.map((s) => s.ref))

  const styles = new Map<string, string>()
  const styleOf = (color: string, transparency: number) => {
    const key = `${color}/${transparency}`
    if (!styles.has(key)) {
      const [r, g, b] = [1, 3, 5].map((i) => real(parseInt(color.slice(i, i + 2), 16) / 255)) as [string, string, string]
      const shade = add('IFCSURFACESTYLESHADING', add('IFCCOLOURRGB', '$', r, g, b), real(transparency))
      styles.set(key, add('IFCSURFACESTYLE', text(color), '.BOTH.', list([shade])))
    }
    return styles.get(key)!
  }
  const ring = (outline: readonly Point[]) => {
    const flipped = outline.map((p) => ({ x: p.x, y: -p.y }))
    const turned = signedArea(flipped) > 0 ? flipped : flipped.toReversed()
    const points = turned.map((p) => point(p.x, p.y))
    return add('IFCPOLYLINE', list([...points, points[0]!]))
  }
  const solidRef = (solid: Solid, base: number) => {
    if (solid.kind === 'tube') {
      const { a, b, radius } = solid
      const [dx, dy, dz] = [b.x - a.x, a.y - b.y, b.z - a.z]
      const length = Math.hypot(dx, dy, dz)
      const axis = direction(dx / length, dy / length, dz / length)
      const across = Math.abs(dz) / length > 0.9 ? east : up
      return add('IFCEXTRUDEDAREASOLID', add('IFCCIRCLEPROFILEDEF', '.AREA.', '$', '$', real(radius)), add('IFCAXIS2PLACEMENT3D', point(a.x, -a.y, a.z - base), axis, across), up, real(length))
    }
    const outer = ring(solid.outline)
    const profile = solid.holes.length ? add('IFCARBITRARYPROFILEDEFWITHVOIDS', '.AREA.', '$', outer, list(solid.holes.map(ring))) : add('IFCARBITRARYCLOSEDPROFILEDEF', '.AREA.', '$', outer)
    return add('IFCEXTRUDEDAREASOLID', profile, add('IFCAXIS2PLACEMENT3D', point(0, 0, solid.bottom - base), up, east), up, real(solid.top - solid.bottom))
  }
  const shape = (solids: readonly Solid[], base: number, color?: string, transparency = 0) => {
    const refs = solids.map((s) => solidRef(s, base))
    if (color) for (const ref of refs) add('IFCSTYLEDITEM', ref, list([styleOf(color, transparency)]), '$')
    return add('IFCPRODUCTDEFINITIONSHAPE', '$', '$', list([add('IFCSHAPEREPRESENTATION', body, "'Body'", "'SweptSolid'", list(refs))]))
  }

  const refs = new Map<string, string>()
  const describe = (e: BimElement, ref: string) => {
    const props = [['Mark', e.mark], ...e.facts].map(([name, value]) => add('IFCPROPERTYSINGLEVALUE', text(name!), '$', `IFCTEXT(${text(value!)})`, '$'))
    const attach = (key: string, set: string) => add('IFCRELDEFINESBYPROPERTIES', guid(`${e.id}/${key}`), owner, '$', '$', list([ref]), set)
    attach('has-props', add('IFCPROPERTYSET', ...root(`${e.id}/props`, 'Redroom'), '$', list(props)))
    if (e.category === 'wall') attach('has-common', add('IFCPROPERTYSET', ...root(`${e.id}/common`, 'Pset_WallCommon'), '$', list([add('IFCPROPERTYSINGLEVALUE', "'IsExternal'", '$', `IFCBOOLEAN(${e.external ? '.T.' : '.F.'})`, '$'), add('IFCPROPERTYSINGLEVALUE', "'Reference'", '$', `IFCIDENTIFIER(${text(e.mark)})`, '$')])))
    const names = QUANTITIES[e.category]
    if (!names) return
    const measured = [
      names.length && add('IFCQUANTITYLENGTH', `'${names.length}'`, '$', '$', real(e.length!), '$'),
      names.area && add('IFCQUANTITYAREA', `'${names.area}'`, '$', '$', real(e.area!), '$'),
      names.volume && add('IFCQUANTITYVOLUME', `'${names.volume}'`, '$', '$', real(e.volume!), '$'),
    ].filter((q) => q !== undefined)
    attach('has-quantities', add('IFCELEMENTQUANTITY', ...root(`${e.id}/quantities`, names.set), '$', '$', list(measured)))
  }

  for (const { level, place, ref: storey } of storeys) {
    const here = model.elements.filter((e) => e.levelId === level.id)
    const [rooms, parts]: [string[], string[]] = [[], []]
    const base = level.elevation
    const head = (e: BimElement) => [...root(e.id, `${e.mark} ${e.name}`), '$', text(e.size)]
    for (const e of here) {
      if (e.category === 'door' || e.category === 'window') continue
      if (e.category === 'space') {
        const ref = add('IFCSPACE', guid(e.id), owner, text(e.mark), '$', '$', place, shape(e.solids, base, '#bcd8e6', 0.8), text(e.name), '.ELEMENT.', '.INTERNAL.', '$')
        rooms.push(ref)
        describe(e, ref)
        continue
      }
      const [type, kind] = classOf(e)
      const ref = add(type, ...head(e), place, shape(e.uncut ? [e.uncut] : e.solids, base, colorOf(e)), text(e.mark), `.${kind}.`)
      refs.set(e.id, ref)
      parts.push(ref)
      describe(e, ref)
    }
    for (const e of here) {
      if (e.category !== 'door' && e.category !== 'window') continue
      const hole = add('IFCOPENINGELEMENT', ...root(`${e.id}/hole`, `Opening ${e.mark}`), '$', '$', place, shape([e.uncut!], base), '$', '.OPENING.')
      add('IFCRELVOIDSELEMENT', guid(`${e.id}/voids`), owner, '$', '$', refs.get(e.hostId!)!, hole)
      if (e.solids.length === 0) continue
      const { bottom, top: lintel } = e.uncut!
      const size = [real(lintel - bottom), real(e.length!)]
      const drawn = shape(e.solids, base, colorOf(e), e.category === 'window' ? 0.6 : 0)
      const ref = add(e.category === 'door' ? 'IFCDOOR' : 'IFCWINDOW', ...head(e), place, drawn, text(e.mark), ...size, e.category === 'door' ? '.DOOR.' : '.WINDOW.', e.category === 'door' ? '.SINGLE_SWING_LEFT.' : '.NOTDEFINED.', '$')
      add('IFCRELFILLSELEMENT', guid(`${e.id}/fills`), owner, '$', '$', hole, ref)
      parts.push(ref)
      describe(e, ref)
    }
    holds(`rooms-${level.id}`, storey, rooms)
    if (parts.length) add('IFCRELCONTAINEDINSPATIALSTRUCTURE', guid(`in-${level.id}`), owner, '$', '$', list(parts), storey)
  }

  for (const system of SYSTEMS) {
    const members = model.elements.flatMap((e) => (e.system === system && refs.has(e.id) ? [refs.get(e.id)!] : []))
    if (members.length === 0) continue
    const ref = add('IFCDISTRIBUTIONSYSTEM', ...root(`system-${system}`, SYSTEM_LABEL[system]), '$', '$', text(SYSTEM_LABEL[system]), `.${SYSTEM_CLASS[system]}.`)
    add('IFCRELASSIGNSTOGROUP', guid(`in-${system}`), owner, '$', '$', list(members), '$', ref)
    add('IFCRELSERVICESBUILDINGS', guid(`serves-${system}`), owner, '$', '$', ref, list([building]))
  }

  const { grids, bounds } = model
  const [first] = storeys
  if (first && grids.x.length && grids.y.length) {
    const past = 1500
    const line = (a: Point, b: Point) => add('IFCPOLYLINE', list([point(a.x, -a.y), point(b.x, -b.y)]))
    const curves = { x: grids.x.map((g) => line({ x: g.at, y: bounds.maxY + past }, { x: g.at, y: bounds.minY - past })), y: grids.y.map((g) => line({ x: bounds.minX - past, y: g.at }, { x: bounds.maxX + past, y: g.at })) }
    const axes = (axis: 'x' | 'y') => list(grids[axis].map((g, i) => add('IFCGRIDAXIS', text(g.tag), curves[axis][i]!, '.T.')))
    const drawn = add('IFCPRODUCTDEFINITIONSHAPE', '$', '$', list([add('IFCSHAPEREPRESENTATION', flat, "'FootPrint'", "'GeometricCurveSet'", list([add('IFCGEOMETRICCURVESET', list([...curves.x, ...curves.y]))]))]))
    const grid = add('IFCGRID', ...root('grid', 'Building grid'), '$', '$', first.place, drawn, axes('x'), axes('y'), '$', '.RECTANGULAR.')
    add('IFCRELCONTAINEDINSPATIALSTRUCTURE', guid('in-grid'), owner, '$', '$', list([grid]), first.ref)
  }

  return [
    'ISO-10303-21;', 'HEADER;', "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
    `FILE_NAME(${text(`${project.name}.ifc`)},'${now.slice(0, 19)}',('Redroom'),('Redroom'),'Redroom','Redroom','');`, "FILE_SCHEMA(('IFC4'));", 'ENDSEC;', 'DATA;',
    ...lines, 'ENDSEC;', 'END-ISO-10303-21;', '',
  ].join('\n')
}
