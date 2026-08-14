CREATE TABLE "saved_gigs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"gig_id" text NOT NULL,
	"saved_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "saved_gigs" ADD CONSTRAINT "saved_gigs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_gigs" ADD CONSTRAINT "saved_gigs_gig_id_gigs_id_fk" FOREIGN KEY ("gig_id") REFERENCES "public"."gigs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_gigs_user_gig_unique" ON "saved_gigs" USING btree ("user_id","gig_id");
