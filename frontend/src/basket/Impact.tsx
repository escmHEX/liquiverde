import { Cloud, Leaf } from '../icons'
import type { Item } from '../store'
import './impact.css'

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 3 })

const scoreLevels = { red: 'bajo', orange: 'medio', green: 'alto' }
const emissionLevels = {
  neutral: 'Sin variación entre alternativas',
  green: 'Emisiones bajas entre las alternativas',
  orange: 'Emisiones intermedias entre las alternativas',
  red: 'Emisiones altas entre las alternativas',
}

type CarbonRange = { min: number; max: number }

// Shop replaces its memoized catalog when the page, basket or detail changes.
// Index the snapshot just once without retaining earlier pages.
const ranges = new WeakMap<Item[], Map<string, CarbonRange>>()

export function carbonRange(item: Item, catalog: Item[]): CarbonRange {
  let groups = ranges.get(catalog)
  if (!groups) {
    groups = new Map<string, CarbonRange>()
    for (const { groupId, co2Grams } of catalog) {
      const range = groups.get(groupId)
      if (range) {
        range.min = Math.min(range.min, co2Grams)
        range.max = Math.max(range.max, co2Grams)
      } else {
        groups.set(groupId, { min: co2Grams, max: co2Grams })
      }
    }
    ranges.set(catalog, groups)
  }
  return groups.get(item.groupId) ?? { min: item.co2Grams, max: item.co2Grams }
}

export function Carbon({ size = 18 }: { size?: number }) {
  return <Cloud className="co2-icon" size={size} strokeWidth={2.1} />
}

export function ScoreValue({ score }: { score: number }) {
  const tone = score < 40 ? 'red' : score <= 60 ? 'orange' : 'green'
  const label = `${score} de 100, puntaje ${scoreLevels[tone]}`
  return (
    <b className={`impact-number impact-${tone}`} role="img" aria-label={label} title={label}>
      {score}/100
    </b>
  )
}

export function CarbonValue({ grams, min, max }: { grams: number } & CarbonRange) {
  const span = max - min
  const offset = 3 * (grams - min)
  const tone = !span ? 'neutral' : offset <= span ? 'green' : offset <= 2 * span ? 'orange' : 'red'
  const level = emissionLevels[tone]
  const kilograms = grams >= 1000
  const amount = number.format(kilograms ? grams / 1000 : grams)
  const unit = kilograms ? 'kg' : 'g'
  const label = `${amount} ${unit} de CO₂ equivalente. ${level}`
  return (
    <span className="impact-carbon" role="img" aria-label={label} title={label}>
      <b className={`impact-number impact-${tone}`}>{amount}</b> {unit} CO₂e
    </span>
  )
}

export function Indicators({ item, catalog }: { item: Item; catalog: Item[] }) {
  return (
    <span className="indicators">
      <span>
        <Leaf size={16} className="green-leaf" />
        <span>
          <ScoreValue score={item.score} /> en sostenibilidad
        </span>
      </span>
      <span>
        <Carbon size={16} />
        <CarbonValue grams={item.co2Grams} {...carbonRange(item, catalog)} />
      </span>
    </span>
  )
}
