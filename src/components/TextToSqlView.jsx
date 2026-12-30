import { useState, useEffect, useMemo } from 'react';
import {
  TerminalSquare,
  Play,
  Copy,
  Check,
  Database,
  Clock,
  Table2,
  AlertCircle,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Info,
  Shield,
  ArrowUpDown,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';
import { formatCapitalCompact, formatDate } from '../utils/csvParser.js';

const EXAMPLE_PROMPTS = [
  'Give me all the company names that has status equal Strike Offf',
  'Companies with paid_up_capital_inr > 3 crore',
  'Active companies in Maharashtra with capital above 2 crore',
  'Count of companies by state',
  'Average paid up capital by status',
  'Top 10 companies with highest paid up capital',
  'Renamed companies incorporated after 2010',
  'Public limited companies incorporated before 2000',
];

const SQL_KEYWORDS = new Set([
  'SELECT',
  'DISTINCT',
  'FROM',
  'WHERE',
  'AND',
  'OR',
  'NOT',
  'IN',
  'IS',
  'NULL',
  'LIKE',
  'BETWEEN',
  'GROUP',
  'BY',
  'ORDER',
  'ASC',
  'DESC',
  'LIMIT',
  'AS',
  'COUNT',
  'AVG',
  'SUM',
  'MIN',
  'MAX',
  'ROUND',
  'SUBSTR',
  'LOWER',
]);

const COLUMN_LABELS = {
  company_number: 'CIN',
  name: 'Company Name',
  old_name: 'Former Name',
  state: 'State',
  incorporated: 'Incorporated',
  status: 'Status',
  paid_up_capital_inr: 'Paid-up Capital (INR)',
  company_count: 'Company Count',
  avg_paid_up_capital_inr: 'Avg Capital (INR)',
  total_paid_up_capital_inr: 'Total Capital (INR)',
  max_paid_up_capital_inr: 'Max Capital (INR)',
  min_paid_up_capital_inr: 'Min Capital (INR)',
  incorporation_year: 'Year',
};

const PAGE_SIZE = 25;

/**
 * Safely syntax-highlights SQL keywords, string literals, and numbers using React spans.
 */
function HighlightedSql({ sql = '' }) {
  const tokenRegex = /('(?:''|[^'])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]+\b)/g;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = tokenRegex.exec(sql)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <span key={`sep-${lastIndex}`} className="text-slate-300">
          {sql.slice(lastIndex, match.index)}
        </span>,
      );
    }

    const tok = match[0];
    if (tok.startsWith("'")) {
      parts.push(
        <span key={`str-${match.index}`} className="text-emerald-300">
          {tok}
        </span>,
      );
    } else if (/^\d/.test(tok)) {
      parts.push(
        <span key={`num-${match.index}`} className="text-amber-300">
          {tok}
        </span>,
      );
    } else if (SQL_KEYWORDS.has(tok.toUpperCase())) {
      parts.push(
        <span key={`kw-${match.index}`} className="font-semibold text-sky-400">
          {tok}
        </span>,
      );
    } else {
      parts.push(
        <span key={`id-${match.index}`} className="text-slate-100">
          {tok}
        </span>,
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < sql.length) {
    parts.push(
      <span key="tail" className="text-slate-300">
        {sql.slice(lastIndex)}
      </span>,
    );
  }

  return (
    <pre className="overflow-x-auto font-mono text-xs leading-relaxed sm:text-[13px] thin-scroll">
      <code>{parts}</code>
    </pre>
  );
}

function isCapitalColumn(col) {
  return /capital_inr$/i.test(col);
}

