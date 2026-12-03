CREATE TABLE "customer_subscriptions" (
	"customer_id" uuid PRIMARY KEY NOT NULL,
	"monthly_fee_cents" integer NOT NULL,
	"first_billing_month" date NOT NULL,
	"oblio_client_code" text,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_monthly_fee_positive" CHECK ("customer_subscriptions"."monthly_fee_cents" > 0),
	CONSTRAINT "subscriptions_first_billing_month" CHECK (extract(day from "customer_subscriptions"."first_billing_month") = 1)
);
--> statement-breakpoint
ALTER TABLE "customer_subscriptions" ADD CONSTRAINT "customer_subscriptions_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_oblio_client_code_unique" ON "customer_subscriptions" USING btree (lower("oblio_client_code"));