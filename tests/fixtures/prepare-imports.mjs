import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const output = mkdtempSync(join(tmpdir(), 'followflow-imports-'))
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date())
const dayMs = 86400000

// Shift the sample calendar as a unit, preserving IST clock times and date formats.
function shiftDate(date) {
  const dmy = date.indexOf('-') === 2
  const iso = dmy ? date.split('-').reverse().join('-') : date
  const offset = Date.parse(iso) - Date.parse('2026-12-14')
  const shifted = new Date(Date.parse(today) + (offset < 0 ? -dayMs : offset))
    .toISOString().slice(0, 10)
  return dmy ? shifted.split('-').reverse().join('-') : shifted
}

for (const name of ['leads.csv', 'preview-only.csv', 'leads-dmy.csv']) {
  const sample = readFileSync(new URL('./imports/' + name, import.meta.url), 'utf8')
  const dated = sample.replace(/(?:\d{4}-\d{2}-\d{2}|\d{2}-\d{2}-\d{4})(?= \d{2}:\d{2}\r?$)/gm, shiftDate)
  writeFileSync(join(output, name), dated)
}
console.log(output)
