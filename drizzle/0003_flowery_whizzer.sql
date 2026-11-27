CREATE TABLE "appliances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"name" text NOT NULL,
	"installed_on" date NOT NULL,
	"revision_1_on" date,
	"revision_2_on" date,
	"revision_3_on" date,
	"sanitation_on" date,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "filters" ALTER COLUMN "expires_on" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "filters" ADD COLUMN "appliance_id" uuid;--> statement-breakpoint
ALTER TABLE "filters" ADD COLUMN "position" integer;--> statement-breakpoint
ALTER TABLE "appliances" ADD CONSTRAINT "appliances_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appliances_location_idx" ON "appliances" USING btree ("location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "appliances_id_location_unique" ON "appliances" USING btree ("id","location_id");--> statement-breakpoint
ALTER TABLE "filters" ADD CONSTRAINT "filters_appliance_location_fk" FOREIGN KEY ("appliance_id","location_id") REFERENCES "public"."appliances"("id","location_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "filters_appliance_position_unique" ON "filters" USING btree ("appliance_id","position");--> statement-breakpoint
ALTER TABLE "filters" ADD CONSTRAINT "filter_schedule_consistent" CHECK (("filters"."appliance_id" is null and "filters"."position" is null and "filters"."expires_on" is not null) or ("filters"."appliance_id" is not null and "filters"."position" is not null and "filters"."position" between 1 and 6 and "filters"."filter_type_id" is null));