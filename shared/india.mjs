const IST_OFFSET_MS = 330 * 60_000
const LAKH = 100_000

// Return a local calendar value, never a UTC timestamp for storage.
/** @param {Date} instant */
export function istDateTime(instant) {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 19)
}

/** @param {Date} instant */
export function istDay(instant) {
  return istDateTime(instant).slice(0, 10)
}

export function istMonth(instant = new Date()) {
  return istDay(instant).slice(0, 7)
}

/** @param {string} month Validated YYYY-MM */
export function istMonthBounds(month) {
  const [year, number] = month.split('-').map(Number)
  return {
    start: new Date(Date.UTC(year, number - 1, 1) - IST_OFFSET_MS),
    end: new Date(Date.UTC(year, number, 1) - IST_OFFSET_MS),
  }
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

/** @param {number} amount */
export function formatRupees(amount) {
  return '₹' + inr.format(amount)
}

/** @param {number} amount */
export function compactRupees(amount) {
  if (amount < LAKH) return formatRupees(amount)
  return '₹' + Number((amount / LAKH).toFixed(2)) + 'L'
}
