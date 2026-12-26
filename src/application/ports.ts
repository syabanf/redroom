import type { Catalog } from '@/domain/catalog'
import type { Finance } from '@/domain/finance'
import type { MasterData } from '@/domain/master'
import type { CompanySettings, Project } from '@/domain/project'

export interface Clock {
  now(): string
}

export interface ProjectPort {
  list(): Promise<Project[]>
  get(id: string): Promise<Project | null>
  save(project: Project): Promise<void>
  remove(id: string): Promise<void>
}

export interface CatalogPort {
  get(): Promise<Catalog>
  save(catalog: Catalog): Promise<void>
}

export interface MasterPort {
  get(): Promise<MasterData>
  save(master: MasterData): Promise<void>
}

export interface FinancePort {
  get(): Promise<Finance>
  save(finance: Finance): Promise<void>
}

export interface SettingsPort {
  get(): Promise<CompanySettings>
  save(settings: CompanySettings): Promise<void>
}

/** Plan images and GLB models. */
export interface FilePort {
  put(file: Blob): Promise<string>
  get(id: string): Promise<Blob | null>
  remove(id: string): Promise<void>
}

export interface ReadPlan {
  image: Blob
  width: number
  height: number
  /** Known only when the file carries real units, as DXF and GLB do. */
  mmPerPx: number | null
  /** Sheets in a PDF, otherwise 1. */
  pages: number
  /** Total height of a 3D model in millimetres, or null for a drawing. */
  modelHeight: number | null
}

export interface ReadPlanOptions {
  page?: number
  /** Where a 3D model is cut, in millimetres above its lowest point. */
  cut?: number
}

export interface PlanPort {
  /** Turns a picture, PDF page, DXF or a section through a GLB model into one image. */
  read(file: File, options?: ReadPlanOptions): Promise<ReadPlan>
  sample(): Promise<ReadPlan>
  pixels(image: Blob, width: number, height: number): Promise<{ data: Uint8ClampedArray; width: number; height: number }>
}

/** Which account uses this browser. */
export interface SessionPort {
  get(): string | null
  set(accountId: string | null): void
  /** Calls back when any tab signs in or out. Returns the function that stops it. */
  onChange(listener: () => void): () => void
}

export interface Ports {
  clock: Clock
  projects: ProjectPort
  catalog: CatalogPort
  master: MasterPort
  finance: FinancePort
  settings: SettingsPort
  files: FilePort
  session: SessionPort
  plans: PlanPort
  /** Clears stored data and brings back the sample projects. */
  reset(): Promise<void>
}
