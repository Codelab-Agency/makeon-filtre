ALTER TABLE "filters" DROP CONSTRAINT "filters_appliance_location_fk";
--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "cui" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "billing_address" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "details_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "position" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "filters" ADD CONSTRAINT "filters_appliance_location_fk" FOREIGN KEY ("appliance_id","location_id") REFERENCES "public"."appliances"("id","location_id") ON DELETE restrict ON UPDATE cascade;