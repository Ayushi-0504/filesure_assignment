import Papa from 'papaparse';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const CIN_CLASS_LABELS = {
  PTC: 'Private Limited',
  PLC: 'Public Limited',
  OPC: 'One Person Company',
  FTC: 'Foreign Company',
  NPL: 'Section 8 / Not-for-Profit',
  GOI: 'Government Company',
  SGC: 'State Govt. Company',
};

const CIN_LISTING_LABELS = {
  U: 'Unlisted',
  L: 'Listed',
};

/**
 * Parses a standard 21-character Indian Corporate Identity Number (CIN).
 * Format: [L/U][5-digit NIC][2-letter State][4-digit Year][3-letter Class][6-digit Seq]
 */
export function parseCIN(cin = '') {
  const cleaned = String(cin).trim().toUpperCase();
  const match = cleaned.match(/^([UL])(\d{5})([A-Z]{2})(\d{4})([A-Z]{3})(\d{6})$/);

  if (!match) {
    return {
      isValidFormat: false,
      raw: cleaned,
      listingCode: '',
      listingLabel: 'Unknown',
      nicCode: '',
      stateCode: '',
      cinYear: '',
      classCode: '',
      classLabel: 'Company',
      shortClassLabel: 'Company',
      seqNumber: '',
    };
  }

  const [, listingCode, nicCode, stateCode, cinYear, classCode, seqNumber] = match;
  const classLabel = CIN_CLASS_LABELS[classCode] || classCode;
  const shortClassLabel =
    classCode === 'PTC'
      ? 'Private Ltd'
      : classCode === 'PLC'
        ? 'Public Ltd'
        : classLabel;

  return {
    isValidFormat: true,
    raw: cleaned,
    listingCode,
    listingLabel: CIN_LISTING_LABELS[listingCode] || listingCode,
    nicCode,
    stateCode,
    cinYear,
    classCode,
    classLabel,
    shortClassLabel,
    seqNumber,
  };
}

/**
 * Formats ISO date string (YYYY-MM-DD) as "23 Oct 1997"
 */
export function formatDate(isoDate) {
  if (!isoDate) return '—';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!year || monthIdx < 0 || monthIdx > 11 || !day) return isoDate;
  return `${day} ${MONTH_SHORT[monthIdx]} ${year}`;
}

/**
 * Computes age in whole years from an ISO date string relative to reference date.
 */
export function getAgeYears(isoDate, referenceDate = new Date()) {
  if (!isoDate) return null;
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  let age = referenceDate.getFullYear() - y;
  const monthDiff = referenceDate.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getDate() < d)) {
    age -= 1;
  }
  return Math.max(0, age);
}

/**
 * Formats INR amount in Indian numbering system, e.g. ₹4,29,00,000
 */
export function formatINRExact(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

/**
 * Formats INR amount in compact Indian units (Cr / L / K), e.g. ₹4.29 Cr, ₹6.00 L
 */
export function formatCapitalCompact(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '—';
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Cr`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(num % 100000 === 0 ? 0 : 2)} L`;
  }
  if (num >= 1000) {
    return `₹${(num / 1000).toFixed(0)} K`;
  }
  return `₹${num}`;
}

/**
 * Strips common legal & geographic suffixes to derive the core comparable brand+sector name.
 */
export function getCoreName(name = '') {
  return String(name)
    .toLowerCase()
    .replace(/[().,]/g, ' ')
    .replace(/\b(private|pvt|limited|ltd|llp|opc|india|co|company)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses companies.csv text into enriched company records.
 */
export function parseCompaniesCsv(csvText) {
  const parsed = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
    transform: (v) => (typeof v === 'string' ? v.trim() : v),
  });

  const rows = (parsed.data || []).filter((r) => r.company_number && r.name);

  // Count exact normalized names across the entire dataset to flag duplicates
  const exactNameCounts = new Map();
  const coreNameCounts = new Map();

  for (const row of rows) {
    const exactKey = row.name.toLowerCase().replace(/\s+/g, ' ').trim();
    exactNameCounts.set(exactKey, (exactNameCounts.get(exactKey) || 0) + 1);

    const coreKey = getCoreName(row.name);
    coreNameCounts.set(coreKey, (coreNameCounts.get(coreKey) || 0) + 1);
  }

  return rows.map((row) => {
    const cin = parseCIN(row.company_number);
    const capitalNum = Number(row.paid_up_capital_inr) || 0;
    const exactNameKey = row.name.toLowerCase().replace(/\s+/g, ' ').trim();
    const coreName = getCoreName(row.name);
    const incorporatedYear = Number(String(row.incorporated).slice(0, 4)) || null;
    const ageYears = getAgeYears(row.incorporated);

    return {
      company_number: row.company_number,
      name: row.name,
      old_name: row.old_name || '',
      state: row.state,
      incorporated: row.incorporated,
      incorporatedFormatted: formatDate(row.incorporated),
      incorporatedYear,
      ageYears,
      status: row.status,
      paid_up_capital_inr: capitalNum,
      capitalCompact: formatCapitalCompact(capitalNum),
      capitalExact: formatINRExact(capitalNum),
      cin,
      exactNameKey,
      coreName,
      sameNameCount: exactNameCounts.get(exactNameKey) || 1,
      sameCoreNameCount: coreNameCounts.get(coreName) || 1,
      hasOldName: Boolean(row.old_name),
    };
  });
}
