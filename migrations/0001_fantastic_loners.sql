ALTER TABLE "app_settings" ADD COLUMN "bypass_auth_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "is_guest" boolean DEFAULT false NOT NULL;