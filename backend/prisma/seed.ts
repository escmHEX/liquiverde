import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { environmentalRanks } from '@liquiverde/shared/src/environment'
import { score } from '../src/optimization/scoring'
import { productSchema } from '../src/contracts/schemas'

const prisma = new PrismaClient()

async function seed() {
  const source = await readFile(join(__dirname, 'products.json'), 'utf8')
  const products = productSchema.array().nonempty().parse(JSON.parse(source))

  const ranks = environmentalRanks(products.map((item) => ({ ...item, score: score(item) })))
  const data = products.map((item) => ({ ...item, environmentRank: ranks.get(item.id)! }))

  const { count } = await prisma.$transaction(async (transaction) => {
    // Apply one complete version at a time, including removing superseded products.
    await transaction.$executeRaw`LOCK TABLE "products" IN SHARE ROW EXCLUSIVE MODE`
    await transaction.product.deleteMany()
    return transaction.product.createMany({ data })
  })

  console.log(`Seeded ${count} products.`)
}

async function main() {
  try {
    await seed()
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
