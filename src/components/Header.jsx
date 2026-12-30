import { Database, Search, TerminalSquare } from 'lucide-react';

/**
 * Geometric FileSure square-block "F" monogram matching the brand mark.
 */
export function FileSureLogoMark({ className = 'h-6 w-6' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Top row */}
      <rect x="2" y="2" width="4.5" height="4.5" rx="0.8" fill="currentColor" />
      <rect x="7.5" y="2" width="4.5" height="4.5" rx="0.8" fill="currentColor" opacity="0.45" />
      <rect x="13" y="2" width="4.5" height="4.5" rx="0.8" fill="currentColor" />
      {/* Upper middle row */}
      <rect x="2" y="7.5" width="4.5" height="4.5" rx="0.8" fill="currentColor" opacity="0.7" />
      <rect x="13" y="7.5" width="4.5" height="4.5" rx="0.8" fill="currentColor" opacity="0.3" />
      {/* Middle row */}
      <rect x="2" y="13" width="4.5" height="4.5" rx="0.8" fill="currentColor" />
      <rect x="7.5" y="13" width="4.5" height="4.5" rx="0.8" fill="currentColor" />
      <rect x="13" y="13" width="4.5" height="4.5" rx="0.8" fill="currentColor" opacity="0.55" />
      {/* Bottom stem */}
      <rect x="2" y="18.5" width="4.5" height="4.5" rx="0.8" fill="currentColor" />
      <rect x="13" y="18.5" width="4.5" height="4.5" rx="0.8" fill="currentColor" />
      <rect x="18.5" y="7.5" width="3.5" height="4.5" rx="0.8" fill="currentColor" opacity="0.22" />
    </svg>
  );
}

export function Header({ totalRecords, onLogoClick, activeTab = 'search', onTabChange }) {
  const tabs = [
    { id: 'search', label: 'Company Search', icon: Search },
    { id: 'sql', label: 'Text to SQL', icon: TerminalSquare, badge: 'New' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/90 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onLogoClick}
          className="group flex shrink-0 items-center gap-2 text-left text-brand-500 transition-opacity hover:opacity-90 focus:outline-none"
          aria-label="FILESURE home — reset search"
        >
          <FileSureLogoMark className="h-6 w-6 shrink-0" />
          <span
            className="text-[19px] font-extrabold tracking-[0.04em] text-brand-500 leading-none uppercase"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            FILESURE
          </span>
        </button>

        {/* Clean center navigation matching filesure.in */}
        <nav aria-label="App modes" className="hidden sm:flex items-center gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange?.(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-brand-500' : 'text-zinc-400'}`} />
                {tab.label}
                {tab.badge && !isActive && (
                  <span className="ml-0.5 rounded-full bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600">
            <Database className="h-3.5 w-3.5 text-brand-500" />
            <span className="tabular-nums font-semibold text-zinc-900">
              {totalRecords.toLocaleString('en-IN')}
            </span>
            <span>companies</span>
          </div>
          {activeTab === 'search' ? (
            <button
              type="button"
              onClick={() => onTabChange?.('sql')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold fs-btn-primary"
            >
              <TerminalSquare className="h-3.5 w-3.5" />
              Try Text to SQL
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onTabChange?.('search')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold fs-btn-secondary"
            >
              <Search className="h-3.5 w-3.5" />
              Back to Search
            </button>
          )}
        </div>
      </div>

      {/* Mobile mode switcher */}
      <div className="flex border-t border-zinc-100 bg-white px-4 py-2 sm:hidden">
        <div className="grid w-full grid-cols-2 gap-1 rounded-xl border border-zinc-200 bg-zinc-50 p-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange?.(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-white text-brand-700 shadow-xs ring-1 ring-brand-200/70'
                    : 'text-zinc-600'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-brand-500' : 'text-zinc-400'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
