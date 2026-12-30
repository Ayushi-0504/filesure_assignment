export const STATUS_META = {
  Active: {
    label: 'Active',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  Amalgamated: {
    label: 'Amalgamated',
    badgeClass: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200',
    dotClass: 'bg-blue-500',
  },
  'Under Liquidation': {
    label: 'Under Liquidation',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
    dotClass: 'bg-amber-500',
  },
  'Strike Off': {
    label: 'Strike Off',
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
    dotClass: 'bg-rose-500',
  },
};

export function StatusBadge({ status, size = 'sm' }) {
  const meta = STATUS_META[status] || {
    label: status || 'Unknown',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
    dotClass: 'bg-slate-400',
  };

  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-xs font-semibold gap-1.5'
      : 'px-2 py-0.5 text-[11px] font-semibold gap-1.5';

  return (
    <span className={`inline-flex items-center rounded-full whitespace-nowrap ${sizeClass} ${meta.badgeClass}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${meta.dotClass}`} aria-hidden="true" />
      {meta.label}
    </span>
  );
}
