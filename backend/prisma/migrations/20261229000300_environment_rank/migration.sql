-- The catalog import populates ranks for the complete product snapshot.
ALTER TABLE "products" ADD COLUMN "environmentRank" INTEGER NOT NULL DEFAULT 0;
