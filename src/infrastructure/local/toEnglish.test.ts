import { expect, it } from 'vitest'
import { toEnglish } from './toEnglish'

it('translates what the app wrote and keeps what people typed', () => {
  expect(toEnglish({ name: 'Rumah Uji Kemang', type: 'Rumah tinggal', needs: 'Dapur harus dekat ruang makan', targetBudget: 95_000_000, floors: [{ name: 'Lantai 2', rooms: [{ name: 'Ruang 3' }, { name: 'Dapur' }] }] }))
    .toEqual({ name: 'Rumah Uji Kemang', type: 'House', needs: 'Dapur harus dekat ruang makan', targetBudget: 95_000_000, floors: [{ name: 'Floor 2', rooms: [{ name: 'Room 3' }, { name: 'Kitchen' }] }] })
})

it('translates the lines of a locked estimate', () => {
  expect(toEnglish(['Titik wastafel', 'Pintu baru', 'Tebal 100 mm', 'Pipa air kotor 4"', 'Kabel stop kontak 3×2,5 mm²', '2400 × 580 × 850 mm, Plywood 18 mm, HPL putih doff']))
    .toEqual(['Washbasin point', 'New door', '100 mm thick', 'Waste pipe 4"', 'Outlet cable 3×2.5 mm²', '2400 × 580 × 850 mm, Plywood 18 mm, HPL matte white'])
})

it('translates edit notes in the changelog', () => {
  expect(toEnglish({ changes: [{ label: 'Dinding 3.200 mm', detail: 'dipindah, tebal 100 mm jadi 150 mm' }, { label: 'Jalur air bersih', detail: 'rute diganti, tinggi 2.800 mm jadi 3.000 mm' }] }))
    .toEqual({ changes: [{ label: 'Wall 3,200 mm', detail: 'moved, thickness 100 mm to 150 mm' }, { label: 'Cold water line', detail: 'route replaced, height 2,800 mm to 3,000 mm' }] })
})

it.each([
  ['Margin 20% jadi 21%, PPN 11% jadi 12%', 'Margin 20% to 21%, VAT 11% to 12%'],
  ['Lokasi Cipete, Jakarta Selatan jadi Depok, Gaya Tropis jadi Japandi', 'Location Cipete, South Jakarta to Depok, Style Tropical to Japandi'],
  ['Target budget Rp 95.000.000 jadi Rp 200.000.000, Kebutuhan ruang ditulis ulang', 'Target budget Rp 95,000,000 to Rp 200,000,000, Room needs rewritten'],
  ['Dimas masuk. Joko, Laras keluar', 'Dimas joined. Joko, Laras left'],
  ['Klien minta dapur dibuka', 'Klien minta dapur dibuka'],
])('translates the log note %s', (from, to) => {
  expect(toEnglish({ detail: from })).toEqual({ detail: to })
  expect(toEnglish({ detail: to })).toEqual({ detail: to })
})
