const idr = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 })
const fixed2 = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const oneDigit = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 })
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export const number = (value: number) => decimal.format(value)
export const rupiah = (value: number) => `${value < 0 ? '-' : ''}Rp ${idr.format(Math.abs(value))}`
export const signedRupiah = (value: number) => (value > 0 ? `+${rupiah(value)}` : rupiah(value))

/** Rp 485.2M or Rp 1.2B, for tiles where the full number does not fit. */
export function rupiahShort(value: number) {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1e9) return `${sign}Rp ${decimal.format(abs / 1e9)}B`
  if (abs >= 1e6) return `${sign}Rp ${oneDigit.format(abs / 1e6)}M`
  return rupiah(value)
}

/** "1 project", "3 projects". */
export const plural = (count: number, word: string) => `${number(count)} ${word}${count === 1 ? '' : 's'}`

export const percent = (ratio: number) => `${oneDigit.format(ratio * 100)}%`
export const meters = (mm: number) => `${fixed2.format(mm / 1000)} m`
export const squareMeters = (m2: number) => `${fixed2.format(m2)} m²`
/** Takes a timestamp or a calendar day. A bare day is read as local midnight, so it never slips to the day before. */
export const date = (iso: string) => day.format(new Date(iso.length === 10 ? `${iso}T00:00` : iso))

/** "Rp 1,250,000", "1.250.000", "1250000" and "1.250.000,50" all read as a number. A dot or comma before three digits groups thousands, since no amount here has three decimals. Empty reads as zero. */
export function parseAmount(text: string): number {
  const plain = text.replace(/rp\.?|\s/gi, '')
  if (!/^-?[\d.,]*$/.test(plain)) return NaN
  return Number(plain.replace(/(?<=[1-9]\d*|[.,]\d{3})[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'))
}
