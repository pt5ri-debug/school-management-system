-- Institution branding: optional short names and bilingual slogans.
ALTER TABLE "organizations" ADD COLUMN "short_name_en" TEXT;
ALTER TABLE "organizations" ADD COLUMN "short_name_ar" TEXT;
ALTER TABLE "organizations" ADD COLUMN "slogan_en" TEXT;
ALTER TABLE "organizations" ADD COLUMN "slogan_ar" TEXT;
