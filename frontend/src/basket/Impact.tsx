import { Cloud, Leaf } from '../icons'
import './impact.css'

const grams = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 3 })

export function footprint(amount: number) {
  const value = amount >= 1000 ? grams.format(amount / 1000) + ' kg' : grams.format(amount) + ' g'
  return value + ' CO₂e'
}

export function Carbon({ size = 18 }: { size?: number }) {
  return <Cloud className="co2-icon" size={size} strokeWidth={2.1} />
}

export function Indicators({ score, co2Grams }: { score: number; co2Grams: number }) {
  return (
    <span className="indicators">
      <span>
        <Leaf size={16} className="green-leaf" />
        {score}/100 en sostenibilidad
      </span>
      <span>
        <Carbon size={16} />
        {footprint(co2Grams)}
      </span>
    </span>
  )
}
