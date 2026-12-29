BEGIN;

CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "barcode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "size" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "referencePrice" INTEGER NOT NULL,
    "weeklyPrices" INTEGER[] NOT NULL,
    "co2Grams" INTEGER NOT NULL,
    "packagingGrams" INTEGER NOT NULL,
    "recycledPercent" INTEGER NOT NULL,
    "localPercent" INTEGER NOT NULL,
    "fairTrade" BOOLEAN NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "products_price_check" CHECK ("price" >= 1 AND "referencePrice" >= 1),
    CONSTRAINT "products_weekly_prices_check" CHECK (
        cardinality("weeklyPrices") = 4
        AND array_lower("weeklyPrices", 1) = 1
        AND array_position("weeklyPrices", NULL) IS NULL
        AND "weeklyPrices"[1] = "price"
        AND 1 <= ALL ("weeklyPrices")
    ),
    CONSTRAINT "products_metrics_check" CHECK (
        "co2Grams" >= 0
        AND "packagingGrams" >= 0
        AND "recycledPercent" BETWEEN 0 AND 100
        AND "localPercent" BETWEEN 0 AND 100
    )
);

CREATE UNIQUE INDEX "products_barcode_key" ON "products"("barcode");

COMMIT;
