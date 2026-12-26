import type { PlanPort, ReadPlan, ReadPlanOptions } from '@/application/ports'
import { fitDrawing, sliceTriangles, unitOf, type LineDrawing } from '@/domain/drawing'
import { parseDxf } from '@/domain/dxf'
import { seedCatalog } from './catalogSeed'
import { drawPlan } from './planDrawing'
import { apartmentFloor } from './projectSeed'

const MAX_BYTES = 40 * 1024 * 1024
/** Longest side of the stored image. Enough to read dimension text, small enough to pan smoothly. */
const MAX_PIXELS = 2400

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('This browser can’t open a drawing canvas.')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  return { canvas, context }
}

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The plan image could not be saved.'))), 'image/png'))

async function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } catch {
    throw new Error('The image can’t be opened. Save it again as JPG or PNG.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** What every flat drawing has in common. */
const FLAT = { pages: 1, modelHeight: null }

async function readImage(file: Blob): Promise<ReadPlan> {
  const image = await loadImage(file)
  const k = Math.min(1, MAX_PIXELS / Math.max(image.naturalWidth, image.naturalHeight))
  const { canvas, context } = canvasOf(image.naturalWidth * k, image.naturalHeight * k)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return { image: await toBlob(canvas), width: canvas.width, height: canvas.height, mmPerPx: null, ...FLAT }
}

async function readPdf(file: Blob, page: number): Promise<ReadPlan> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const loading = pdfjs.getDocument({ data: await file.arrayBuffer() })
  try {
    const pdf = await loading.promise
    const sheet = await pdf.getPage(Math.min(page, pdf.numPages))
    const base = sheet.getViewport({ scale: 1 })
    const viewport = sheet.getViewport({ scale: MAX_PIXELS / Math.max(base.width, base.height) })
    const { canvas } = canvasOf(viewport.width, viewport.height)
    await sheet.render({ canvas, viewport }).promise
    return { image: await toBlob(canvas), width: canvas.width, height: canvas.height, mmPerPx: null, pages: pdf.numPages, modelHeight: null }
  } catch {
    throw new Error('The PDF can’t be opened. Check that it has no password, then try again.')
  } finally {
    await loading.destroy()
  }
}

async function drawLines(drawing: LineDrawing): Promise<ReadPlan> {
  const mmPerPx = Math.max(drawing.width, drawing.height) / MAX_PIXELS
  const { canvas, context } = canvasOf(drawing.width / mmPerPx, drawing.height / mmPerPx)
  context.strokeStyle = '#111'
  context.lineWidth = 2
  context.beginPath()
  for (const [a, b] of drawing.segments) {
    context.moveTo(a.x / mmPerPx, a.y / mmPerPx)
    context.lineTo(b.x / mmPerPx, b.y / mmPerPx)
  }
  context.stroke()
  return { image: await toBlob(canvas), width: canvas.width, height: canvas.height, mmPerPx, ...FLAT }
}

async function readGlb(file: Blob, cut: number): Promise<ReadPlan> {
  const [THREE, { GLTFLoader }] = await Promise.all([import('three'), import('three/examples/jsm/loaders/GLTFLoader.js')])
  const { scene } = await new GLTFLoader().parseAsync(await file.arrayBuffer(), '').catch(() => {
    throw new Error('The GLB file can’t be opened. Export it again as GLB without Draco compression.')
  })
  const box = new THREE.Box3().setFromObject(scene)
  if (box.isEmpty()) throw new Error('This GLB file contains no objects.')
  const size = box.getSize(new THREE.Vector3())
  const mm = unitOf(Math.max(size.x, size.z))
  const segments: LineDrawing['segments'] = []
  const point = new THREE.Vector3()
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const geometry = o.geometry as import('three').BufferGeometry
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    const source = flat.getAttribute('position')
    const world = new Float64Array(source.count * 3)
    for (let i = 0; i < source.count; i++) point.fromBufferAttribute(source, i).applyMatrix4(o.matrixWorld).multiplyScalar(mm).toArray(world, i * 3)
    for (const segment of sliceTriangles(world, box.min.y * mm + cut)) segments.push(segment)
  })
  if (segments.length === 0) throw new Error(`Nothing at a height of ${cut} mm. Choose another cut height.`)
  return { ...(await drawLines(fitDrawing(segments))), modelHeight: Math.round(size.y * mm) }
}

export const planReader: PlanPort = {
  async read(file, { page = 1, cut = 1200 }: ReadPlanOptions = {}) {
    if (file.size > MAX_BYTES) throw new Error('The file is over 40 MB. Make it smaller first.')
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    if (extension === 'dxf') return drawLines(parseDxf(await file.text()))
    if (extension === 'pdf') return readPdf(file, page)
    if (extension === 'glb') return readGlb(file, cut)
    if (['jpg', 'jpeg', 'png', 'webp'].includes(extension)) return readImage(file)
    if (['dwg', 'skp', 'rvt'].includes(extension)) throw new Error(`Only its own application can open .${extension} files. Export it to DXF, PDF or GLB first.`)
    throw new Error(`.${extension} files are not supported yet. Use JPG, PNG, WebP, PDF, DXF or GLB.`)
  },
  // The sample arrives without a scale, so calibration works the same as with a real upload.
  async sample() {
    const { image, width, height } = drawPlan(apartmentFloor(seedCatalog()))
    return { image, width, height, mmPerPx: null, ...FLAT }
  },
  async pixels(blob, width, height) {
    const image = await loadImage(blob)
    const { canvas, context } = canvasOf(width, height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return context.getImageData(0, 0, canvas.width, canvas.height)
  },
}
