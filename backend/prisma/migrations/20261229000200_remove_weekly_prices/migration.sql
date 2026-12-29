BEGIN;

ALTER TABLE "products"
    DROP CONSTRAINT "products_weekly_prices_check",
    DROP COLUMN "weeklyPrices";

COMMIT;
