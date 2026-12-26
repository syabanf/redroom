/** Redroom first wrote its own texts in Indonesian. This turns the ones already stored in a browser into English and leaves what people typed. */
import words from './english.json'

const WORDS = new Map(Object.entries(words))
const LOWER = new Map([...WORDS].map(([from, to]) => [from.toLowerCase(), to]))
const word = (text: string) => WORDS.get(text) ?? LOWER.get(text) ?? text
const thousands = (text: string) => text.replace(/(?<=\d)\.(?=\d{3}\b)/g, ',')

/** Texts built around a number or a name. */
const BUILT: [RegExp, (...parts: string[]) => string][] = [
  [/^Lantai (\d+)$/, (n) => `Floor ${n}`],
  [/^Ruang (\d+)$/, (n) => `Room ${n}`],
  [/^Termin (\d+)$/, (n) => `Term ${n}`],
  [/^Revisi (\d+) dikirim$/, (n) => `Revision ${n} sent`],
  [/^Dari revisi (\d+)$/, (n) => `From revision ${n}`],
  [/^Disimpan otomatis sebelum memulihkan revisi (\d+)$/, (n) => `Saved automatically before restoring revision ${n}`],
  [/^Tebal (\d+) mm$/, (n) => `${n} mm thick`],
  [/^Termasuk waste (\d+)%$/, (n) => `Includes ${n}% waste`],
  [/^(Pintu|Jendela) baru$/, (type) => `New ${word(type).toLowerCase()}`],
  [/^Titik ([a-zA-Z ]+)$/, (kind) => `${word(kind)} point`],
  [/^(\d+ × \d+ × \d+ mm), ([^,]+), (.+)$/, (size, board, finish) => `${size}, ${word(board)}, ${finish === 'tanpa finishing' ? 'no finish' : word(finish)}`],
  [/^(Pipa air bersih|Pipa air panas|Pipa air kotor|Kabel penerangan|Kabel stop kontak|Pipa refrigeran AC|Pipa sprinkler) (.+)$/, (work, size) => `${PIPES[work]} ${word(size)}`],
  [/^(.+), (siang|sore|malam)$/, (place, light) => `${english(place)}, ${word(light).toLowerCase()}`],
]
const PIPES: Record<string, string> = { 'Pipa air bersih': 'Cold water pipe', 'Pipa air panas': 'Hot water pipe', 'Pipa air kotor': 'Waste pipe', 'Kabel penerangan': 'Lighting cable', 'Kabel stop kontak': 'Outlet cable', 'Pipa refrigeran AC': 'AC refrigerant pipe', 'Pipa sprinkler': 'Sprinkler pipe' }

function english(text: string): string {
  const known = WORDS.get(text)
  if (known) return known
  for (const [pattern, write] of BUILT) {
    const found = pattern.exec(text)
    if (found) return write(...found.slice(1))
  }
  return text
}

const FACTS: Record<string, string> = { nama: 'name', tinggi: 'height', denah: 'plan', tebal: 'thickness', jenis: 'type', ukuran: 'size', arah: 'direction', finishing: 'finish', 'isi kabinet': 'cabinet contents', lantai: 'floor', dinding: 'wall', plafon: 'ceiling', daya: 'power', rute: 'route', grup: 'circuit', 'tinggi ambang': 'sill height' }
const FACT = new RegExp(`(?<=^|, )(${Object.keys(FACTS).toSorted((a, b) => b.length - a.length).join('|')})(?= )`, 'g')

/** Notes of an edit in the changelog: which part, and what changed on it. */
const partLabel = (text: string) =>
  english(text.replace(/^(Dinding|Pintu|Jendela) ([\d.]+ mm)$/, (_, part: string, size: string) => `${word(part)} ${thousands(size)}`).replace(/^Jalur (.+)$/, (_, system: string) => `${word(system)} line`))
const editNote = (text: string) =>
  WORDS.get(text) ?? thousands(text.replace(FACT, (name) => FACTS[name]!).replace(/(?<=^|, )dipindah(?=,|$)/g, 'moved').replace(/ diganti(?=,|$)/g, ' replaced').replaceAll(' jadi ', ' to '))

const FIELDS: Record<string, string> = { 'Tipe proyek': 'Project type', Nama: 'Name', Klien: 'Client', Lokasi: 'Location', 'Jenis properti': 'Property type', Gaya: 'Style', 'Target budget': 'Target budget', Overhead: 'Overhead', Margin: 'Margin', PPN: 'VAT' }
const FIELD = Object.keys(FIELDS).join('|')
const NEXT_FIELD = new RegExp(`, (?=(?:${FIELD}) .+ jadi |Kebutuhan ruang ditulis ulang)`)
const CHANGED = new RegExp(`^(${FIELD}) (.+) jadi (.+)$`)

/** Notes of a changed brief, price rate or team in the changelog. */
function logNote(text: string): string {
  const team = /^(?:(.+) masuk)?(?:\. )?(?:(.+) keluar)?$/.exec(text)
  if (team && (team[1] || team[2])) return [team[1] && `${team[1]} joined`, team[2] && `${team[2]} left`].filter(Boolean).join('. ')
  const value = (part: string) => (part === 'kosong' ? 'empty' : part.startsWith('Rp ') ? thousands(part) : english(part))
  return text.split(NEXT_FIELD).map((part) => {
    const found = CHANGED.exec(part)
    if (found) return `${FIELDS[found[1]!]} ${value(found[2]!)} to ${value(found[3]!)}`
    return part === 'Kebutuhan ruang ditulis ulang' ? 'Room needs rewritten' : english(part)
  }).join(', ')
}

interface Edit {
  label: string
  detail: string
}

/** Copies a stored record with the app's own texts in English. Files and pictures pass through. */
export function toEnglish<T>(value: T, key = ''): T {
  if (typeof value === 'string') return (key === 'detail' ? logNote(value) : english(value)) as T
  if (Array.isArray(value)) {
    if (key === 'changes') return (value as Edit[]).map((c) => ({ ...c, label: partLabel(c.label), detail: editNote(c.detail) })) as T
    return value.map((v) => toEnglish(v)) as T
  }
  if (value === null || typeof value !== 'object' || value instanceof Blob) return value
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toEnglish(v, k)])) as T
}
