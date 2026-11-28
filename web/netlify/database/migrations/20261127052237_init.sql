CREATE TABLE "attempts" (
	"scope" text NOT NULL,
	"day" date NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "attempts_scope_day_pk" PRIMARY KEY("scope","day")
);
--> statement-breakpoint
CREATE TABLE "batches" (
	"id" text PRIMARY KEY NOT NULL,
	"sku_code" text NOT NULL,
	"warehouse_code" text NOT NULL,
	"qty_cartons" integer NOT NULL,
	"expiry_date" date NOT NULL,
	"damaged" boolean NOT NULL,
	"received_date" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text DEFAULT 'shared' NOT NULL,
	"warehouse_code" text NOT NULL,
	"date" date NOT NULL,
	"slot" smallint NOT NULL,
	"sj_code" text NOT NULL,
	"driver_name" text NOT NULL,
	"phone" text NOT NULL,
	"plate" text NOT NULL,
	"photo_truck_key" text,
	"photo_doc_key" text,
	"gate_pass" text NOT NULL,
	"status" text NOT NULL,
	"wa_status" text NOT NULL,
	"wa_text" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_wh_date_slot_scope_uq" UNIQUE("warehouse_code","date","slot","scope"),
	CONSTRAINT "bookings_sj_scope_uq" UNIQUE("sj_code","scope"),
	CONSTRAINT "bookings_slot_check" CHECK ("bookings"."slot" in (1, 2))
);
--> statement-breakpoint
CREATE TABLE "cycle_counts" (
	"warehouse_code" text NOT NULL,
	"sku_code" text NOT NULL,
	"count_date" date NOT NULL,
	"system_qty" integer NOT NULL,
	"physical_qty" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "demand_daily" (
	"date" date NOT NULL,
	"warehouse_code" text NOT NULL,
	"sku_code" text NOT NULL,
	"cartons" integer NOT NULL,
	CONSTRAINT "demand_daily_date_warehouse_code_sku_code_pk" PRIMARY KEY("date","warehouse_code","sku_code")
);
--> statement-breakpoint
CREATE TABLE "distances" (
	"from_code" text NOT NULL,
	"to_code" text NOT NULL,
	"km" numeric NOT NULL,
	CONSTRAINT "distances_from_code_to_code_pk" PRIMARY KEY("from_code","to_code")
);
--> statement-breakpoint
CREATE TABLE "factories" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"sj_code" text NOT NULL,
	"warehouse_code" text NOT NULL,
	"receipt_date" date NOT NULL,
	"qty_received" integer NOT NULL,
	"qty_damaged" integer NOT NULL,
	"qty_returned" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rejections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text DEFAULT 'shared' NOT NULL,
	"warehouse_code" text NOT NULL,
	"date" date NOT NULL,
	"plate" text NOT NULL,
	"driver_name" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "routes" (
	"id" text PRIMARY KEY NOT NULL,
	"factory_code" text NOT NULL,
	"warehouse_code" text NOT NULL,
	"distance_km" numeric NOT NULL,
	"target_hours" numeric NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipments" (
	"sj_code" text PRIMARY KEY NOT NULL,
	"factory_code" text NOT NULL,
	"warehouse_code" text NOT NULL,
	"route_id" text NOT NULL,
	"planned_date" date NOT NULL,
	"departed_at" timestamp with time zone,
	"arrived_at" timestamp with time zone,
	"target_hours" numeric NOT NULL,
	"demo" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skus" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"zone" text NOT NULL,
	"shelf_life_days" integer NOT NULL,
	"unit_cost_rp" integer NOT NULL,
	"pack" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "temperature_readings" (
	"warehouse_code" text NOT NULL,
	"zone" text NOT NULL,
	"ts" timestamp with time zone NOT NULL,
	"celsius" numeric NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouses" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "temperature_readings_wh_zone_ts_idx" ON "temperature_readings" USING btree ("warehouse_code","zone","ts");