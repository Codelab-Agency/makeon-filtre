CREATE TABLE "billing_cycles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"period" date NOT NULL,
	"notice" text DEFAULT 'pending' NOT NULL,
	"invoice" text DEFAULT 'pending' NOT NULL,
	"payment" text DEFAULT 'pending' NOT NULL,
	"company_cif" text,
	"client_code" text,
	"series" text,
	"number" text,
	"url" text,
	"total_cents" integer,
	"issued_on" date,
	"due_on" date,
	"paid_on" date,
	"payment_type" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_period_first_day" CHECK (extract(day from "billing_cycles"."period") = 1)
);
--> statement-breakpoint
ALTER TABLE "customer_subscriptions" ADD COLUMN "billing_day" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_cycles" ADD CONSTRAINT "billing_cycles_customer_id_customer_subscriptions_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer_subscriptions"("customer_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "billing_customer_period_unique" ON "billing_cycles" USING btree ("customer_id","period");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_document_unique" ON "billing_cycles" USING btree ("company_cif","series","number");--> statement-breakpoint
ALTER TABLE "customer_subscriptions" ADD CONSTRAINT "subscriptions_billing_day" CHECK ("customer_subscriptions"."billing_day" between 1 and 31);