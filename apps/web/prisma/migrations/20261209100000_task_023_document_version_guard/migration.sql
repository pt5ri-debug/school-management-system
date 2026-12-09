-- Exactly one current version per document, even under concurrent uploads.
CREATE UNIQUE INDEX IF NOT EXISTS "document_versions_one_current_per_document"
  ON "document_versions" ("organization_id", "document_id")
  WHERE "is_current" = 1;
