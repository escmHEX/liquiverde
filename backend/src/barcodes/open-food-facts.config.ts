export const openFoodFacts = {
  origin: 'https://world.openfoodfacts.org',
  userAgent: 'LiquiVerde/0.1 (https://github.com/escmHEX/liquiverde)',
  timeoutMs: 3_000,
  // The provider permits 15 reads per minute per IP, including product page visits.
  requestsPerWindow: 10,
  windowMs: 60_000,
} as const
