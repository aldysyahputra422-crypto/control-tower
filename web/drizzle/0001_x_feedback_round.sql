CREATE TABLE "advice_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text NOT NULL,
	"advice_key" text NOT NULL,
	"status" text NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "advice_actions_status_check" CHECK ("advice_actions"."status" in ('dikerjakan', 'selesai'))
);
--> statement-breakpoint
CREATE TABLE "defrost_schedules" (
	"warehouse_code" text NOT NULL,
	"zone" text NOT NULL,
	"start_time" text NOT NULL,
	"minutes" integer NOT NULL,
	CONSTRAINT "defrost_schedules_warehouse_code_zone_start_time_pk" PRIMARY KEY("warehouse_code","zone","start_time")
);
--> statement-breakpoint
CREATE TABLE "lot_holds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text NOT NULL,
	"lot_code" text NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lot_holds_scope_lot_uq" UNIQUE("scope","lot_code")
);
--> statement-breakpoint
-- Kolom NOT NULL baru pada tabel yang sudah berisi: isi sementara '' lalu lepas default.
-- Data lama terhapus oleh reseed otomatis (sidik jari seed berubah) sebelum dipakai.
ALTER TABLE "batches" ADD COLUMN "lot_code" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "batches" ALTER COLUMN "lot_code" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "batches" ADD COLUMN "factory_code" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "batches" ALTER COLUMN "factory_code" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "batches" ADD COLUMN "sj_code" text;--> statement-breakpoint
CREATE INDEX "advice_actions_scope_key_idx" ON "advice_actions" USING btree ("scope","advice_key");--> statement-breakpoint
CREATE INDEX "batches_lot_code_idx" ON "batches" USING btree ("lot_code");