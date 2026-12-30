import { useEffect, useState, useMemo } from 'react';
import {
  X,
  Copy,
  Check,
  History,
  Building2,
  MapPin,
  Calendar,
  IndianRupee,
  Hash,
  Layers,
  Info,
  ArrowRight,
} from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';

export function CompanyDrawer({ company, allCompanies, onClose, onSelectCompany }) {
  const [copied, setCopied] = useState(false);

  // Close on Escape and lock body scroll while open
  useEffect(() => {
    if (!company) return undefined;

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [company, onClose]);

  const relatedCompanies = useMemo(() => {
    if (!company) return { exactSameName: [], similarCoreName: [] };

    const exactSameName = allCompanies.filter(
      (c) =>
        c.company_number !== company.company_number &&
        c.exactNameKey === company.exactNameKey,
    );

    const exactIds = new Set(exactSameName.map((c) => c.company_number));
    const similarCoreName = allCompanies.filter(
      (c) =>
        c.company_number !== company.company_number &&
        !exactIds.has(c.company_number) &&
        c.coreName === company.coreName,
    );

    return { exactSameName, similarCoreName };
  }, [company, allCompanies]);

  if (!company) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(company.company_number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const { cin } = company;
  const cinSegments = cin.isValidFormat
    ? [
        { code: cin.listingCode, label: 'Listing', detail: cin.listingLabel },
        { code: cin.nicCode, label: 'NIC Code', detail: 'Industry code' },
        { code: cin.stateCode, label: 'State', detail: company.state },
        { code: cin.cinYear, label: 'Year', detail: 'Incorp. year' },
        { code: cin.classCode, label: 'Class', detail: cin.shortClassLabel },
        { code: cin.seqNumber, label: 'Seq No.', detail: 'Registration #' },
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-company-name"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] animate-backdrop-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl animate-drawer-in">
        {/* Header */}
        <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={company.status} size="md" />
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  <Building2 className="h-3 w-3" />
                  {cin.classLabel}
                </span>
              </div>
              <h2
                id="drawer-company-name"
                className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 leading-snug"
              >
                {company.name}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800">
                  <Hash className="h-3 w-3 text-slate-400" />
                  {company.company_number}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 transition-colors hover:border-brand-300 hover:text-brand-700"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied CIN
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy CIN
                    </>
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close company details"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {company.hasOldName && (
            <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs text-brand-900">
              <History className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <div>
                <p className="font-semibold text-brand-900">Previously known as</p>
                <p className="mt-0.5 text-brand-800">{company.old_name}</p>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 sm:px-6 thin-scroll">
          {/* Quick highlight KPIs */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <IndianRupee className="h-3.5 w-3.5 text-slate-400" />
                Paid-up Capital
              </p>
              <p className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums">
                {company.capitalCompact}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {company.capitalExact}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Incorporated
              </p>
              <p className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums">
                {company.incorporatedFormatted}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {company.ageYears !== null
                  ? `${company.ageYears} ${company.ageYears === 1 ? 'year' : 'years'} old`
                  : company.incorporated}
              </p>
            </div>
          </div>

          {/* Master Data Table */}
          <section>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Company Master Data
            </h3>
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {[
                { label: 'Registered Name', value: company.name },
                { label: 'Former / Old Name', value: company.old_name || 'None on record' },
                { label: 'Company Number (CIN)', value: company.company_number, mono: true },
                { label: 'Current Status', value: company.status },
                { label: 'State of Registration', value: `${company.state}${cin.stateCode ? ` (${cin.stateCode})` : ''}` },
                { label: 'Company Class', value: cin.classLabel },
                { label: 'Listing Status', value: cin.listingLabel },
                { label: 'Incorporation Date', value: `${company.incorporatedFormatted} (${company.incorporated})` },
                { label: 'Paid-up Capital (INR)', value: company.capitalExact },
              ].map((row) => (
                <div key={row.label} className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-3 sm:gap-3">
                  <dt className="text-xs font-medium text-slate-500">{row.label}</dt>
                  <dd
                    className={`text-xs font-semibold text-slate-900 sm:col-span-2 ${
                      row.mono ? 'font-mono tracking-tight' : ''
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* CIN Anatomy Breakdown */}
          {cinSegments.length > 0 && (
            <section>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                CIN Breakdown
              </h3>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {cinSegments.map((seg) => (
                  <div
                    key={seg.label}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 p-2 text-center"
                  >
                    <p className="font-mono text-xs font-bold text-brand-600">{seg.code}</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-zinc-700">{seg.label}</p>
                    <p className="text-[9px] text-zinc-500 leading-tight">{seg.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Disambiguation: Other companies with the exact same name */}
          {(relatedCompanies.exactSameName.length > 0 ||
            relatedCompanies.similarCoreName.length > 0) && (
            <section>
              <div className="mb-3 flex items-center gap-2">
                <Layers className="h-4 w-4 text-slate-500" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Compare Similar Companies ({relatedCompanies.exactSameName.length + relatedCompanies.similarCoreName.length})
                </h3>
              </div>

              <div className="space-y-2">
                {relatedCompanies.exactSameName.map((other) => (
                  <button
                    key={other.company_number}
                    type="button"
                    onClick={() => onSelectCompany(other)}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3 text-left transition-all hover:border-brand-300 hover:bg-brand-50/50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900">
                          Same exact name
                        </span>
                        <StatusBadge status={other.status} />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-600">
                        {other.company_number}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="h-3 w-3 text-slate-400" />
                          {other.state}
                        </span>
                        <span>Inc. {other.incorporatedYear}</span>
                        <span className="font-semibold text-slate-800">{other.capitalCompact}</span>
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500" />
                  </button>
                ))}

                {relatedCompanies.similarCoreName.map((other) => (
                  <button
                    key={other.company_number}
                    type="button"
                    onClick={() => onSelectCompany(other)}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 text-left transition-all hover:border-brand-300 hover:bg-brand-50/40"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-slate-900">
                          {other.name}
                        </span>
                        <StatusBadge status={other.status} />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-500">
                        {other.company_number}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[11px] text-slate-500">
                        <span>{other.state}</span>
                        <span>Inc. {other.incorporatedYear}</span>
                        <span className="font-medium text-slate-700">{other.capitalCompact}</span>
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Dataset Transparency Note */}
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <p className="leading-relaxed">
              This record is loaded directly from <span className="font-mono text-[11px] font-medium text-slate-700">dataset/companies.csv</span> (600 sample records). Additional MCA modules such as directors, financials, and filed documents are not included in this CSV file.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
