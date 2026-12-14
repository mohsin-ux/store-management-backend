-- Cost price for profit tracking
ALTER TABLE "products" ADD COLUMN "costPrice" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- Cost snapshot per sold item
ALTER TABLE "sale_items" ADD COLUMN "unitCost" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- Faster daily/monthly range reports
DROP INDEX "sales_storeId_idx";
CREATE INDEX "sales_storeId_createdAt_idx" ON "sales"("storeId", "createdAt");
