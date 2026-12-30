import { useState } from 'react';
import {
  MapPin,
  Calendar,
  IndianRupee,
  Copy,
  Check,
  History,
  Building2,
  ChevronRight,
  Layers,
  Sparkles,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';
import { HighlightText } from './HighlightText.jsx';

export function CompanyCard({ result, onSelect, isSelected = false }) {
  const { company, matchedField, matchedTokens, isTypo, matchType, label } = result;
  const [copied, setCopied] = useState(false);

  const handleCopyCIN = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(company.company_number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API unavailable in restricted contexts; fail silently
    }
  };

  const nameTokens = matchedField === 'name' ? matchedTokens : [];
  const oldNameTokens = matchedField === 'old_name' ? matchedTokens : [];
  const cinTokens = matchedField === 'company_number' ? matchedTokens : [];

  const isOldNameMatch = matchedField === 'old_name';
  const isCinMatch = matchedField === 'company_number';
  const showMatchPill =
    isOldNameMatch || isCinMatch || (isTypo && matchType !== 'all');

  return (
    <article
      onClick={() => onSelect(company)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(company);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`View details for ${company.name}, CIN ${company.company_number}`}
      className={`group relative cursor-pointer rounded-2xl border bg-white p-4 transition-all sm:p-5 focus:outline-none focus:ring-4 focus:ring-brand-500/15 ${
        isSelected
          ? 'border-brand-500 ring-2 ring-brand-500/20 shadow-md shadow-brand-900/5'
          : 'border-zinc-200/90 shadow-xs hover:border-brand-300 hover:shadow-md hover:shadow-zinc-900/5'
      }`}
    >
      {/* Top row: Name + Status */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold tracking-tight text-zinc-900 transition-colors group-hover:text-brand-700 sm:text-[17px]">
              <HighlightText text={company.name} tokens={nameTokens} />
            </h3>
            {company.sameNameCount > 1 && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200/80"
                title={`${company.sameNameCount} companies in the dataset share this exact name — check State, CIN, Incorporation Date, and Capital to tell them apart`}
              >
                <Layers className="h-3 w-3 text-slate-500" />
                {company.sameNameCount} share this name
              </span>
            )}
          </div>

          {/* Match reason / Former name */}
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {showMatchPill && label && (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  isOldNameMatch
                    ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200'
                    : isCinMatch
                      ? 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80'
                      : 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200'
                }`}
              >
                {isOldNameMatch ? (
                  <History className="h-3 w-3" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                {label}
              </span>
            )}

            {company.hasOldName && (
              <p
                className={`inline-flex items-center gap-1 text-xs ${
                  isOldNameMatch
                    ? 'font-medium text-brand-800'
                    : 'text-zinc-500'
                }`}
              >
                {!isOldNameMatch && <History className="h-3 w-3 shrink-0 text-zinc-400" />}
                <span className="text-zinc-400">Formerly:</span>{' '}
                <span>
                  <HighlightText
                    text={company.old_name}
                    tokens={oldNameTokens}
                    highlightClass="bg-brand-100 text-brand-900 rounded-[3px] px-0.5 font-semibold"
                  />
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
          <StatusBadge status={company.status} />
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-inset ring-slate-200/70">
            <Building2 className="h-3 w-3 text-slate-400" />
            {company.cin.shortClassLabel}
          </span>
        </div>
      </div>

      {/* Disambiguation metadata grid: CIN, State, Incorporated, Capital */}
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-3.5 sm:grid-cols-4">
        {/* CIN */}
        <div className="col-span-2 sm:col-span-1 min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            CIN Number
          </p>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="truncate font-mono text-xs font-medium text-slate-800 tabular-nums">
              <HighlightText
                text={company.company_number}
                tokens={cinTokens}
                highlightClass="bg-sky-100 text-sky-950 rounded-[3px] px-0.5 font-semibold"
              />
            </span>
            <button
              type="button"
              onClick={handleCopyCIN}
              className="shrink-0 rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              aria-label={`Copy CIN ${company.company_number}`}
              title={copied ? 'Copied!' : 'Copy CIN'}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* State */}
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            State
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-800 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{company.state}</span>
            {company.cin.stateCode && (
              <span className="hidden xl:inline text-[11px] font-mono text-slate-400">
                ({company.cin.stateCode})
              </span>
            )}
          </p>
        </div>

        {/* Incorporated */}
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Incorporated
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-800 tabular-nums">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{company.incorporatedFormatted}</span>
            {company.ageYears !== null && (
              <span className="hidden md:inline text-[11px] text-slate-400">
                ({company.ageYears}y)
              </span>
            )}
          </p>
        </div>

        {/* Paid-up Capital */}
        <div className="flex items-end justify-between gap-2 min-w-0">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Paid-up Capital
            </p>
            <p className="mt-0.5 flex items-center gap-0.5 text-xs font-semibold text-slate-900 tabular-nums">
              <IndianRupee className="h-3 w-3 shrink-0 text-slate-400" />
              <span>{company.capitalCompact.replace('₹', '')}</span>
            </p>
          </div>
          <ChevronRight
            className="hidden sm:block h-4 w-4 shrink-0 text-zinc-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500"
            aria-hidden="true"
          />
        </div>
      </div>
    </article>
  );
}
