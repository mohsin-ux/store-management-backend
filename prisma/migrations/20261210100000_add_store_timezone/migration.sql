-- Per-store IANA timezone (used for daily/monthly reports)
ALTER TABLE "stores" ADD COLUMN "timezone" VARCHAR(50) NOT NULL DEFAULT 'Asia/Karachi';
