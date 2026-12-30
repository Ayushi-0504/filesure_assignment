import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import Papa from 'papaparse';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_CSV_PATH = path.resolve(__dirname, '../dataset/companies.csv');

const FORBIDDEN_SQL_PATTERN =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|EXPLAIN|LOAD_EXTENSION)\b/i;

export const TABLE_SCHEMA = [
  { name: 'company_number', type: 'TEXT', description: '21-character unique CIN identifier' },
  { name: 'name', type: 'TEXT', description: 'Registered legal company name' },
  { name: 'old_name', type: 'TEXT', description: 'Previous registered name (if renamed)' },
  { name: 'state', type: 'TEXT', description: 'State of registration' },
  { name: 'incorporated', type: 'TEXT', description: 'Incorporation date (YYYY-MM-DD)' },
  { name: 'status', type: 'TEXT', description: 'Active, Amalgamated, Strike Off, or Under Liquidation' },
  { name: 'paid_up_capital_inr', type: 'INTEGER', description: 'Paid-up capital in Indian Rupees (INR)' },
];

/**
 * Loads dataset/companies.csv into an in-memory SQLite database via Node's built-in node:sqlite.
 */
export function createCompanyDatabase(csvPath = DEFAULT_CSV_PATH) {
  const csvRaw = fs.readFileSync(csvPath, 'utf8');
  const parsed = Papa.parse(csvRaw, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
    transform: (v) => (typeof v === 'string' ? v.trim() : v),
  });

  const rows = (parsed.data || []).filter((r) => r.company_number && r.name);

  const db = new DatabaseSync(':memory:');

  db.exec(`
    CREATE TABLE companies (
      company_number TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      old_name TEXT,
      state TEXT NOT NULL,
      incorporated TEXT NOT NULL,
      status TEXT NOT NULL,
      paid_up_capital_inr INTEGER NOT NULL
    );
    CREATE INDEX idx_companies_status ON companies(status);
    CREATE INDEX idx_companies_state ON companies(state);
    CREATE INDEX idx_companies_capital ON companies(paid_up_capital_inr);
    CREATE INDEX idx_companies_incorporated ON companies(incorporated);
  `);

  const insertStmt = db.prepare(`
    INSERT INTO companies (
      company_number, name, old_name, state, incorporated, status, paid_up_capital_inr
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION');
  try {
    for (const r of rows) {
      insertStmt.run(
        r.company_number,
        r.name,
        r.old_name || null,
        r.state,
        r.incorporated,
        r.status,
        Number(r.paid_up_capital_inr) || 0,
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  // Extract live metadata from SQLite so NL-to-SQL stays grounded in actual values
  const distinctStates = db
    .prepare('SELECT DISTINCT state FROM companies ORDER BY state ASC')
    .all()
    .map((r) => r.state);

  const distinctStatuses = db
    .prepare('SELECT DISTINCT status FROM companies ORDER BY status ASC')
    .all()
    .map((r) => r.status);

  const stats = db
    .prepare(`
      SELECT
        COUNT(*) AS rowCount,
        MIN(paid_up_capital_inr) AS minCapital,
        MAX(paid_up_capital_inr) AS maxCapital,
        MIN(SUBSTR(incorporated, 1, 4)) AS minYear,
        MAX(SUBSTR(incorporated, 1, 4)) AS maxYear
      FROM companies
    `)
    .get();

  // Build vocabulary of meaningful words from names & old names for fuzzy brand/sector extraction
  const vocabCounts = new Map();
  const stopWords = new Set(['private', 'pvt', 'limited', 'ltd', 'india', 'company', 'llp', 'opc']);
  const nameRows = db.prepare('SELECT name, old_name FROM companies').all();
  for (const nr of nameRows) {
    const combined = `${nr.name || ''} ${nr.old_name || ''}`
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w));
    for (const w of combined) {
      vocabCounts.set(w, (vocabCounts.get(w) || 0) + 1);
    }
  }

  const metadata = {
    table: 'companies',
    columns: TABLE_SCHEMA,
    rowCount: Number(stats.rowCount),
    distinctStates,
    distinctStatuses,
    minCapital: Number(stats.minCapital),
    maxCapital: Number(stats.maxCapital),
    minYear: Number(stats.minYear),
    maxYear: Number(stats.maxYear),
    vocab: [...vocabCounts.keys()],
  };

  return { db, metadata };
}

/**
 * Validates that a SQL statement is strictly a single read-only SELECT query.
 */
export function validateReadOnlySql(sql) {
  const trimmed = String(sql || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'SQL query is empty.' };
  }

  // Allow a single trailing semicolon, disallow multiple statements
  const withoutTrailingSemi = trimmed.replace(/;+\s*$/, '');
  if (withoutTrailingSemi.includes(';')) {
    return { valid: false, error: 'Only a single SQL statement is allowed.' };
  }

  // Disallow SQL comments that could hide mutations
  if (/--|\/\*/.test(withoutTrailingSemi)) {
    return { valid: false, error: 'SQL comments are not allowed.' };
  }

  if (!/^(SELECT|WITH)\b/i.test(withoutTrailingSemi)) {
    return { valid: false, error: 'Only read-only SELECT queries are permitted.' };
  }

  if (FORBIDDEN_SQL_PATTERN.test(withoutTrailingSemi)) {
    return { valid: false, error: 'Query contains disallowed write or admin SQL keywords.' };
  }

  return { valid: true, sql: withoutTrailingSemi };
}

/**
 * Executes a validated read-only SQL query with optional bound parameters.
 */
export function executeReadOnlyQuery(db, rawSql, params = []) {
  const check = validateReadOnlySql(rawSql);
  if (!check.valid) {
    const err = new Error(check.error);
    err.status = 400;
    throw err;
  }

  const t0 = performance.now();
  const stmt = db.prepare(check.sql);
  const rawRows = stmt.all(...params);
  const executionMs = Number((performance.now() - t0).toFixed(2));

  // Convert null-prototype objects returned by node:sqlite into plain objects
  const rows = rawRows.map((r) => ({ ...r }));
  let columns = [];
  if (rows.length > 0) {
    columns = Object.keys(rows[0]);
  } else if (typeof stmt.columns === 'function') {
    columns = stmt.columns().map((c) => c.name);
  }

  return {
    sql: check.sql,
    columns,
    rows,
    rowCount: rows.length,
    executionMs,
  };
}
