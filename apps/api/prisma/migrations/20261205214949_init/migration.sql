-- CreateEnum
CREATE TYPE "school_stage" AS ENUM ('kindergarten', 'primary', 'preparatory', 'secondary');

-- CreateEnum
CREATE TYPE "rounding_mode" AS ENUM ('half_up', 'half_even', 'down', 'up');

-- CreateTable
CREATE TABLE "currencies" (
    "code" CHAR(3) NOT NULL,
    "name_en" VARCHAR(100) NOT NULL,
    "name_ar" VARCHAR(100) NOT NULL,
    "minor_units" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "currencies_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(64) NOT NULL,
    "name_en" VARCHAR(200) NOT NULL,
    "name_ar" VARCHAR(200) NOT NULL,
    "default_locale" VARCHAR(5) NOT NULL DEFAULT 'ar',
    "time_zone" VARCHAR(64) NOT NULL DEFAULT 'UTC',
    "base_currency_code" CHAR(3) NOT NULL,
    "currency_precision" INTEGER NOT NULL DEFAULT 2,
    "rounding_mode" "rounding_mode" NOT NULL DEFAULT 'half_up',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_currencies" (
    "organization_id" UUID NOT NULL,
    "currency_code" CHAR(3) NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "precision_override" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_currencies_pkey" PRIMARY KEY ("organization_id","currency_code")
);

-- CreateTable
CREATE TABLE "branches" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name_en" VARCHAR(200) NOT NULL,
    "name_ar" VARCHAR(200) NOT NULL,
    "stages" "school_stage"[] DEFAULT ARRAY[]::"school_stage"[],
    "time_zone" VARCHAR(64),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_years" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(32) NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE INDEX "organizations_base_currency_code_idx" ON "organizations"("base_currency_code");

-- CreateIndex
CREATE INDEX "organization_currencies_currency_code_idx" ON "organization_currencies"("currency_code");

-- CreateIndex
CREATE INDEX "branches_organization_id_is_active_idx" ON "branches"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "branches_organization_id_code_key" ON "branches"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "branches_organization_id_id_key" ON "branches"("organization_id", "id");

-- CreateIndex
CREATE INDEX "academic_years_organization_id_is_active_idx" ON "academic_years"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_organization_id_name_key" ON "academic_years"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_organization_id_id_key" ON "academic_years"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_base_currency_code_fkey" FOREIGN KEY ("base_currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "organization_currencies" ADD CONSTRAINT "organization_currencies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_currencies" ADD CONSTRAINT "organization_currencies_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Phase 0 domain integrity checks
ALTER TABLE "currencies" ADD CONSTRAINT "currencies_minor_units_check" CHECK ("minor_units" BETWEEN 0 AND 4);
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_currency_precision_check" CHECK ("currency_precision" BETWEEN 0 AND 4);
ALTER TABLE "organization_currencies" ADD CONSTRAINT "organization_currencies_precision_override_check" CHECK ("precision_override" IS NULL OR "precision_override" BETWEEN 0 AND 4);
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_dates_check" CHECK ("starts_on" < "ends_on");
