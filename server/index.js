import express from 'express';
import { createCompanyDatabase, executeReadOnlyQuery } from './db.js';
import { convertTextToSql } from './nlToSql.js';

const PORT = Number(process.env.PORT) || 3001;
const HOST = '127.0.0.1';

const app = express();
app.use(express.json({ limit: '100kb' }));

const { db, metadata } = createCompanyDatabase();

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    engine: 'node:sqlite (in-memory)',
    rowCount: metadata.rowCount,
  });
});

app.get('/api/schema', (_req, res) => {
  res.json(metadata);
});

app.post('/api/text-to-sql', (req, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  if (!prompt) {
    return res.status(400).json({
      ok: false,
      error: 'Please enter a natural-language question about the companies dataset.',
    });
  }

  const conversion = convertTextToSql(prompt, metadata);
  if (!conversion.ok) {
    return res.status(400).json(conversion);
  }

  try {
    const result = executeReadOnlyQuery(db, conversion.parameterizedSql, conversion.params);
    return res.json({
      ok: true,
      prompt,
      sql: conversion.sql,
      explanation: conversion.explanation,
      warnings: conversion.warnings,
      queryKind: conversion.queryKind,
      columns: result.columns,
      rows: result.rows,
      rowCount: result.rowCount,
      executionMs: result.executionMs,
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      ok: false,
      error: err.message || 'Failed to execute generated SQL query.',
      sql: conversion.sql,
    });
  }
});

app.post('/api/sql', (req, res) => {
  const rawSql = String(req.body?.sql || '').trim();
  try {
    const result = executeReadOnlyQuery(db, rawSql, []);
    return res.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      ok: false,
      error: err.message || 'Failed to execute SQL query.',
    });
  }
});

app.listen(PORT, HOST, () => {
  console.log(
    `[FileSure SQL API] Loaded ${metadata.rowCount} companies into SQLite at http://${HOST}:${PORT}`,
  );
});
