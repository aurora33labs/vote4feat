ALTER TABLE "features" ADD COLUMN "difficulty" text;--> statement-breakpoint
ALTER TABLE "features" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "tools" ADD COLUMN "difficulty" text;--> statement-breakpoint
ALTER TABLE "tools" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;