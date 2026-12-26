import { describe, expect, it } from 'vitest'
import { parseCsv, toCsv } from '@/lib/csv'
import { buildCabinet, CABINET_DEFAULT, cabinetProblem, WORKSHOP_DEFAULT } from './cabinet'
import { fitDrawing, sliceTriangles, unitOf } from './drawing'
import { parseAmount } from '@/lib/format'
import { byFit, IMPORT_COLUMNS, masterCells, masterProblem, mergeMaster, mergePaints, readImport, type MasterRecord } from './master'

const rina: MasterRecord = { id: 'c1', name: 'Rina Halim', detail: 'Individual', phone: '0800', email: '', address: 'Senopati' }

describe('csv', () => {
  it('reads back what it writes, quotes and formulas included', () => {
    const rows = [['Name', 'Address'], ['PT "Satu"; Dua', 'Baris 1\nBaris 2'], ['=SUM(A1)', '']]
    expect(parseCsv(toCsv(rows))).toEqual(rows)
  })

  it('accepts commas and skips blank rows', () => {
    expect(parseCsv('Name,Kota\r\nAyu,"Depok, Jabar"\r\n,\r\n')).toEqual([['Name', 'Kota'], ['Ayu', 'Depok, Jabar']])
  })
})

describe('import', () => {
  it.each([['Rp 1.250.000', 1_250_000], ['1250000', 1_250_000], ['1,250,000', 1_250_000], ['1.250,5', 1250.5], ['0.125', 0.125], ['0.5', 0.5], ['', 0], ['mahal', NaN]])('reads %s as %d', (text, value) => {
    expect(parseAmount(text)).toBe(value)
  })

  it('matches columns by header in any order and names bad rows', () => {
    const rows = readImport('paints', [['hex', 'NAME', 'Price per m²'], ['A9C4D6', 'Biru', '32.000'], ['biru', 'Salah', '1'], ['#ffffff', 'biru', '1']])
    expect(rows.map((r) => r.problem)).toEqual([null, 'Hex must have 6 digits, for example #E8DFD0', 'Name appears twice in the file'])
    expect(mergePaints([], rows.slice(0, 1), () => 'p1')[0]).toMatchObject({ id: 'p1', color: '#a9c4d6', pricePerM2: 32_000, kind: 'wall' })
    expect(() => readImport('clients', [['Phone']])).toThrow('"Name" column')
  })

  it('updates a known name and keeps cells the file leaves empty', () => {
    const rows = readImport('clients', [[...IMPORT_COLUMNS.clients], ['rina halim', '', '0811', '', ''], ['Budi', 'Company', '', '', '']])
    expect(mergeMaster('clients', [rina], rows, () => 'c2')).toEqual([{ ...rina, phone: '0811' }, { id: 'c2', name: 'Budi', detail: 'Company', phone: '', email: '', address: '' }])
  })

  it('refuses a second record with the same name', () => {
    expect(masterProblem('clients', { ...rina, id: 'c2', name: ' rina halim ' }, [rina])).toContain('already in')
    expect(masterProblem('clients', rina, [rina])).toBeNull()
  })
})

describe('section through a model', () => {
  it('cuts a triangle into one line and ignores triangles above the plane', () => {
    const triangle = [0, 0, 0, 2, 0, 0, 0, 2, 4]
    const [segment] = sliceTriangles([...triangle, ...triangle.map((v, i) => (i % 3 === 1 ? v + 5 : v))], 1)
    expect(segment!.map((p) => [p.x, p.y]).sort()).toEqual([[0, 2], [1, 2]])
    expect(sliceTriangles(triangle, 3)).toHaveLength(0)
  })

  it('reads metres, centimetres and millimetres', () => {
    expect([12, 1200, 12_000].map(unitOf)).toEqual([1000, 10, 1])
  })

  it('keeps the size when it moves a drawing to the sheet', () => {
    const { segments: [line], width } = fitDrawing([[{ x: -5000, y: 90 }, { x: 5000, y: 90 }]])
    expect(line![1].x - line![0].x).toBe(10_000)
    expect(width).toBe(10_800)
  })
})

describe('custom furniture parameters', () => {
  const shelf = { ...CABINET_DEFAULT.tall, width: 1600, doors: 0, sections: 3, shelves: 4 }
  it('gives an open unit one divider less than its columns', () => {
    const { boxes, parts } = buildCabinet(shelf, undefined)
    expect(parts.find((p) => p.name === 'Divider')?.qty).toBe(2)
    expect(boxes.filter((b) => b.role === 'shelf')).toHaveLength(12)
  })

  it('refuses shelves that would sag', () => {
    expect(cabinetProblem(shelf)).toBeNull()
    expect(cabinetProblem({ ...shelf, sections: 1 })).toContain('will sag')
  })

  it('prices with the workshop list', () => {
    const cost = (hourlyRate: number) => buildCabinet(shelf, undefined, { ...WORKSHOP_DEFAULT, hourlyRate }).cost
    expect(cost(130_000).labor).toBe(2 * cost(65_000).labor)
    expect(cost(130_000).material).toBe(cost(65_000).material)
  })
})

describe('employees', () => {
  const head = IMPORT_COLUMNS.employees
  const read = (cells: Record<string, string>) => readImport('employees', [[...head], head.map((h) => cells[h] ?? '')])
  const tari: MasterRecord = { id: 'e1', name: 'Tari', detail: 'Drafter', phone: '', email: '', address: '', work: { skills: ['Working drawings'], disciplines: ['interior'], employment: 'Permanent', dayRate: 450_000, joined: '2024-03-01', certificates: '', onLeave: true } }

  it('reads back the profile it exports', () => {
    const rows = readImport('employees', parseCsv(toCsv([[...head], masterCells('employees', tari)])))
    expect(rows[0]!.problem).toBeNull()
    expect(mergeMaster('employees', [], rows, () => 'e1').at(0)!.work).toEqual({ ...tari.work, onLeave: false })
  })

  it('keeps stored skills when the file leaves them empty', () => {
    const [saved] = mergeMaster('employees', [tari], read({ Name: 'Tari', 'Day rate': '500000' }), () => 'x')
    expect(saved!.work).toEqual({ ...tari.work, dayRate: 500_000 })
  })

  it('names the cell it cannot read', () => {
    expect(read({ Name: 'Tari', 'Project type': 'Sipil' })[0]!.problem).toContain('Sipil')
    expect(read({ Name: 'Tari', 'Start date': '1/3/2024' })[0]!.problem).toContain('2024-03-01')
  })

  it('puts a matching person first and people on leave last', () => {
    const person = (id: string, disciplines: 'plumbing'[], onLeave = false) => ({ record: { ...tari, id, work: { ...tari.work!, disciplines, onLeave } } })
    expect(byFit([person('cuti', ['plumbing'], true), person('lain', []), person('cocok', ['plumbing'])], 'plumbing').map((r) => r.record.id)).toEqual(['cocok', 'lain', 'cuti'])
  })
})
