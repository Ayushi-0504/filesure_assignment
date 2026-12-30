import Papa from 'papaparse';
import initSqlJs from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import companiesCsvRaw from '../../dataset/companies.csv?raw';
import { convertTextToSql } from '../../server/nlToSql.js';

const FORBIDDEN_SQL_PATTERN =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|EXPLAIN|LOAD_EXTENSION)\b/i;

export const BROWSER_TABLE_SCHEMA = [
  { name: 'company_number', type: 'TEXT', description: '21-character unique CIN identifier' },
  { name: 'name', type: 'TEXT', description: 'Registered legal company name' },
  { name: 'old_name', type: 'TEXT', description: 'Previous registered name (if renamed)' },
  { name: 'state', type: 'TEXT', description: 'State of registration' },
  { name: 'incorporated', type: 'TEXT', description: 'Incorporation date (YYYY-MM-DD)' },
  { name: 'status', type: 'TEXT', description: 'Active, Amalgamated, Strike Off, or Under Liquidation' },
  { name: 'paid_up_capital_inr', type: 'INTEGER', description: 'Paid-up capital in Indian Rupees (INR)' },
];

let enginePromise = null;

function validateReadOnlySql(sql) {
  const trimmed = String(sql || '').trim();
  if (!trimmed) return { valid: false, error: 'SQL query is empty.' };
  const withoutTrailingSemi = trimmed.replace(/;+\s*$/, '');
  if (withoutTrailingSemi.includes(';')) {
    return { valid: false, error: 'Only a single SQL statement is allowed.' };
  }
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

function queryRows(db, sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const columns = stmt.getColumnNames();
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return { columns, rows };
}

/**
 * Lazily initializes an in-browser SQLite (WASM via sql.js) database seeded from dataset/companies.csv.
 * Used automatically on static hosts like GitHub Pages (or when the local Express backend is not running).
 */
export function getBrowserSqlEngine() {
  if (enginePromise) return enginePromise;

  enginePromise = (async () => {
    const SQL = await initSqlJs({
      locateFile: () => sqlWasmUrl,
    });
    const db = new SQL.Database();

    db.run(`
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

    const parsed = Papa.parse(companiesCsvRaw, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
      transform: (v) => (typeof v === 'string' ? v.trim() : v),
    });

    const records = (parsed.data || []).filter((r) => r.company_number && r.name);

    db.run('BEGIN TRANSACTION');
    try {
      const insertStmt = db.prepare(`
        INSERT INTO companies (
          company_number, name, old_name, state, incorporated, status, paid_up_capital_inr
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of records) {
        insertStmt.run([
          r.company_number,
          r.name,
          r.old_name || null,
          r.state,
          r.incorporated,
          r.status,
          Number(r.paid_up_capital_inr) || 0,
        ]);
      }
      insertStmt.free();
      db.run('COMMIT');
    } catch (err) {
      db.run('ROLLBACK');
      throw err;
    }

    const distinctStates = queryRows(
      db,
      'SELECT DISTINCT state FROM companies ORDER BY state ASC',
    ).rows.map((r) => r.state);

    const distinctStatuses = queryRows(
      db,
      'SELECT DISTINCT status FROM companies ORDER BY status ASC',
    ).rows.map((r) => r.status);

    const stats = queryRows(
      db,
      `
        SELECT
          COUNT(*) AS rowCount,
          MIN(paid_up_capital_inr) AS minCapital,
          MAX(paid_up_capital_inr) AS maxCapital,
          MIN(SUBSTR(incorporated, 1, 4)) AS minYear,
          MAX(SUBSTR(incorporated, 1, 4)) AS maxYear
        FROM companies
      `,
    ).rows[0];

    const metadata = {
      table: 'companies',
      columns: BROWSER_TABLE_SCHEMA,
      rowCount: Number(stats.rowCount),
      distinctStates,
      distinctStatuses,
      minCapital: Number(stats.minCapital),
      maxCapital: Number(stats.maxCapital),
      minYear: Number(stats.minYear),
      maxYear: Number(stats.maxYear),
    };

    const runTextToSql = (rawPrompt) => {
      const prompt = String(rawPrompt || '').trim();
      if (!prompt) {
        return {
          ok: false,
          error: 'Please enter a natural-language question about the companies dataset.',
        };
      }

      const conversion = convertTextToSql(prompt, metadata);
      if (!conversion.ok) return conversion;

      const check = validateReadOnlySql(conversion.parameterizedSql);
      if (!check.valid) {
        return { ok: false, error: check.error, sql: conversion.sql };
      }

      const t0 = performance.now();
      const { columns, rows } = queryRows(db, check.sql, conversion.params);
      const executionMs = Number((performance.now() - t0).toFixed(2));

      return {
        ok: true,
        prompt,
        sql: conversion.sql,
        explanation: conversion.explanation,
        warnings: conversion.warnings,
        queryKind: conversion.queryKind,
        columns,
        rows,
        rowCount: rows.length,
        executionMs,
        engine: 'browser',
      };
    };

    return { metadata, runTextToSql };
  })();

  return enginePromise;
}
