# FileSure — Company Registry Search

A React search interface over 600 sample Indian company records (`dataset/companies.csv`) with two independent modes:

1. **Company Search** — Instant, client-side fuzzy search over names, former names, and CINs.
2. **Text to SQL** — Optional backend feature powered by **Express + SQLite (`node:sqlite`)** that converts plain-English prompts (including numeric filters, status typos, Indian currency units, dates, and aggregations) into validated read-only `SELECT` queries, displays the generated SQL in a dedicated section, and renders the results.

## Features

### Company Search (Client-Side)
- **Typo-tolerant fuzzy search** — Damerau–Levenshtein distance + upgraded Indian-English phonetic skeleton + fuzzy prefix matching (`Blupeek` / `Blupik` → `Bluepeak`, `Vasundara` → `Vasundhra`, `Healtcare` → `Healthcare`, `Westbruk` → `Westbrooke`).
- **Partial & abbreviation matching** — Prefix from 2+ chars (`blue`), mid-word substrings from 3+ chars (`pea` → `Bluepeak`), and normalization for `Pvt Ltd`, `P. Ltd`, and `(India)`.
- **Former / old name search** — Matches `old_name` with a `Former name match` badge (`Everline Foods` → `Quillon Agro India Private Limited`).
- **CIN search** — Exact, lowercase/spaced, partial prefix/suffix (`100685`), and 1–2 char typo tolerance.
- **Disambiguation at a glance** — Surfaces Status, Entity Class (`Private Ltd` / `Public Ltd`), CIN (copyable), State, Incorporation Date & Age, Paid-up Capital (`₹ Cr / L`), and `×N share this name` badges, plus a slide-over **Detail Drawer** with CIN breakdown and **Compare Similar Companies**.
- **Cross-filtered State & Status facets** + actionable zero-match state with hidden-match counts and `Did you mean…` suggestions.

### Text to SQL (Backend SQLite)
- Loads `dataset/companies.csv` into an in-memory SQLite table (`companies`) using Node's built-in `node:sqlite`.
- Converts natural-language queries deterministically (zero API keys needed) into parameterized, read-only `SELECT` statements:
  - Status & State filters with typo tolerance and state codes (`"Strike Offf"` → `'Strike Off'`, `"MH"` / `"Maharastra"` → `'Maharashtra'`)
  - Numeric `paid_up_capital_inr` filters with Indian units (`> 3 crore`, `between 50 lakh and 2 cr`, `>= 20000000`)
  - Incorporation date/year filters (`after 2010`, `before 2000`, `in 2023`, `last 5 years`)
  - Aggregations & grouping (`count of companies by state`, `average paid up capital by status`, `top 10`)
- Displays the **generated SQL query** with syntax highlighting, copy button, execution time (`ms`), and plain-English interpretation in a dedicated section right above the results table.
- Rejects non-SELECT, multi-statement, comment, and write/admin SQL keywords.

## Getting Started

Run the frontend (Company Search works standalone):

```powershell
npm.cmd install
npm.cmd run dev
```

To enable the **Text to SQL** tab, run the SQLite backend server in a second terminal:

```powershell
npm.cmd run server
```

*(Vite proxies `/api/*` requests to `http://127.0.0.1:3001` automatically.)*

To build the frontend for production:

```powershell
npm.cmd run build
```

## Project Structure

```text
dataset/
  companies.csv          # Source dataset (600 sample companies)
server/
  db.js                  # In-memory node:sqlite loader & read-only SQL validator
  nlToSql.js             # Deterministic, typo-tolerant NL-to-SQL converter
  index.js               # Express API server (/api/health, /api/schema, /api/text-to-sql, /api/sql)
src/
  components/
    ActiveFilters.jsx    # Result count, sort, typo-correction banner & filter chips
    CompanyCard.jsx      # Scannable card with disambiguation metadata
    CompanyDrawer.jsx    # Slide-over master data, CIN breakdown & similar companies
    EmptyState.jsx       # Zero-match diagnostics, filter relaxation & suggestions
    FilterBar.jsx        # State, Status, Entity Class & Renamed filters
    Header.jsx           # Sticky navbar with Company Search | Text to SQL tabs
    HighlightText.jsx    # Safe React token highlighting
    SearchHero.jsx       # Main search bar with quick-try sample queries
    StatusBadge.jsx      # Semantic company status pills
    TextToSqlView.jsx    # Text-to-SQL prompt input, SQL viewer & results table
  utils/
    csvParser.js         # CSV parsing, CIN decoder & INR/date formatters
    searchEngine.js      # Custom fuzzy, phonetic, partial, old-name & CIN search engine
  App.jsx                # Mode switching, search state, cross-filtering & pagination
```
