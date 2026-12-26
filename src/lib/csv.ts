type Cell = string | number

/** Excel in an Indonesian locale splits on semicolons; the BOM keeps accents intact. */
export function toCsv(rows: readonly (readonly Cell[])[]): string {
  const cell = (value: Cell) => {
    // A leading = + - @ in text would run as a formula when the file opens.
    const text = typeof value === 'number' ? String(value).replace('.', ',') : value.replace(/^[=+\-@]/, "'$&")
    return /[";\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  return `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\n')}`
}

/** Reads a CSV into rows, splitting on whichever of `;`, `,` or tab the first line uses most. Blank rows drop out. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '')
  const first = clean.split('\n', 1)[0]!
  const separator = [';', ',', '\t'].toSorted((a, b) => first.split(b).length - first.split(a).length)[0]!
  const rows: string[][] = [['']]
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!
    const row = rows.at(-1)!
    if (quoted) {
      if (c !== '"') row[row.length - 1] += c
      else if (clean[i + 1] === '"') {
        row[row.length - 1] += '"'
        i++
      } else quoted = false
    } else if (c === '"') quoted = true
    else if (c === separator) row.push('')
    else if (c === '\n') rows.push([''])
    else if (c !== '\r') row[row.length - 1] += c
  }
  // toCsv puts an apostrophe before text that a spreadsheet would run as a formula.
  return rows.filter((row) => row.some((cell) => cell.trim())).map((row) => row.map((cell) => cell.replace(/^'(?=[=+\-@])/, '')))
}
