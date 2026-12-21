ALTER TABLE "orders" ADD COLUMN "shipped_notice_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipped_notice" jsonb;