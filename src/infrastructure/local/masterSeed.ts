import type { MasterData, MasterRecord, WorkProfile } from '@/domain/master'

type Row = [name: string, detail: string, phone: string, email: string, address: string]
const build = (prefix: string, rows: Row[]) => rows.map(([name, detail, phone, email, address], i): MasterRecord => ({ id: `${prefix}-${i}`, name, detail, phone, email, address }))

const WORK: Record<string, WorkProfile> = {
  'Ayu Prameswari': { skills: ['Space planning', '3D rendering', 'Custom furniture'], disciplines: ['interior'], employment: 'Permanent', dayRate: 850_000, joined: '2021-03-01', certificates: '', onLeave: false },
  'Dimas Nugroho': { skills: ['Site supervision', 'Clean water pipes', 'Electrical installation'], disciplines: ['interior', 'plumbing', 'electrical'], employment: 'Permanent', dayRate: 950_000, joined: '2019-08-12', certificates: '', onLeave: false },
  'Laras Putri': { skills: ['Cost estimating', 'Working drawings'], disciplines: ['interior', 'architecture'], employment: 'Contract', dayRate: 700_000, joined: '2023-01-09', certificates: '', onLeave: false },
  'Joko Susilo': { skills: ['Custom furniture', 'Waste pipes'], disciplines: ['interior', 'plumbing'], employment: 'Freelance', dayRate: 350_000, joined: '2022-05-16', certificates: '', onLeave: false },
}

/** Phone numbers and addresses are made up; example.com never receives mail. */
export const seedMaster: MasterData = {
  clients: build('client', [
    ['Rina Halim', 'Individual', '0800 0000 001', 'rina@example.com', 'Senopati, South Jakarta'],
    ['PT Artha Digital', 'Company', '021 0000 0011', 'procurement@example.com', 'Kuningan, South Jakarta'],
    ['Bima Santoso', 'Individual', '0800 0000 002', 'bima@example.com', 'Cipete, South Jakarta'],
    ['Sari Wulandari', 'Individual', '0800 0000 003', 'sari@example.com', 'Blok M, South Jakarta'],
  ]),
  employees: build('employee', [
    ['Ayu Prameswari', 'Interior designer', '0800 0000 101', 'ayu@example.com', 'South Jakarta'],
    ['Dimas Nugroho', 'Project manager', '0800 0000 102', 'dimas@example.com', 'Depok'],
    ['Laras Putri', 'Quantity surveyor', '0800 0000 103', 'laras@example.com', 'South Tangerang'],
    ['Joko Susilo', 'Craftsman', '0800 0000 104', '', 'Bekasi'],
  ]).map((record) => ({ ...record, work: WORK[record.name] })),
  suppliers: build('supplier', [
    ['Cahaya Abadi', 'Lamp', '021 0000 0021', 'cahaya@example.com', 'West Jakarta'],
    ['Elektronik Jaya', 'Electronics', '021 0000 0022', 'elektronik@example.com', 'Central Jakarta'],
    ['Granito Sentosa', 'Floor material', '021 0000 0023', 'granito@example.com', 'Tangerang'],
    ['Kantor Prima', 'Office furniture', '021 0000 0024', 'kantor@example.com', 'Bekasi'],
    ['Karya Rotan', 'Furniture', '0231 000 025', 'rotan@example.com', 'Cirebon'],
    ['Kebun Kota', 'Plants', '021 0000 0026', '', 'South Jakarta'],
    ['Lantai Kita', 'Floor material', '021 0000 0027', 'lantai@example.com', 'North Jakarta'],
    ['Rumah Jati', 'Furniture', '0291 000 028', 'jati@example.com', 'Jepara'],
    ['Sanitasi Utama', 'Sanitary ware', '021 0000 0029', 'sanitasi@example.com', 'Tangerang'],
    ['Taco Mitra', 'HPL', '021 0000 0030', 'hpl@example.com', 'Tangerang'],
    ['Tenun Nusantara', 'Fabrics and rugs', '022 0000 0031', 'tenun@example.com', 'Bandung'],
    ['Warna Prima', 'Paint', '021 0000 0032', 'warna@example.com', 'East Jakarta'],
  ]),
}