export function TextToSqlView({ companiesByCin, onSelectCompany }) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [response, setResponse] = useState(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [schema, setSchema] = useState(null);
  const [engineMode, setEngineMode] = useState('checking'); // checking | backend | browser | error
  const [browserEngine, setBrowserEngine] = useState(null);
  const [tablePage, setTablePage] = useState(1);
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');

  // Prefer local Express + node:sqlite backend when available on localhost;
  // automatically fall back to in-browser SQLite (sql.js WASM) on static hosts like GitHub Pages.
  useEffect(() => {
    let active = true;

    const loadBrowserFallback = async () => {
      try {
        const { getBrowserSqlEngine } = await import('../utils/browserSqlEngine.js');
        const engine = await getBrowserSqlEngine();
        if (!active) return;
        setBrowserEngine(engine);
        setSchema(engine.metadata);
        setEngineMode('browser');
      } catch (err) {
        if (!active) return;
        setEngineMode('error');
        setError(err?.message || 'Failed to initialize in-browser SQLite engine.');
      }
    };

    const isLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (!isLocalhost) {
      loadBrowserFallback();
      return () => {
        active = false;
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);

    fetch('/api/schema', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Schema request failed');
        return res.json();
      })
      .then((data) => {
        clearTimeout(timer);
        if (!active) return;
        setSchema(data);
        setEngineMode('backend');
      })
      .catch(() => {
        clearTimeout(timer);
        loadBrowserFallback();
      });

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const runPrompt = async (inputPrompt) => {
    const cleaned = String(inputPrompt ?? prompt).trim();
    if (!cleaned) {
      setError('Please enter a question or filter condition to convert into SQL.');
      return;
    }

    setPrompt(cleaned);
    setLoading(true);
    setError(null);
    setTablePage(1);
    setSortCol(null);

    try {
      if (engineMode === 'backend') {
        const res = await fetch('/api/text-to-sql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: cleaned }),
        });

        const data = await res.json();
        if (!res.ok || !data.ok) {
          setResponse(data.sql ? data : null);
          setError(data.error || 'Could not convert this request into a SQL query.');
          return;
        }

        setResponse({ ...data, engine: 'backend' });
        return;
      }

      // Use in-browser SQLite (WASM) directly on GitHub Pages or when backend isn't running
      let activeBrowserEngine = browserEngine;
      if (!activeBrowserEngine) {
        const { getBrowserSqlEngine } = await import('../utils/browserSqlEngine.js');
        activeBrowserEngine = await getBrowserSqlEngine();
        setBrowserEngine(activeBrowserEngine);
        setSchema(activeBrowserEngine.metadata);
        setEngineMode('browser');
      }

      const data = activeBrowserEngine.runTextToSql(cleaned);
      if (!data.ok) {
        setResponse(data.sql ? data : null);
        setError(data.error || 'Could not convert this request into a SQL query.');
        return;
      }

      setResponse(data);
    } catch {
      // If local backend went down mid-session, seamlessly fall back to browser SQLite
      try {
        const { getBrowserSqlEngine } = await import('../utils/browserSqlEngine.js');
        const engine = await getBrowserSqlEngine();
        setBrowserEngine(engine);
        setSchema(engine.metadata);
        setEngineMode('browser');
        const data = engine.runTextToSql(cleaned);
        if (!data.ok) {
          setResponse(data.sql ? data : null);
          setError(data.error || 'Could not convert this request into a SQL query.');
        } else {
          setResponse(data);
        }
      } catch (fallbackErr) {
        setEngineMode('error');
        setError(
          fallbackErr?.message ||
            'Unable to run SQL query. Start the local server with "npm.cmd run server" or refresh the page.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopySql = async () => {
    if (!response?.sql) return;
    try {
      await navigator.clipboard.writeText(response.sql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSort = (col) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir(isCapitalColumn(col) || col === 'company_count' ? 'desc' : 'asc');
    }
    setTablePage(1);
  };

  const sortedRows = useMemo(() => {
    if (!response?.rows) return [];
    const rows = [...response.rows];
    if (!sortCol) return rows;

    rows.sort((a, b) => {
      const va = a[sortCol];
      const vb = b[sortCol];
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      return sortDir === 'asc'
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va));
    });
    return rows;
  }, [response?.rows, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));
  const safePage = Math.min(tablePage, totalPages);
  const pageRows = sortedRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const isSingleAggregate =
    response?.queryKind === 'aggregate' &&
    response.rows.length === 1 &&
    response.columns.every((c) => c !== 'state' && c !== 'status' && c !== 'incorporation_year');

  return (
    <div className="flex-1">
      {/* FileSure Signature Hero Band for Text-to-SQL */}
      <section className="fs-hero-surface border-b border-zinc-200/80">
        <div className="mx-auto max-w-5xl px-4 py-9 sm:px-6 sm:py-12 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/90 px-3.5 py-1 text-xs font-semibold text-brand-700 shadow-xs">
              <TerminalSquare className="h-3.5 w-3.5 text-brand-500" />
              <span>
                {engineMode === 'backend'
                  ? 'Text to SQL · Node SQLite API'
                  : 'Text to SQL · In-Browser SQLite'}
              </span>
              <span
                className={`ml-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  engineMode === 'backend' || engineMode === 'browser'
                    ? 'bg-emerald-50 text-emerald-700'
                    : engineMode === 'error'
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-zinc-100 text-zinc-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    engineMode === 'backend' || engineMode === 'browser'
                      ? 'bg-emerald-500'
                      : engineMode === 'error'
                        ? 'bg-rose-500'
                        : 'bg-zinc-400 animate-pulse'
                  }`}
                />
                {engineMode === 'backend'
                  ? `API Online (${schema?.rowCount ?? 600})`
                  : engineMode === 'browser'
                    ? `WASM Ready (${schema?.rowCount ?? 600})`
                    : engineMode === 'error'
                      ? 'Error'
                      : 'Loading'}
              </span>
            </div>

            <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.03em] text-zinc-900 sm:text-5xl leading-[1.12]">
              Query company data,{' '}
              <span className="text-brand-500">in plain SQL.</span>
            </h1>
            <p className="mx-auto mt-3.5 max-w-xl text-sm text-zinc-600 sm:text-base leading-relaxed">
              Ask numeric, status, date, or grouping questions. Your prompt is converted to a
              read-only <span className="font-mono text-xs font-semibold text-zinc-800">SELECT</span>{' '}
              query executed on SQLite and displayed right below.
            </p>

            {/* Prompt Input Card */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runPrompt(prompt);
              }}
              className="mx-auto mt-7 max-w-2xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_8px_30px_rgba(24,24,27,0.06)] transition-all focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-500/10"
            >
              <div className="flex flex-col gap-2 p-2 sm:flex-row sm:items-center sm:p-2.5">
                <div className="relative flex-1">
                  <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-500" />
                  <label htmlFor="nl-sql-input" className="sr-only">
                    Natural language SQL query
                  </label>
                  <input
                    id="nl-sql-input"
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="e.g. Give me all company names with status equal Strike Offf"
                    className="w-full bg-transparent py-2.5 pl-10 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold fs-btn-primary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {loading ? 'Running...' : 'Generate & Run'}
                </button>
              </div>
            </form>

            {/* Example Prompts */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-zinc-400">Try</span>
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => runPrompt(ex)}
                  className="rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-700 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 space-y-6">
        {/* Table Schema Reference Strip */}
        {schema?.columns && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-[11px] shadow-xs">
            <span className="inline-flex items-center gap-1.5 mr-1 font-semibold text-zinc-600">
              <Database className="h-3.5 w-3.5 text-brand-500" />
              Table <code className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-brand-700 ring-1 ring-inset ring-brand-200/70">{schema.table}</code>
            </span>
            {schema.columns.map((col) => (
              <span
                key={col.name}
                title={col.description}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-zinc-700"
              >
                <span>{col.name}</span>
                <span className="text-[9px] text-zinc-400">{col.type}</span>
              </span>
            ))}
          </div>
        )}

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">Unable to run query</p>
            <p className="mt-0.5 text-xs text-rose-800">{error}</p>
          </div>
        </div>
      )}

      {/* DEDICATED GENERATED SQL QUERY SECTION */}
      {response?.sql && (
        <section
          aria-label="Generated SQL query"
          className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-lg shadow-slate-900/10"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/60 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <TerminalSquare className="h-4 w-4 text-sky-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Generated SQL Query
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-500/30">
                <Shield className="h-2.5 w-2.5" />
                Read-only SELECT
              </span>
            </div>

            <div className="flex items-center gap-2">
              {typeof response.executionMs === 'number' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-300 tabular-nums">
                  <Clock className="h-3 w-3 text-slate-400" />
                  {response.executionMs} ms
                </span>
              )}
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-700"
              >
                {copiedSql ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy SQL
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="px-4 py-4 sm:px-5">
            <HighlightedSql sql={response.sql} />
          </div>

          {response.explanation?.length > 0 && (
            <div className="border-t border-slate-800 bg-slate-950/40 px-4 py-3 sm:px-5">
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Query Interpretation
              </p>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
                {response.explanation.map((line, i) => (
                  <li key={i} className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* QUERY RESULTS SECTION */}
      {response?.ok && (
        <section aria-label="SQL query results" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Table2 className="h-4 w-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900">
                Query Results
              </h2>
              <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                {response.rowCount} {response.rowCount === 1 ? 'row' : 'rows'}
              </span>
            </div>
            {response.columns.includes('company_number') && response.rowCount > 0 && (
              <p className="text-xs text-slate-500">
                Click any row to inspect full master data &amp; CIN breakdown
              </p>
            )}
          </div>

          {/* Single-row aggregate KPI cards */}
          {isSingleAggregate ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {response.columns.map((col) => {
                const val = response.rows[0][col];
                const isCap = isCapitalColumn(col);
                return (
                  <div
                    key={col}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {COLUMN_LABELS[col] || col}
                    </p>
                    <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                      {val === null || val === undefined
                        ? '—'
                        : isCap
                          ? formatCapitalCompact(val)
                          : Number(val).toLocaleString('en-IN')}
                    </p>
                    {isCap && val !== null && val !== undefined && (
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        Exact: ₹{Number(val).toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : response.rowCount === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm font-semibold text-slate-800">
                Query ran cleanly and returned 0 matching rows.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try relaxing a numeric threshold, state, status, or year condition.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto thin-scroll">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50">
                    <tr>
                      {response.columns.map((col) => (
                        <th
                          key={col}
                          scope="col"
                          className="whitespace-nowrap px-4 py-3 font-semibold text-slate-600"
                        >
                          <button
                            type="button"
                            onClick={() => handleSort(col)}
                            className="inline-flex items-center gap-1 hover:text-brand-700"
                          >
                            <span>{COLUMN_LABELS[col] || col}</span>
                            <ArrowUpDown
                              className={`h-3 w-3 ${
                                sortCol === col ? 'text-brand-500' : 'text-zinc-300'
                              }`}
                            />
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {pageRows.map((row, idx) => {
                      const matchedCompany = row.company_number
                        ? companiesByCin.get(row.company_number)
                        : null;
                      return (
                        <tr
                          key={row.company_number || idx}
                          onClick={() => matchedCompany && onSelectCompany(matchedCompany)}
                          className={`transition-colors ${
                            matchedCompany
                              ? 'cursor-pointer hover:bg-brand-50/60'
                              : 'hover:bg-zinc-50/70'
                          }`}
                        >
                          {response.columns.map((col) => {
                            const val = row[col];
                            if (col === 'status') {
                              return (
                                <td key={col} className="whitespace-nowrap px-4 py-3">
                                  <StatusBadge status={val} />
                                </td>
                              );
                            }
                            if (col === 'company_number') {
                              return (
                                <td
                                  key={col}
                                  className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-medium text-slate-700"
                                >
                                  {val || '—'}
                                </td>
                              );
                            }
                            if (col === 'name') {
                              return (
                                <td
                                  key={col}
                                  className="min-w-[200px] px-4 py-3 font-semibold text-slate-900"
                                >
                                  {val || '—'}
                                </td>
                              );
                            }
                            if (isCapitalColumn(col)) {
                              return (
                                <td
                                  key={col}
                                  className="whitespace-nowrap px-4 py-3 tabular-nums"
                                >
                                  {val === null || val === undefined ? (
                                    '—'
                                  ) : (
                                    <div>
                                      <span className="font-semibold text-slate-900">
                                        {formatCapitalCompact(val)}
                                      </span>
                                      <span className="ml-1.5 text-[10px] text-slate-400">
                                        ₹{Number(val).toLocaleString('en-IN')}
                                      </span>
                                    </div>
                                  )}
                                </td>
                              );
                            }
                            if (col === 'incorporated') {
                              return (
                                <td
                                  key={col}
                                  className="whitespace-nowrap px-4 py-3 text-slate-700 tabular-nums"
                                >
                                  {val ? formatDate(val) : '—'}
                                </td>
                              );
                            }
                            if (col === 'company_count') {
                              return (
                                <td
                                  key={col}
                                  className="whitespace-nowrap px-4 py-3 font-bold text-slate-900 tabular-nums"
                                >
                                  {Number(val).toLocaleString('en-IN')}
                                </td>
                              );
                            }
                            return (
                              <td key={col} className="whitespace-nowrap px-4 py-3 text-slate-700">
                                {val === null || val === undefined || val === '' ? (
                                  <span className="text-slate-300">—</span>
                                ) : (
                                  String(val)
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
                  <span className="tabular-nums">
                    Page <strong className="text-slate-800">{safePage}</strong> of{' '}
                    <strong className="text-slate-800">{totalPages}</strong> · Showing{' '}
                    {(safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safePage * PAGE_SIZE, sortedRows.length)} of {sortedRows.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                      disabled={safePage <= 1}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage >= totalPages}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Initial guidance when no query has been run yet */}
      {!response && !error && (
        <div className="flex items-start gap-3 rounded-2xl border border-dashed border-brand-200 bg-brand-50/40 p-5 text-xs text-zinc-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
          <div className="space-y-1 leading-relaxed">
            <p className="font-semibold text-zinc-800">What you can ask here</p>
            <p>
              <strong>Filters:</strong> status (with typo tolerance like <em>Strike Offf</em>), state (including codes like <em>MH</em>, <em>KA</em>, <em>TG</em>),{' '}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] ring-1 ring-zinc-200">paid_up_capital_inr</code> comparisons (<em>&gt; 2 crore</em>, <em>between 50 lakh and 2 cr</em>), incorporation years, renamed companies, and Private/Public class.
            </p>
            <p>
              <strong>Analytics:</strong> counts, averages, sums, min/max, <em>group by state/status</em>, top-N rankings, and sorting. All queries execute safely as parameterized read-only SQLite <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] ring-1 ring-zinc-200">SELECT</code> statements on the backend.
            </p>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
