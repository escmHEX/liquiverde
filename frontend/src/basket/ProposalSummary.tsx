import { Leaf, PiggyBank } from '../icons'
import type { Store } from '../store'
import { Carbon, CarbonValue, ScoreValue } from './Impact'
import Hint from './Hint'
import './proposal.css'

export interface PurchaseTotals {
  totalCost: number
  savings: number
  totalCo2Grams: number
  score: number
  min: number
  max: number
}

const points = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 })
const weight = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 3 })

function Change({ gain, amount }: { gain: number; amount: string }) {
  if (!gain) return <span className="proposal-delta">Sin cambio</span>
  return <span className={'proposal-delta ' + (gain > 0 ? 'gain' : 'loss')}>{amount}</span>
}

export default function Summary({
  result,
  store,
  pointDelta,
  gramsSaved,
}: {
  result: PurchaseTotals
  store: Store
  pointDelta: number
  gramsSaved: number
}) {
  const difference = Math.abs(gramsSaved)
  const emissions = difference < 1000 ? difference + ' g' : weight.format(difference / 1000) + ' kg'
  const magnitude = Math.abs(pointDelta)
  return (
    <div aria-live="polite">
      <dl className="purchase-cost">
        <div className="purchase-saving">
          <dt>
            <PiggyBank size={25} />
            {result.savings < 0 ? 'Costo extra' : result.savings > 0 ? 'Ahorras' : 'Ahorro'}
          </dt>
          <dd>{store.money(Math.abs(result.savings))}</dd>
        </div>
        <div className="purchase-total">
          <dt>Total de la compra</dt>
          <dd>{store.money(result.totalCost)}</dd>
        </div>
      </dl>
      <dl className="purchase-impact">
        <div>
          <dt>
            <Leaf className="green-leaf" size={21} /> Sostenibilidad
          </dt>
          <dd>
            <ScoreValue score={result.score} />
            <Change
              gain={pointDelta}
              amount={
                points.format(magnitude) +
                (magnitude === 1 ? ' punto ' : ' puntos ') +
                (pointDelta > 0 ? 'más' : 'menos')
              }
            />
          </dd>
        </div>
        <div>
          <dt>
            <Carbon size={21} /> Huella estimada
            <Hint label="Qué significa CO2e">
              La huella se mide en dióxido de carbono equivalente. Una huella menor significa menos
              emisiones para la misma compra.
            </Hint>
          </dt>
          <dd>
            <CarbonValue grams={result.totalCo2Grams} min={result.min} max={result.max} />
            <Change gain={gramsSaved} amount={emissions + (gramsSaved > 0 ? ' menos' : ' más')} />
          </dd>
        </div>
      </dl>
    </div>
  )
}
