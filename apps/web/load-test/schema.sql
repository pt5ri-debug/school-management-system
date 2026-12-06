PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE organizations (
  id TEXT NOT NULL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

CREATE TABLE branches (
  id TEXT NOT NULL PRIMARY KEY,
  organization_id TEXT NOT NULL,
  code TEXT NOT NULL,
  UNIQUE (organization_id, code),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE
);

CREATE TABLE students (
  id TEXT NOT NULL PRIMARY KEY,
  organization_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0),
  version INTEGER NOT NULL DEFAULT 0 CHECK (version >= 0),
  updated_at TEXT NOT NULL,
  UNIQUE (organization_id, branch_id, id),
  FOREIGN KEY (organization_id, branch_id) REFERENCES branches (organization_id, id)
    ON DELETE CASCADE
);

CREATE INDEX students_organization_name_idx ON students (organization_id, full_name);
CREATE INDEX students_organization_branch_idx ON students (organization_id, branch_id);

CREATE TABLE attendance (
  organization_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  attendance_date TEXT NOT NULL,
  period TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late', 'excused')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (organization_id, branch_id, student_id, attendance_date, period),
  FOREIGN KEY (organization_id, branch_id, student_id)
    REFERENCES students (organization_id, branch_id, id) ON DELETE CASCADE
);

CREATE TABLE invoices (
  id TEXT NOT NULL PRIMARY KEY,
  organization_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency_code TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('issued', 'paid', 'void')),
  idempotency_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, invoice_number),
  UNIQUE (organization_id, idempotency_key),
  FOREIGN KEY (organization_id, branch_id, student_id)
    REFERENCES students (organization_id, branch_id, id)
);

CREATE INDEX invoices_organization_created_idx ON invoices (organization_id, created_at);

CREATE TABLE payments (
  id TEXT NOT NULL PRIMARY KEY,
  organization_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency_code TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('posted', 'void')),
  idempotency_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (organization_id, idempotency_key),
  FOREIGN KEY (organization_id, invoice_id)
    REFERENCES invoices (organization_id, id),
  FOREIGN KEY (organization_id, branch_id, student_id)
    REFERENCES students (organization_id, branch_id, id)
);

CREATE INDEX payments_organization_created_idx ON payments (organization_id, created_at);

CREATE TABLE documents (
  id TEXT NOT NULL PRIMARY KEY,
  organization_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  sha256 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  created_at TEXT NOT NULL,
  FOREIGN KEY (organization_id, branch_id, student_id)
    REFERENCES students (organization_id, branch_id, id)
);

CREATE TABLE audit_logs (
  id TEXT NOT NULL PRIMARY KEY,
  organization_id TEXT NOT NULL,
  branch_id TEXT,
  actor_type TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (organization_id) REFERENCES organizations (id)
);
