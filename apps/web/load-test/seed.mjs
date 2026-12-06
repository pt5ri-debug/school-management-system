import fsp from 'node:fs/promises';
import Database from 'better-sqlite3';

export async function seedDatabase(schemaPath, databasePath) {
  const schema = await fsp.readFile(schemaPath, 'utf8');
  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
  db.exec(schema);

  const organizations = [
    { id: 'org-a', slug: 'synthetic-school-a', name: 'Synthetic School A' },
    { id: 'org-b', slug: 'synthetic-school-b', name: 'Synthetic School B' },
  ];
  const branches = [
    { id: 'branch-a1', organizationId: 'org-a', code: 'A1' },
    { id: 'branch-a2', organizationId: 'org-a', code: 'A2' },
    { id: 'branch-b1', organizationId: 'org-b', code: 'B1' },
  ];
  const students = [];
  for (let index = 0; index < 40; index += 1) {
    students.push({
      id: `student-a-${String(index).padStart(3, '0')}`,
      organizationId: 'org-a',
      branchId: index % 2 === 0 ? 'branch-a1' : 'branch-a2',
      fullName: `Synthetic Student ${String(index).padStart(4, '0')}`,
    });
  }
  for (let index = 0; index < 5; index += 1) {
    students.push({
      id: `student-b-${String(index).padStart(3, '0')}`,
      organizationId: 'org-b',
      branchId: 'branch-b1',
      fullName: `Synthetic Student B${String(index).padStart(3, '0')}`,
    });
  }

  const insertOrganization = db.prepare(
    'INSERT INTO organizations (id, slug, name) VALUES (?, ?, ?)',
  );
  const insertBranch = db.prepare(
    'INSERT INTO branches (id, organization_id, code) VALUES (?, ?, ?)',
  );
  const insertStudent = db.prepare(
    `INSERT INTO students
       (id, organization_id, branch_id, full_name, score, version, updated_at)
     VALUES (?, ?, ?, ?, 0, 0, ?)`,
  );
  const insertInvoice = db.prepare(
    `INSERT INTO invoices
       (id, organization_id, branch_id, student_id, invoice_number, amount_minor,
        currency_code, status, idempotency_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'USD', 'issued', ?, ?)`,
  );

  db.transaction(() => {
    for (const organization of organizations) {
      insertOrganization.run(organization.id, organization.slug, organization.name);
    }
    for (const branch of branches) {
      insertBranch.run(branch.id, branch.organizationId, branch.code);
    }
    const timestamp = new Date().toISOString();
    for (const student of students) {
      insertStudent.run(
        student.id,
        student.organizationId,
        student.branchId,
        student.fullName,
        timestamp,
      );
    }
    insertInvoice.run(
      'invoice-seed-a',
      'org-a',
      'branch-a1',
      'student-a-000',
      'SEED-A',
      500,
      'seed-invoice-a',
      timestamp,
    );
    insertInvoice.run(
      'invoice-seed-b',
      'org-b',
      'branch-b1',
      'student-b-000',
      'SEED-B',
      500,
      'seed-invoice-b',
      timestamp,
    );
  })();

  const foreignKeysEnabled = db.pragma('foreign_keys', { simple: true }) === 1;
  let invalidForeignKeyRejected = false;
  try {
    insertStudent.run(
      'invalid-fk-student',
      'org-a',
      'branch-b1',
      'Invalid FK Student',
      new Date().toISOString(),
    );
  } catch {
    invalidForeignKeyRejected = true;
  }
  if (!invalidForeignKeyRejected) {
    db.prepare('DELETE FROM students WHERE id = ?').run('invalid-fk-student');
  }
  db.close();

  if (!foreignKeysEnabled || !invalidForeignKeyRejected) {
    throw new Error('SQLite foreign-key enforcement was not active during seeding');
  }

  return {
    organizations,
    branches,
    students,
    invoiceId: 'invoice-seed-a',
    seedInvoiceCountA: 1,
  };
}
