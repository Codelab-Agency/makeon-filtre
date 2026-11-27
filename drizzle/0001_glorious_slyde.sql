CREATE TABLE "filter_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"validity_months" integer NOT NULL,
	"description" text,
	"active" boolean DEFAULT true NOT NULL,
	"demo" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "filter_type_validity_range" CHECK ("filter_types"."validity_months" between 1 and 120),
	CONSTRAINT "filter_type_name_not_empty" CHECK (length(trim("filter_types"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "filters" ADD COLUMN "filter_type_id" uuid;--> statement-breakpoint
ALTER TABLE "filters" ADD COLUMN "installed_on" date;--> statement-breakpoint
ALTER TABLE "filters" ADD COLUMN "validity_months" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "filter_type_name_unique" ON "filter_types" USING btree ("name");--> statement-breakpoint
ALTER TABLE "filters" ADD CONSTRAINT "filters_filter_type_id_filter_types_id_fk" FOREIGN KEY ("filter_type_id") REFERENCES "public"."filter_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "filters" ADD CONSTRAINT "filter_installation_consistent" CHECK (("filters"."filter_type_id" is null and "filters"."installed_on" is null and "filters"."validity_months" is null) or ("filters"."filter_type_id" is not null and "filters"."installed_on" is not null and "filters"."validity_months" between 1 and 120));