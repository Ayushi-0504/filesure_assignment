import { X, ArrowUpDown, SlidersHorizontal, Sparkles } from 'lucide-react';

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Best match' },
  { value: 'name_asc', label: 'Name (A–Z)' },
  { value: 'newest', label: 'Newest incorporated' },
  { value: 'oldest', label: 'Oldest incorporated' },
  { value: 'capital_desc', label: 'Highest paid-up capital' },
  { value: 'capital_asc', label: 'Lowest paid-up capital' },
];

export function ActiveFilters({
  query,
  totalFiltered,
  totalUnfiltered,
  filters,
  sortBy,
  onSortChange,
  onRemoveState,
  onRemoveStatus,
  onRemoveEntityType,
  onToggleOldNameOnly,
  onClearAll,
  onOpenMobileFilters,
  typoCorrections,
  onApplyCorrection,
  inlineQueryFacets,
}) {
  const activeFilterCount =
    filters.states.length +
    filters.statuses.length +
    filters.entityTypes.length +
    (filters.onlyWithOldName ? 1 : 0);

  const hasQuery = Boolean(query.trim());

  return (
    <div className="space-y-3">
      {/* Top toolbar: result count, mobile filter trigger, sort */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileFilters}
            className="inline-flex lg:hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
            {activeFilterCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          <p className="text-sm text-slate-600">
            Showing{' '}
            <span className="font-semibold text-slate-900 tabular-nums">
              {totalFiltered.toLocaleString('en-IN')}
            </span>{' '}
            {totalFiltered === 1 ? 'company' : 'companies'}
            {hasQuery && (
              <>
                {' '}
                for{' '}
                <span className="font-semibold text-slate-900">&ldquo;{query.trim()}&rdquo;</span>
              </>
            )}
            {activeFilterCount > 0 && hasQuery && totalUnfiltered > totalFiltered && (
              <span className="text-xs text-slate-400">
                {' '}
                ({totalUnfiltered} before filters)
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <label htmlFor="sort-select" className="sr-only">
            Sort results
          </label>
          <select
            id="sort-select"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="rounded-xl border border-zinc-200 bg-white py-1.5 pl-2.5 pr-8 text-xs font-medium text-zinc-700 shadow-xs transition-colors hover:border-brand-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Sort: {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Inline State/Status detected directly inside search text */}
      {inlineQueryFacets && (inlineQueryFacets.states.length > 0 || inlineQueryFacets.statuses.length > 0) && totalFiltered > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-700 shadow-xs">
          <span className="font-medium text-zinc-500">Matched from query:</span>
          {inlineQueryFacets.states.map((st) => (
            <span
              key={`iq-state-${st}`}
              className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 font-semibold text-brand-700 ring-1 ring-inset ring-brand-200"
            >
              <span className="font-normal text-brand-500">State:</span> {st}
            </span>
          ))}
          {inlineQueryFacets.statuses.map((s) => (
            <span
              key={`iq-status-${s}`}
              className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 font-semibold text-brand-700 ring-1 ring-inset ring-brand-200"
            >
              <span className="font-normal text-brand-500">Status:</span> {s}
            </span>
          ))}
        </div>
      )}

      {/* Spelling match info banner */}
      {typoCorrections.length > 0 && totalFiltered > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs text-brand-900">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-500" />
          <span>
            Showing closest spelling {typoCorrections.length === 1 ? 'match' : 'matches'}:
          </span>
          {typoCorrections.map((c) => (
            <button
              key={`${c.from}-${c.to}`}
              type="button"
              onClick={() => onApplyCorrection(c.from, c.to)}
              className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-medium text-brand-800 ring-1 ring-inset ring-brand-200 transition-colors hover:bg-brand-100"
              title={`Search for "${c.to}" instead`}
            >
              <span className="text-zinc-400 line-through">{c.from}</span>
              <span aria-hidden="true">→</span>
              <span className="font-semibold text-brand-700">{c.to}</span>
            </button>
          ))}
        </div>
      )}

      {/* Active filter chips */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.statuses.map((status) => (
            <span
              key={`st-${status}`}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-xs"
            >
              <span className="text-slate-400">Status:</span>
              {status}
              <button
                type="button"
                onClick={() => onRemoveStatus(status)}
                className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label={`Remove status filter ${status}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {filters.states.map((state) => (
            <span
              key={`state-${state}`}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-xs"
            >
              <span className="text-slate-400">State:</span>
              {state}
              <button
                type="button"
                onClick={() => onRemoveState(state)}
                className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label={`Remove state filter ${state}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {filters.entityTypes.map((code) => (
            <span
              key={`type-${code}`}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-xs"
            >
              <span className="text-slate-400">Class:</span>
              {code === 'PTC' ? 'Private Ltd' : 'Public Ltd'}
              <button
                type="button"
                onClick={() => onRemoveEntityType(code)}
                className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label={`Remove entity class filter ${code}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {filters.onlyWithOldName && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-xs">
              Has former name
              <button
                type="button"
                onClick={onToggleOldNameOnly}
                className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Remove former name filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          <button
            type="button"
            onClick={onClearAll}
            className="ml-1 text-xs font-semibold text-brand-600 hover:text-brand-800 hover:underline"
          >
            Clear all filters
          </button>
        </div>
      )}
    </div>
  );
}
