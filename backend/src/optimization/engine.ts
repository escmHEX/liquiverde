import type { OptimizationRequest, OptimizationResult, Product } from '@liquiverde/shared'
import { score } from './scoring'

export { score }

export class UnknownProductError extends RangeError {}

interface Option {
  product: Product
  rating: number
}

interface Line {
  original: Product
  quantity: number
  options: Option[]
  minimum: number
}

interface Path {
  option: Option
  next?: Path
}

interface State {
  cost: number
  points: number
  emissions: number
  changes: number
  path?: Path
}

function prepare(items: OptimizationRequest['items'], products: Product[]) {
  const byId = new Map(products.map((product) => [product.id, product]))
  const groups = new Map<string, Option[]>()
  const originals = items.map(({ productId }) => {
    const product = byId.get(productId)
    if (!product) throw new UnknownProductError(productId)
    if (!groups.has(product.groupId)) groups.set(product.groupId, [])
    return product
  })
  for (const product of products) {
    groups.get(product.groupId)?.push({ product, rating: score(product) })
  }

  let minimumCost = 0
  let costRange = 0
  let pointsRange = 0
  const lines: Line[] = originals.map((original, index) => {
    const quantity = items[index].quantity
    const options = groups.get(original.groupId)!
    const prices = options.map((option) => option.product.price)
    const ratings = options.map((option) => option.rating)
    const minimum = Math.min(...prices) * quantity
    minimumCost += minimum
    costRange += Math.max(...prices) * quantity - minimum
    pointsRange += (Math.max(...ratings) - Math.min(...ratings)) * quantity
    return { original, quantity, options, minimum }
  })
  return { lines, minimumCost, costRange, pointsRange }
}

// At equal points, a cheaper suffix always wins. If even the first product ID
// matches, both candidates used the same unique state for the remaining score.
function prefer(candidate: State, current: State): boolean {
  if (candidate.cost !== current.cost) return candidate.cost < current.cost
  if (candidate.emissions !== current.emissions) return candidate.emissions < current.emissions
  if (candidate.changes !== current.changes) return candidate.changes < current.changes
  return candidate.path!.option.product.id < current.path!.option.product.id
}

function extend(frontier: State[], line: Line, limit: number): State[] {
  const byPoints = new Array<State | undefined>(frontier[0].points + 100 * line.quantity + 1)
  for (const option of line.options) {
    const { product, rating } = option
    const price = line.quantity * product.price
    const points = line.quantity * rating
    const emissions = line.quantity * product.co2Grams
    const change = Number(product.id !== line.original.id)
    for (const tail of frontier) {
      const cost = price + tail.cost
      if (cost > limit) continue
      const candidate: State = {
        cost,
        points: points + tail.points,
        emissions: emissions + tail.emissions,
        changes: change + tail.changes,
        path: { option, next: tail.path },
      }
      const current = byPoints[candidate.points]
      if (!current || prefer(candidate, current)) byPoints[candidate.points] = candidate
    }
  }

  // In descending score order, keep only strict improvements in cost.
  const result: State[] = []
  let lowest = Infinity
  for (let points = byPoints.length - 1; points >= 0; points--) {
    const state = byPoints[points]
    if (state && state.cost < lowest) {
      result.push(state)
      lowest = state.cost
    }
  }
  return result
}

function solve(basket: ReturnType<typeof prepare>, request: OptimizationRequest): State {
  const { lines, minimumCost, costRange, pointsRange } = basket
  const priority = request.priority ?? 'savings'
  const limit = priority === 'savings' ? minimumCost : Math.max(minimumCost, request.budget)
  let frontier: State[] = [{ cost: 0, points: 0, emissions: 0, changes: 0 }]
  let reserved = minimumCost
  // Build suffixes, reserving the cheapest possible completion for the prefix.
  for (let i = lines.length - 1; i >= 0; i--) {
    reserved -= lines[i].minimum
    frontier = extend(frontier, lines[i], limit - reserved)
  }

  if (priority === 'sustainability') return frontier[0]
  // The frontier's final state is the cheapest. Keep it on equal utility.
  let best = frontier[frontier.length - 1]
  if (priority === 'balanced') {
    const costSpan = BigInt(costRange)
    const pointsSpan = BigInt(pointsRange)
    const utility = (state: State) =>
      BigInt(state.points) * costSpan - BigInt(state.cost) * pointsSpan
    let highest = utility(best)
    for (let i = frontier.length - 2; i >= 0; i--) {
      const candidate = frontier[i]
      const value = utility(candidate)
      if (value > highest) {
        highest = value
        best = candidate
      }
    }
  }
  return best
}

function schedule(product: Product, quantity: number): OptimizationResult['plan'][number] {
  const prices = product.weeklyPrices
  let index = 0
  for (let i = 1; i < prices.length; i++) {
    if (prices[i] < prices[index]) index = i
  }
  return { productId: product.id, quantity, week: index + 1, cost: quantity * prices[index] }
}

/** Receives a validated request and an authoritative catalog snapshot. */
export function optimize(request: OptimizationRequest, products: Product[]): OptimizationResult {
  const basket = prepare(request.items, products)
  const selected = solve(basket, request)
  const items: OptimizationResult['items'] = []
  const plan: OptimizationResult['plan'] = []
  let originalCost = 0
  let originalCo2Grams = 0
  for (let step = selected.path; step; step = step.next) {
    const { original, quantity } = basket.lines[items.length]
    const { product, rating } = step.option
    originalCost += original.price * quantity
    originalCo2Grams += original.co2Grams * quantity
    items.push({ originalId: original.id, productId: product.id, quantity, score: rating })
    plan.push(schedule(product, quantity))
  }
  return {
    feasible: basket.minimumCost <= request.budget,
    minimumCost: basket.minimumCost,
    originalCost,
    totalCost: selected.cost,
    savings: originalCost - selected.cost,
    originalCo2Grams,
    totalCo2Grams: selected.emissions,
    items,
    plan,
  }
}
