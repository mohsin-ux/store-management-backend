-- Current-month sales target per store (single value, no history)
ALTER TABLE "stores" ADD COLUMN "monthlyTarget" DECIMAL(12,2) NOT NULL DEFAULT 0;
