import { useState, useMemo } from 'react';
import { Filter, RotateCcw, Search, X, History } from 'lucide-react';
import { STATUS_META } from './StatusBadge.jsx';

export function FilterBar({
  allStates,
  allStatuses,
  stateCounts,
  statusCounts,
  entityCounts,
  oldNameCount,
  filters,
  onToggleState,
  onToggleStatus,
  onToggleEntityType,
  onToggleOldNameOnly,
  onResetFilters,
  onCloseMobile,
  isMobile = false,
}) {
  const [stateSearch, setStateSearch] = useState('');

  const filteredStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    if (!q) return allStates;
    return allStates.filter((s) => s.toLowerCase().includes(q));
  }, [allStates, stateSearch]);

  const activeCount =
    filters.states.length +
    filters.statuses.length +
    filters.entityTypes.length +
    (filters.onlyWithOldName ? 1 : 0);

  return (
    <div className={isMobile ? 'flex h-full flex-col bg-white' : 'rounded-2xl border border-zinc-200 bg-white shadow-xs'}>
      {/* Panel header */}
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-zinc-600" />
          <h2 className="text-sm font-semibold text-zinc-900">Filters</h2>
          {activeCount > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1.5 text-[11px] font-semibold text-white tabular-nums">
              {activeCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close filters"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      <div className={`space-y-5 p-4 ${isMobile ? 'flex-1 overflow-y-auto thin-scroll' : ''}`}>
        {/* Status Filter */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Company Status
            </h3>
            {filters.statuses.length > 0 && (
              <span className="text-[11px] font-medium text-brand-600 tabular-nums">
                {filters.statuses.length} selected
              </span>
            )}
          </div>
          <div className="space-y-1">
            {allStatuses.map((status) => {
              const checked = filters.statuses.includes(status);
              const count = statusCounts[status] ?? 0;
              const dotClass = STATUS_META[status]?.dotClass || 'bg-zinc-400';

              return (
                <label
                  key={status}
                  className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors ${
                    checked
                      ? 'bg-brand-50 text-brand-900 font-medium'
                      : count === 0
                        ? 'text-zinc-400 hover:bg-zinc-50'
                        : 'text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleStatus(status)}
                      className="h-4 w-4 rounded border-zinc-300 text-brand-500 accent-[#9b4db3] focus:ring-brand-500"
                    />
                    <span className={`h-2 w-2 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
                    <span className="truncate">{status}</span>
                  </span>
                  <span
                    className={`ml-2 text-xs tabular-nums ${
                      checked ? 'font-semibold text-brand-700' : 'text-zinc-400'
                    }`}
                  >
                    {count}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <hr className="border-zinc-100" />

        {/* State Filter */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              State / ROC
            </h3>
            {filters.states.length > 0 && (
              <span className="text-[11px] font-medium text-brand-600 tabular-nums">
                {filters.states.length} selected
              </span>
            )}
          </div>

          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={stateSearch}
              onChange={(e) => setStateSearch(e.target.value)}
              placeholder="Find a state..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-7 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15"
            />
            {stateSearch && (
              <button
                type="button"
                onClick={() => setStateSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Clear state filter search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-60 space-y-0.5 overflow-y-auto pr-1 thin-scroll">
            {filteredStates.length === 0 ? (
              <p className="px-2 py-3 text-xs text-slate-400">No state matches &ldquo;{stateSearch}&rdquo;</p>
            ) : (
              filteredStates.map((state) => {
                const checked = filters.states.includes(state);
                const count = stateCounts[state] ?? 0;

                return (
                  <label
                    key={state}
                    className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors ${
                      checked
                        ? 'bg-brand-50 text-brand-900 font-medium'
                        : count === 0
                          ? 'text-zinc-400 hover:bg-zinc-50'
                          : 'text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleState(state)}
                        className="h-4 w-4 shrink-0 rounded border-zinc-300 text-brand-500 accent-[#9b4db3] focus:ring-brand-500"
                      />
                      <span className="truncate">{state}</span>
                    </span>
                    <span
                      className={`ml-2 text-xs tabular-nums shrink-0 ${
                        checked ? 'font-semibold text-brand-700' : 'text-zinc-400'
                      }`}
                    >
                      {count}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>

        <hr className="border-slate-100" />

        {/* Company Class / Type */}
        <div>
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Entity Class
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {[
              { code: 'PTC', label: 'Private Ltd' },
              { code: 'PLC', label: 'Public Ltd' },
            ].map(({ code, label }) => {
              const active = filters.entityTypes.includes(code);
              const count = entityCounts[code] ?? 0;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => onToggleEntityType(code)}
                  className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all ${
                    active
                      ? 'border-brand-500 bg-brand-50 text-brand-900 shadow-xs'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-brand-300 hover:bg-zinc-50'
                  }`}
                >
                  <span className="text-xs font-semibold">{label}</span>
                  <span className={`mt-0.5 text-[11px] tabular-nums ${active ? 'text-brand-700' : 'text-zinc-400'}`}>
                    {count} {count === 1 ? 'record' : 'records'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <hr className="border-zinc-100" />

        {/* Former Name Toggle */}
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2.5 transition-colors hover:bg-zinc-50">
          <div className="flex items-start gap-2.5">
            <History className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
            <div>
              <p className="text-xs font-semibold text-zinc-800">Renamed companies only</p>
              <p className="text-[11px] text-zinc-500">
                Has a former name ({oldNameCount})
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={filters.onlyWithOldName}
            onChange={onToggleOldNameOnly}
            className="h-4 w-4 rounded border-zinc-300 text-brand-500 accent-[#9b4db3] focus:ring-brand-500"
          />
        </label>
      </div>

      {isMobile && (
        <div className="border-t border-zinc-200 bg-white p-4">
          <button
            type="button"
            onClick={onCloseMobile}
            className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold fs-btn-primary"
          >
            View results
          </button>
        </div>
      )}
    </div>
  );
}
