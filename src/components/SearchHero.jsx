import { Search, X, SlidersHorizontal, ArrowRight } from 'lucide-react';

const SAMPLE_QUERIES = [
  { label: 'Manthan Logistics', hint: 'duplicates' },
  { label: 'Everline Foods', hint: 'old name' },
  { label: 'Blupik', hint: 'typo' },
  { label: 'U16488TG1997PTC100685', hint: 'CIN' },
];

export function SearchHero({
  query,
  onQueryChange,
  onClear,
  onSampleClick,
  inputRef,
  totalMatches,
  totalRecords,
  onOpenSql,
}) {
  return (
    <section className="fs-hero-surface border-b border-zinc-200/80">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-zinc-900 sm:text-5xl leading-[1.12]">
            India’s company records,{' '}
            <span className="text-brand-500">searchable.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm text-zinc-600 sm:text-base leading-relaxed">
            Find any company across{' '}
            <span className="font-semibold text-zinc-900 tabular-nums">
              {totalRecords.toLocaleString('en-IN')}
            </span>{' '}
            structured records — even with partial names, former names, abbreviations like{' '}
            <span className="font-medium text-zinc-800">Pvt Ltd</span>, or spelling mistakes.
          </p>

          {/* Signature FileSure two-part bordered search card */}
          <div className="mx-auto mt-8 max-w-2xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_8px_30px_rgba(24,24,27,0.06)] transition-all focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-500/10">
            {/* Top strip mirroring "Search for: (o) Companies  ( ) Directors" */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/75 px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-medium text-zinc-500">Search for:</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-900">
                  <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-brand-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                  </span>
                  Companies (Name, Old Name, CIN)
                </span>
              </div>
              {query ? (
                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-inset ring-brand-200/80 tabular-nums">
                  {totalMatches} {totalMatches === 1 ? 'match' : 'matches'}
                </span>
              ) : (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-zinc-400">
                  Press <kbd className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-600">/</kbd> to focus
                </span>
              )}
            </div>

            {/* Search input row */}
            <div className="flex items-center gap-2 p-2 pl-4 sm:p-2.5 sm:pl-4">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
              <label htmlFor="company-search-input" className="sr-only">
                Search by company name, old name, or CIN
              </label>
              <input
                ref={inputRef}
                id="company-search-input"
                type="text"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && query) {
                    e.stopPropagation();
                    onClear();
                  }
                }}
                placeholder="Company name, old name, partial word, or 21-char CIN"
                autoComplete="off"
                spellCheck="false"
                className="w-full bg-transparent py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:text-[15px]"
              />

              {query && (
                <button
                  type="button"
                  onClick={onClear}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                className="shrink-0 rounded-lg px-5 py-2.5 text-sm font-semibold fs-btn-primary"
              >
                Search
              </button>
            </div>
          </div>

          {/* Clean white bordered "Try" pills matching screenshot */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="mr-0.5 font-medium text-zinc-400">Try</span>
            {SAMPLE_QUERIES.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onSampleClick(item.label)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 font-medium text-zinc-700 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
              >
                <span className={item.hint === 'CIN' ? 'font-mono text-[11px]' : ''}>
                  {item.label}
                </span>
              </button>
            ))}
          </div>

          {/* Subtle CTA row mirroring "Not sure what you are looking for? Try advanced search ->" */}
          {onOpenSql && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-500">
              <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-400" />
              <span>Need numeric filters or aggregations?</span>
              <button
                type="button"
                onClick={onOpenSql}
                className="inline-flex items-center gap-1 font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline"
              >
                Try Text to SQL
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <span className="rounded-full border border-zinc-200 bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-500">
                SQLite powered
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
