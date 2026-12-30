import { useState, useMemo, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import companiesCsvRaw from '../dataset/companies.csv?raw';
import { parseCompaniesCsv } from './utils/csvParser.js';
import {
  buildSearchIndex,
  searchCompanies,
  getDidYouMeanSuggestions,
  getFilterRelaxationInfo,
  summarizeTypoCorrections,
} from './utils/searchEngine.js';
import { Header, FileSureLogoMark } from './components/Header.jsx';
import { SearchHero } from './components/SearchHero.jsx';
import { FilterBar } from './components/FilterBar.jsx';
import { ActiveFilters } from './components/ActiveFilters.jsx';
import { CompanyCard } from './components/CompanyCard.jsx';
import { CompanyDrawer } from './components/CompanyDrawer.jsx';
import { EmptyState } from './components/EmptyState.jsx';
import { TextToSqlView } from './components/TextToSqlView.jsx';

const PAGE_SIZE = 20;

const INITIAL_FILTERS = {
  states: [],
  statuses: [],
  entityTypes: [],
  onlyWithOldName: false,
};

const STATUS_ORDER = ['Active', 'Amalgamated', 'Under Liquidation', 'Strike Off'];

function toggleValue(list, value) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export default function App() {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [sortBy, setSortBy] = useState('relevance');
  const [page, setPage] = useState(1);
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('search');

  const searchInputRef = useRef(null);

  // Parse CSV & build search index once
  const { companies, companiesByCin, searchIndex, allStates, allStatuses } = useMemo(() => {
    const parsed = parseCompaniesCsv(companiesCsvRaw);
    const byCin = new Map(parsed.map((c) => [c.company_number, c]));
    const index = buildSearchIndex(parsed);
    const states = [...new Set(parsed.map((c) => c.state))].sort((a, b) =>
      a.localeCompare(b),
    );
    const uniqueStatuses = [...new Set(parsed.map((c) => c.status))];
    uniqueStatuses.sort((a, b) => {
      const ia = STATUS_ORDER.indexOf(a);
      const ib = STATUS_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return {
      companies: parsed,
      companiesByCin: byCin,
      searchIndex: index,
      allStates: states,
      allStatuses: uniqueStatuses,
    };
  }, []);

  // Keyboard shortcut: "/" focuses search input
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (
        activeTab === 'search' &&
        e.key === '/' &&
        !selectedCompany &&
        !mobileFiltersOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, selectedCompany, mobileFiltersOpen]);

  // 1. Run search across entire dataset (unfiltered)
  const unfilteredMatches = useMemo(
    () => searchCompanies(searchIndex, query),
    [searchIndex, query],
  );

  // 2. Compute dynamic facet counts using cross-filtering so counts reflect the active search & other filters
  const facetCounts = useMemo(() => {
    const stateCounts = {};
    const statusCounts = {};
    const entityCounts = { PTC: 0, PLC: 0 };
    let oldNameCount = 0;

    for (const st of allStates) stateCounts[st] = 0;
    for (const s of allStatuses) statusCounts[s] = 0;

    for (const { company } of unfilteredMatches) {
      const matchState = filters.states.length === 0 || filters.states.includes(company.state);
      const matchStatus = filters.statuses.length === 0 || filters.statuses.includes(company.status);
      const matchEntity =
        filters.entityTypes.length === 0 || filters.entityTypes.includes(company.cin.classCode);
      const matchOldName = !filters.onlyWithOldName || company.hasOldName;

      if (matchStatus && matchEntity && matchOldName) {
        stateCounts[company.state] = (stateCounts[company.state] || 0) + 1;
      }
      if (matchState && matchEntity && matchOldName) {
        statusCounts[company.status] = (statusCounts[company.status] || 0) + 1;
      }
      if (matchState && matchStatus && matchOldName) {
        entityCounts[company.cin.classCode] = (entityCounts[company.cin.classCode] || 0) + 1;
      }
      if (matchState && matchStatus && matchEntity && company.hasOldName) {
        oldNameCount += 1;
      }
    }

    return { stateCounts, statusCounts, entityCounts, oldNameCount };
  }, [unfilteredMatches, filters, allStates, allStatuses]);

  // 3. Apply active filters
  const filteredMatches = useMemo(() => {
    return unfilteredMatches.filter(({ company }) => {
      if (filters.states.length > 0 && !filters.states.includes(company.state)) return false;
      if (filters.statuses.length > 0 && !filters.statuses.includes(company.status)) return false;
      if (
        filters.entityTypes.length > 0 &&
        !filters.entityTypes.includes(company.cin.classCode)
      ) {
        return false;
      }
      if (filters.onlyWithOldName && !company.hasOldName) return false;
      return true;
    });
  }, [unfilteredMatches, filters]);

  // 4. Sort results
  const sortedMatches = useMemo(() => {
    const items = [...filteredMatches];
    switch (sortBy) {
      case 'name_asc':
        items.sort((a, b) => a.company.name.localeCompare(b.company.name));
        break;
      case 'newest':
        items.sort((a, b) => b.company.incorporated.localeCompare(a.company.incorporated));
        break;
      case 'oldest':
        items.sort((a, b) => a.company.incorporated.localeCompare(b.company.incorporated));
        break;
      case 'capital_desc':
        items.sort((a, b) => b.company.paid_up_capital_inr - a.company.paid_up_capital_inr);
        break;
      case 'capital_asc':
        items.sort((a, b) => a.company.paid_up_capital_inr - b.company.paid_up_capital_inr);
        break;
      case 'relevance':
      default:
        // Already sorted by relevance score when searching; when query is empty, sort Active first then Name A-Z
        if (!query.trim()) {
          items.sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            return a.company.name.localeCompare(b.company.name);
          });
        }
        break;
    }
    return items;
  }, [filteredMatches, sortBy, query]);

  // 5. Spelling corrections banner & zero-match diagnostics
  const typoCorrections = useMemo(
    () => (query.trim() ? summarizeTypoCorrections(sortedMatches) : []),
    [query, sortedMatches],
  );

  const inlineQueryFacets = useMemo(
    () => (sortedMatches.length > 0 ? sortedMatches[0].inlineFacets || null : null),
    [sortedMatches],
  );

  const relaxation = useMemo(
    () => getFilterRelaxationInfo(unfilteredMatches, filters),
    [unfilteredMatches, filters],
  );

  const suggestions = useMemo(() => {
    if (sortedMatches.length > 0 || !query.trim()) return [];
    return getDidYouMeanSuggestions(searchIndex, query, 5);
  }, [sortedMatches.length, query, searchIndex]);

  // 6. Pagination
  const totalPages = Math.max(1, Math.ceil(sortedMatches.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedMatches = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return sortedMatches.slice(start, start + PAGE_SIZE);
  }, [sortedMatches, safePage]);

  // Handlers
  const handleQueryChange = (nextQuery) => {
    setQuery(nextQuery);
    setPage(1);
    if (sortBy !== 'relevance' && nextQuery.trim() && !query.trim()) {
      setSortBy('relevance');
    }
  };

  const handleToggleState = (state) => {
    setFilters((prev) => ({ ...prev, states: toggleValue(prev.states, state) }));
    setPage(1);
  };

  const handleToggleStatus = (status) => {
    setFilters((prev) => ({ ...prev, statuses: toggleValue(prev.statuses, status) }));
    setPage(1);
  };

  const handleToggleEntityType = (code) => {
    setFilters((prev) => ({ ...prev, entityTypes: toggleValue(prev.entityTypes, code) }));
    setPage(1);
  };

  const handleToggleOldNameOnly = () => {
    setFilters((prev) => ({ ...prev, onlyWithOldName: !prev.onlyWithOldName }));
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setPage(1);
  };

  const handleResetAll = () => {
    setQuery('');
    setFilters(INITIAL_FILTERS);
    setSortBy('relevance');
    setPage(1);
    setSelectedCompany(null);
    setActiveTab('search');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSampleClick = (sample) => {
    setQuery(sample);
    setFilters(INITIAL_FILTERS);
    setSortBy('relevance');
    setPage(1);
    searchInputRef.current?.focus();
  };

  const handleApplyCorrection = (from, to) => {
    const regex = new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const updated = regex.test(query) ? query.replace(regex, to) : to;
    setQuery(updated);
    setPage(1);
  };

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 260, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA]">
      <Header
        totalRecords={companies.length}
        onLogoClick={handleResetAll}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      {activeTab === 'sql' ? (
        <TextToSqlView
          companiesByCin={companiesByCin}
          onSelectCompany={setSelectedCompany}
        />
      ) : (
        <>
          <SearchHero
            query={query}
            onQueryChange={handleQueryChange}
            onClear={() => {
              setQuery('');
              setPage(1);
              searchInputRef.current?.focus();
            }}
            onSampleClick={handleSampleClick}
            inputRef={searchInputRef}
            totalMatches={sortedMatches.length}
            totalRecords={companies.length}
            onOpenSql={() => setActiveTab('sql')}
          />

          {/* Main Content Layout */}
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[276px_minmax(0,1fr)]">
          {/* Desktop Sidebar Filters */}
          <aside className="hidden lg:block">
            <div className="sticky top-22">
              <FilterBar
                allStates={allStates}
                allStatuses={allStatuses}
                stateCounts={facetCounts.stateCounts}
                statusCounts={facetCounts.statusCounts}
                entityCounts={facetCounts.entityCounts}
                oldNameCount={facetCounts.oldNameCount}
                filters={filters}
                onToggleState={handleToggleState}
                onToggleStatus={handleToggleStatus}
                onToggleEntityType={handleToggleEntityType}
                onToggleOldNameOnly={handleToggleOldNameOnly}
                onResetFilters={handleResetFilters}
              />
            </div>
          </aside>

          {/* Search Results Column */}
          <div className="min-w-0 space-y-4">
            <ActiveFilters
              query={query}
              totalFiltered={sortedMatches.length}
              totalUnfiltered={unfilteredMatches.length}
              filters={filters}
              sortBy={sortBy}
              onSortChange={(val) => {
                setSortBy(val);
                setPage(1);
              }}
              onRemoveState={handleToggleState}
              onRemoveStatus={handleToggleStatus}
              onRemoveEntityType={handleToggleEntityType}
              onToggleOldNameOnly={handleToggleOldNameOnly}
              onClearAll={handleResetFilters}
              onOpenMobileFilters={() => setMobileFiltersOpen(true)}
              typoCorrections={typoCorrections}
              onApplyCorrection={handleApplyCorrection}
              inlineQueryFacets={inlineQueryFacets}
            />

            {sortedMatches.length === 0 ? (
              <EmptyState
                query={query}
                filters={filters}
                relaxation={relaxation}
                suggestions={suggestions}
                onClearFilters={handleResetFilters}
                onClearStates={() => {
                  setFilters((prev) => ({ ...prev, states: [] }));
                  setPage(1);
                }}
                onClearStatuses={() => {
                  setFilters((prev) => ({ ...prev, statuses: [] }));
                  setPage(1);
                }}
                onClearEntityTypes={() => {
                  setFilters((prev) => ({ ...prev, entityTypes: [] }));
                  setPage(1);
                }}
                onClearOldNameOnly={handleToggleOldNameOnly}
                onClearQuery={() => {
                  setQuery('');
                  setPage(1);
                  searchInputRef.current?.focus();
                }}
                onApplySuggestion={(val) => {
                  setQuery(val);
                  setPage(1);
                  searchInputRef.current?.focus();
                }}
              />
            ) : (
              <>
                <div className="space-y-3">
                  {paginatedMatches.map((result) => (
                    <CompanyCard
                      key={result.company.company_number}
                      result={result}
                      onSelect={setSelectedCompany}
                      isSelected={
                        selectedCompany?.company_number === result.company.company_number
                      }
                    />
                  ))}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <nav
                    aria-label="Search results pagination"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
                  >
                    <p className="text-xs text-slate-500 tabular-nums">
                      Page <span className="font-semibold text-slate-900">{safePage}</span> of{' '}
                      <span className="font-semibold text-slate-900">{totalPages}</span>
                      {' · '}
                      Showing {(safePage - 1) * PAGE_SIZE + 1}–
                      {Math.min(safePage * PAGE_SIZE, sortedMatches.length)} of{' '}
                      {sortedMatches.length}
                    </p>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePageChange(safePage - 1)}
                        disabled={safePage <= 1}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Previous
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePageChange(safePage + 1)}
                        disabled={safePage >= totalPages}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </nav>
                )}
              </>
              )}
            </div>
          </div>
        </main>
        </>
      )}

      {/* Subtle Footer */}
      <footer className="mt-8 border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-zinc-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-brand-500">
            <FileSureLogoMark className="h-4 w-4" />
            <span
              className="text-xs font-extrabold tracking-[0.04em] uppercase"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              FILESURE
            </span>
            <span className="font-normal text-zinc-500">· Company Search</span>
          </div>
          <p className="text-center sm:text-right">
            Fuzzy search &amp; Text-to-SQL over 600 sample records in{' '}
            <span className="font-mono text-[11px] text-zinc-700">dataset/companies.csv</span>
          </p>
        </div>
      </footer>

      {/* Mobile Filters Slide-over */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] animate-backdrop-in"
            onClick={() => setMobileFiltersOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 ml-auto h-full w-full max-w-xs shadow-2xl animate-drawer-in">
            <FilterBar
              isMobile
              allStates={allStates}
              allStatuses={allStatuses}
              stateCounts={facetCounts.stateCounts}
              statusCounts={facetCounts.statusCounts}
              entityCounts={facetCounts.entityCounts}
              oldNameCount={facetCounts.oldNameCount}
              filters={filters}
              onToggleState={handleToggleState}
              onToggleStatus={handleToggleStatus}
              onToggleEntityType={handleToggleEntityType}
              onToggleOldNameOnly={handleToggleOldNameOnly}
              onResetFilters={handleResetFilters}
              onCloseMobile={() => setMobileFiltersOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Company Detail Slide-over Drawer */}
      <CompanyDrawer
        company={selectedCompany}
        allCompanies={companies}
        onClose={() => setSelectedCompany(null)}
        onSelectCompany={(next) => setSelectedCompany(next)}
      />
    </div>
  );
}
