import { SearchX, Filter, Sparkles, ArrowRight, RotateCcw, Hash, Lightbulb } from 'lucide-react';
import { looksLikeCIN } from '../utils/searchEngine.js';

const FALLBACK_EXAMPLES = [
  { label: 'Devgiri Chemicals', note: '5+ matches' },
  { label: 'Everline Foods', note: 'old name' },
  { label: 'Vasundara', note: 'fuzzy spelling' },
  { label: 'U16488TG1997PTC100685', note: 'CIN' },
];

export function EmptyState({
  query,
  filters,
  relaxation,
  suggestions,
  onClearFilters,
  onClearStates,
  onClearStatuses,
  onClearEntityTypes,
  onClearOldNameOnly,
  onClearQuery,
  onApplySuggestion,
}) {
  const hasQuery = Boolean(query.trim());
  const isCinAttempt = looksLikeCIN(query);

  const filterSummaryParts = [];
  if (filters.states.length > 0) filterSummaryParts.push(`State: ${filters.states.join(', ')}`);
  if (filters.statuses.length > 0) filterSummaryParts.push(`Status: ${filters.statuses.join(', ')}`);
  if (filters.entityTypes.length > 0) {
    filterSummaryParts.push(
      `Class: ${filters.entityTypes.map((c) => (c === 'PTC' ? 'Private Ltd' : 'Public Ltd')).join(', ')}`,
    );
  }
  if (filters.onlyWithOldName) filterSummaryParts.push('Renamed only');

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center shadow-xs sm:px-10">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        <SearchX className="h-7 w-7" />
      </div>

      <h3 className="mt-4 text-lg font-bold text-slate-900">
        {hasQuery
          ? `No companies matched "${query.trim()}"`
          : 'No companies match your current filters'}
      </h3>

      <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
        {filterSummaryParts.length > 0 ? (
          <>
            No results were found with{' '}
            <span className="font-medium text-slate-800">{filterSummaryParts.join(' · ')}</span>.
          </>
        ) : (
          'We searched current names, former names, and CIN numbers including spelling variations, and found no close match.'
        )}
      </p>

      {/* Actionable filter-relaxation card when hidden matches DO exist */}
      {relaxation.hasAnyFilter && relaxation.totalWithoutFilters > 0 && (
        <div className="mx-auto mt-6 max-w-lg rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-left">
          <div className="flex items-start gap-2.5">
            <Filter className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-950">
                Good news — {relaxation.totalWithoutFilters}{' '}
                {relaxation.totalWithoutFilters === 1 ? 'match exists' : 'matches exist'} outside your active filters
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {relaxation.withoutStates > 0 && (
                  <button
                    type="button"
                    onClick={onClearStates}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
                  >
                    Remove State filter ({relaxation.withoutStates})
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
                {relaxation.withoutStatuses > 0 && (
                  <button
                    type="button"
                    onClick={onClearStatuses}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
                  >
                    Remove Status filter ({relaxation.withoutStatuses})
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
                {relaxation.withoutEntityTypes > 0 && (
                  <button
                    type="button"
                    onClick={onClearEntityTypes}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
                  >
                    Remove Class filter ({relaxation.withoutEntityTypes})
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
                {relaxation.withoutOldNameOnly > 0 && (
                  <button
                    type="button"
                    onClick={onClearOldNameOnly}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
                  >
                    Include non-renamed ({relaxation.withoutOldNameOnly})
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700"
                >
                  <RotateCcw className="h-3 w-3" />
                  Clear all filters ({relaxation.totalWithoutFilters})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Did you mean suggestions */}
      {suggestions.length > 0 && (
        <div className="mx-auto mt-6 max-w-lg">
          <p className="mb-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <Sparkles className="h-3.5 w-3.5 text-brand-500" />
            Did you mean
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {suggestions.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => onApplySuggestion(s.value)}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-100"
              >
                <span className={isCinAttempt ? 'font-mono' : ''}>{s.label}</span>
                {s.hint && <span className="font-normal text-brand-600/80">· {s.hint}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* CIN format tip */}
      {isCinAttempt && (
        <div className="mx-auto mt-6 flex max-w-lg items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-left text-xs text-sky-900">
          <Hash className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <p className="leading-relaxed">
            <strong>Searching by CIN?</strong> A full CIN has 21 characters (for example,{' '}
            <span className="font-mono font-semibold">U63241UP2023PTC100000</span>). Try typing just the last 6 digits, the state + year (like <span className="font-mono font-semibold">MH2019</span>), or the company&apos;s name instead.
          </p>
        </div>
      )}

      {/* What to try next */}
      <div className="mx-auto mt-7 max-w-lg border-t border-slate-100 pt-6 text-left">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
          What to try next
        </p>
        <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600">
          <li>• Try just the main brand word (e.g. <span className="font-medium text-slate-800">Kaveriya</span> instead of the full legal name).</li>
          <li>• Search by a company&apos;s <span className="font-medium text-slate-800">previous / old name</span> if it was renamed.</li>
          <li>• Check for missing or extra words, or paste the last 6 digits of the <span className="font-medium text-slate-800">CIN</span>.</li>
          <li>• Note: this directory contains 600 sample Indian companies (no LLPs or live MCA records yet).</li>
        </ul>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {hasQuery && (
            <button
              type="button"
              onClick={onClearQuery}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear search
            </button>
          )}
          {relaxation.hasAnyFilter && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Reset all filters
            </button>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-1 font-medium text-slate-400">Sample searches:</span>
          {FALLBACK_EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => onApplySuggestion(ex.label)}
              className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              <span className={ex.note === 'CIN' ? 'font-mono text-[11px]' : 'font-medium'}>
                {ex.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
