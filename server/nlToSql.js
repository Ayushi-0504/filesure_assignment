/**
 * Deterministic, typo-tolerant Natural Language -> SQLite SELECT converter.
 * Uses live metadata from the SQLite companies table (states, statuses, vocab, capital/year ranges).
 * Returns BOTH parameterized SQL (for safe execution) and formatted readable SQL (for display).
 */

const STATE_CODE_MAP = {
  dl: 'Delhi',
  gj: 'Gujarat',
  ka: 'Karnataka',
  kl: 'Kerala',
  mh: 'Maharashtra',
  rj: 'Rajasthan',
  tn: 'Tamil Nadu',
  tg: 'Telangana',
  ts: 'Telangana',
  up: 'Uttar Pradesh',
  wb: 'West Bengal',
};

const STATE_ALIASES = {
  delhi: 'Delhi',
  'new delhi': 'Delhi',
  gujarat: 'Gujarat',
  gujrat: 'Gujarat',
  karnataka: 'Karnataka',
  karnatka: 'Karnataka',
  bangalore: 'Karnataka',
  bengaluru: 'Karnataka',
  kerala: 'Kerala',
  kerla: 'Kerala',
  maharashtra: 'Maharashtra',
  maharastra: 'Maharashtra',
  mumbai: 'Maharashtra',
  pune: 'Maharashtra',
  rajasthan: 'Rajasthan',
  rajasthn: 'Rajasthan',
  jaipur: 'Rajasthan',
  'tamil nadu': 'Tamil Nadu',
  tamilnadu: 'Tamil Nadu',
  chennai: 'Tamil Nadu',
  telangana: 'Telangana',
  telengana: 'Telangana',
  hyderabad: 'Telangana',
  'uttar pradesh': 'Uttar Pradesh',
  uttarpradesh: 'Uttar Pradesh',
  'west bengal': 'West Bengal',
  westbengal: 'West Bengal',
  kolkata: 'West Bengal',
};

function damerauLevenshtein(a, b, maxDist = Infinity) {
  const la = a.length;
  const lb = b.length;
  if (a === b) return 0;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (!la) return lb;
  if (!lb) return la;

  let prevPrev = new Array(lb + 1).fill(0);
  let prev = Array.from({ length: lb + 1 }, (_, i) => i);
  let curr = new Array(lb + 1).fill(0);

  for (let i = 1; i <= la; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, prevPrev[j - 2] + 1);
      }
      curr[j] = best;
      if (best < rowMin) rowMin = best;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prevPrev;
    prevPrev = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb];
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

function formatReadableSql(parameterizedSql, params) {
  let i = 0;
  return parameterizedSql.replace(/\?/g, () => {
    const val = params[i];
    i += 1;
    return sqlLiteral(val);
  });
}

function formatINRCompact(num) {
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(num % 10000000 === 0 ? 0 : 2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(num % 100000 === 0 ? 0 : 2)} L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(0)} K`;
  return `₹${num}`;
}

/**
 * Parses a numeric value with optional Indian currency multiplier (crore/cr, lakh/lac/l, k/thousand, million/m).
 */
function parseCapitalNumber(rawNum, rawUnit = '') {
  const cleaned = String(rawNum).replace(/,/g, '').replace(/[₹$]/g, '').trim();
  const base = Number(cleaned);
  if (!Number.isFinite(base)) return null;

  const u = String(rawUnit || '').trim().toLowerCase();
  if (/^(cr|crs|crore|crores)$/.test(u)) return Math.round(base * 10000000);
  if (/^(l|lac|lacs|lakh|lakhs)$/.test(u)) return Math.round(base * 100000);
  if (/^(k|thousand|thousands)$/.test(u)) return Math.round(base * 1000);
  if (/^(m|mn|million|millions)$/.test(u)) return Math.round(base * 1000000);
  return Math.round(base);
}

/**
 * Detects a fuzzy match of a multi-word phrase (like "strike offf" -> "Strike Off") inside lowerText.
 */
function findFuzzyPhraseMatch(lowerText, targetPhrase) {
  const target = targetPhrase.toLowerCase();
  const escaped = escapeRegExp(target).replace(/\s+/g, '\\s+');
  const exactRegex = new RegExp(`\\b${escaped}\\b`, 'i');
  if (exactRegex.test(lowerText)) {
    return { matchedText: lowerText.match(exactRegex)[0], isFuzzy: false };
  }

  // Sliding window of same word count (handles typos like "strike offf", "under liqidtion", "amalgamted")
  const targetWords = target.split(/\s+/);
  const textWords = lowerText
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (let i = 0; i <= textWords.length - targetWords.length; i += 1) {
    const windowWords = textWords.slice(i, i + targetWords.length);
    const windowStr = windowWords.join(' ');
    const maxDist = target.length >= 10 ? 3 : target.length >= 6 ? 2 : 1;
    const dist = damerauLevenshtein(windowStr, target, maxDist);
    if (dist <= maxDist) {
      // Require strong similarity and matching starting letter to avoid false hits
      const sim = 1 - dist / Math.max(windowStr.length, target.length);
      if (sim >= 0.72 && windowWords[0][0] === targetWords[0][0]) {
        return { matchedText: windowStr, isFuzzy: true };
      }
    }
  }

  return null;
}

// Shared terminator lookahead so name / old_name value extraction stops cleanly before the next filter or clause
const NAME_CLAUSE_TERMINATOR =
  '(?:\\s+(?:and|or|in|from|with|without|where|having|whose|that|which|status|state|cin|company\\s+number|paid\\s+up|capital|inr|incorporated|registered|founded|started|formed|created|before|after|since|between|prior|earlier|renamed|old\\s+name|former\\s+name|previous\\s+name|formerly|active|inactive|amalgamated|strike\\s+off+|struck\\s+off|under\\s+liquidation|liquidation|order|sort|sorted|group|limit|top|first|last|only)\\b|[,;]|$)';

/**
 * Extracts a quoted or unquoted company/old name value immediately following a matched prefix regex.
 * Stops cleanly at the closing quote or at NAME_CLAUSE_TERMINATOR.
 */
function matchClauseValue(text, prefixPattern) {
  const quoted = text.match(new RegExp(`${prefixPattern}\\s*['"]([^'"]{2,40})['"]`, 'i'));
  if (quoted) return quoted[1].trim();
  const unquoted = text.match(
    new RegExp(`${prefixPattern}\\s*([a-z0-9][a-z0-9\\s]{0,30}?)(?=${NAME_CLAUSE_TERMINATOR})`, 'i'),
  );
  return unquoted ? unquoted[1].trim() : null;
}

/**
 * Converts a natural-language question into a safe parameterized SQLite query.
 */
export function convertTextToSql(rawPrompt, metadata) {
  const prompt = String(rawPrompt || '').trim();
  if (!prompt) {
    return {
      ok: false,
      error: 'Please enter a natural-language query.',
    };
  }

  // Replace underscores so "paid_up_capital_INR" works smoothly alongside "paid up capital"
  const lower = prompt.toLowerCase().replace(/\s+/g, ' ');
  const normalized = lower.replace(/[_]+/g, ' ');

  const whereClauses = [];
  const params = [];
  const explanation = [];
  const warnings = [];
  let matchedSomething = false;

  // Track text spans consumed by structured clauses so leftovers can be analyzed safely
  let remaining = normalized;

  // ---------------------------------------------------------------------------
  // 1. STATUS FILTERS (exact + typo-tolerant, including negations)
  // ---------------------------------------------------------------------------
  const matchedStatuses = [];
  let negateStatus = false;

  // Special synonyms / negations
  if (/\b(not\s+active|inactive|non[\s-]?active)\b/.test(normalized)) {
    negateStatus = true;
    whereClauses.push('status != ?');
    params.push('Active');
    explanation.push('Filtered status != "Active" (from "inactive" / "not active").');
    matchedSomething = true;
  } else {
    // Check explicit negation before status words
    const hasNotStatus =
      /\b(not|except|excluding|without)\s+(equal\s+to\s+|=\s*)?(status\s+)?(active|amalgamated|strike\s*off+|struck\s*off|under\s*liquidation|liquidation)\b/i.test(
        normalized,
      );

    for (const status of metadata.distinctStatuses) {
      const hit = findFuzzyPhraseMatch(normalized, status);
      if (hit) {
        matchedStatuses.push(status);
        if (hit.isFuzzy) {
          explanation.push(`Interpreted status "${hit.matchedText}" → "${status}".`);
        }
      }
    }

    // Common natural-language synonyms for statuses
    if (!matchedStatuses.includes('Strike Off') && /\b(struck\s*off|striked\s*off|strk\s*off|strikeoff)\b/.test(normalized)) {
      matchedStatuses.push('Strike Off');
      explanation.push('Interpreted "struck off / strikeoff" → status "Strike Off".');
    }
    if (
      !matchedStatuses.includes('Under Liquidation') &&
      /\b(liquidated|liquidation|under\s+liq\w*)\b/.test(normalized)
    ) {
      matchedStatuses.push('Under Liquidation');
      explanation.push('Interpreted liquidation phrase → status "Under Liquidation".');
    }
    if (!matchedStatuses.includes('Amalgamated') && /\b(merged|amalgam\w*)\b/.test(normalized)) {
      matchedStatuses.push('Amalgamated');
      explanation.push('Interpreted merge phrase → status "Amalgamated".');
    }

    if (matchedStatuses.length > 0) {
      matchedSomething = true;
      const uniqueStatuses = [...new Set(matchedStatuses)];
      if (hasNotStatus) {
        negateStatus = true;
        if (uniqueStatuses.length === 1) {
          whereClauses.push('status != ?');
          params.push(uniqueStatuses[0]);
          explanation.push(`Excluded status "${uniqueStatuses[0]}".`);
        } else {
          whereClauses.push(`status NOT IN (${uniqueStatuses.map(() => '?').join(', ')})`);
          params.push(...uniqueStatuses);
          explanation.push(`Excluded statuses: ${uniqueStatuses.join(', ')}.`);
        }
      } else if (uniqueStatuses.length === 1) {
        whereClauses.push('status = ?');
        params.push(uniqueStatuses[0]);
        explanation.push(`Filtered status = "${uniqueStatuses[0]}".`);
      } else {
        whereClauses.push(`status IN (${uniqueStatuses.map(() => '?').join(', ')})`);
        params.push(...uniqueStatuses);
        explanation.push(`Filtered status in (${uniqueStatuses.join(', ')}).`);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. STATE FILTERS (exact, aliases, cities, 2-letter codes, fuzzy spelling)
  // ---------------------------------------------------------------------------
  const matchedStates = [];

  for (const [alias, canonical] of Object.entries(STATE_ALIASES)) {
    const regex = new RegExp(`\\b${escapeRegExp(alias)}\\b`, 'i');
    if (regex.test(normalized)) {
      if (!matchedStates.includes(canonical)) {
        matchedStates.push(canonical);
        if (alias.toLowerCase() !== canonical.toLowerCase()) {
          explanation.push(`Interpreted "${alias}" → state "${canonical}".`);
        }
      }
    }
  }

  // Check 2-letter state codes when preceded by "in", "from", "state", "state =", etc.
  const codeRegex = /\b(?:in|from|state(?:\s*(?:=|is|equals?))?)\s+([a-z]{2})\b/gi;
  let codeMatch;
  while ((codeMatch = codeRegex.exec(normalized)) !== null) {
    const code = codeMatch[1].toLowerCase();
    const mapped = STATE_CODE_MAP[code];
    if (mapped && !matchedStates.includes(mapped)) {
      matchedStates.push(mapped);
      explanation.push(`Interpreted state code "${code.toUpperCase()}" → "${mapped}".`);
    }
  }

  // Fuzzy match canonical states if none matched directly
  if (matchedStates.length === 0) {
    for (const st of metadata.distinctStates) {
      const hit = findFuzzyPhraseMatch(normalized, st);
      if (hit && hit.isFuzzy) {
        matchedStates.push(st);
        explanation.push(`Interpreted "${hit.matchedText}" → state "${st}".`);
      }
    }
  }

  if (matchedStates.length > 0) {
    matchedSomething = true;
    const hasNotState = /\b(not\s+in|outside|except|excluding)\s+(?:the\s+state\s+)?[a-z]/i.test(normalized);
    if (hasNotState && matchedStates.length === 1) {
      whereClauses.push('state != ?');
      params.push(matchedStates[0]);
      explanation.push(`Excluded state "${matchedStates[0]}".`);
    } else if (matchedStates.length === 1) {
      whereClauses.push('state = ?');
      params.push(matchedStates[0]);
      explanation.push(`Filtered state = "${matchedStates[0]}".`);
    } else {
      whereClauses.push(`state IN (${matchedStates.map(() => '?').join(', ')})`);
      params.push(...matchedStates);
      explanation.push(`Filtered state in (${matchedStates.join(', ')}).`);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. NUMERIC CAPITAL FILTERS (paid_up_capital_inr)
  // ---------------------------------------------------------------------------
  const unitPat = '(?:crores?|crs?|cr|lakhs?|lacs?|l|thousands?|k|millions?|mn|m)?';
  const numPat = '(?:₹\\s*|rs\\.?\\s*|inr\\s*)?(\\d[\\d,]*(?:\\.\\d+)?)\\s*(' + unitPat.slice(3, -2) + ')?';

  // Between X and Y
  const betweenCapRegex = new RegExp(
    `(?:capital|paid\\s+up\\s+capital(?:\\s+inr)?|inr)?\\s*(?:between|from)\\s+${numPat}\\s+(?:and|to)\\s+${numPat}`,
    'i',
  );
  const betweenCapMatch = normalized.match(betweenCapRegex);
  if (betweenCapMatch) {
    const lowRaw = betweenCapMatch[1];
    const lowUnit = betweenCapMatch[2] || betweenCapMatch[4] || '';
    const highRaw = betweenCapMatch[3];
    const highUnit = betweenCapMatch[4] || '';
    const low = parseCapitalNumber(lowRaw, lowUnit);
    const high = parseCapitalNumber(highRaw, highUnit);

    // Guard against matching years like "between 2010 and 2020"
    const looksLikeYearRange =
      !lowUnit && !highUnit && low >= 1900 && low <= 2100 && high >= 1900 && high <= 2100;

    if (!looksLikeYearRange && low !== null && high !== null) {
      const [lo, hi] = low <= high ? [low, high] : [high, low];
      whereClauses.push('paid_up_capital_inr BETWEEN ? AND ?');
      params.push(lo, hi);
      explanation.push(
        `Filtered paid_up_capital_inr between ${formatINRCompact(lo)} (${lo.toLocaleString('en-IN')}) and ${formatINRCompact(hi)} (${hi.toLocaleString('en-IN')}).`,
      );
      matchedSomething = true;
      remaining = remaining.replace(betweenCapMatch[0], ' ');
    }
  }

  // Single operator comparisons (>, >=, <, <=, =, !=)
  if (!betweenCapMatch || !whereClauses.some((c) => c.includes('paid_up_capital_inr'))) {
    const capRules = [
      {
        op: '>=',
        regex: new RegExp(
          `(?:paid\\s+up\\s+capital(?:\\s+inr)?|capital|inr)\\s*(?:>=|at\\s+least|minimum|min\\b|greater\\s+than\\s+or\\s+equal(?:\\s+to)?|more\\s+than\\s+or\\s+equal(?:\\s+to)?|not\\s+less\\s+than)\\s*${numPat}`,
          'i',
        ),
      },
      {
        op: '<=',
        regex: new RegExp(
          `(?:paid\\s+up\\s+capital(?:\\s+inr)?|capital|inr)\\s*(?:<=|at\\s+most|maximum|max\\b|less\\s+than\\s+or\\s+equal(?:\\s+to)?|not\\s+more\\s+than|up\\s*to)\\s*${numPat}`,
          'i',
        ),
      },
      {
        op: '>',
        regex: new RegExp(
          `(?:paid\\s+up\\s+capital(?:\\s+inr)?|capital|inr)\\s*(?:>|greater\\s+than|more\\s+than|above|over|exceeds?|exceeding|higher\\s+than)\\s*${numPat}`,
          'i',
        ),
      },
      {
        op: '<',
        regex: new RegExp(
          `(?:paid\\s+up\\s+capital(?:\\s+inr)?|capital|inr)\\s*(?:<|less\\s+than|below|under|lower\\s+than|fewer\\s+than)\\s*${numPat}`,
          'i',
        ),
      },
      {
        op: '=',
        regex: new RegExp(
          `(?:paid\\s+up\\s+capital(?:\\s+inr)?|capital|inr)\\s*(?:==|=|equals?(?:\\s+to)?|is|of)\\s*${numPat}`,
          'i',
        ),
      },
    ];

    for (const rule of capRules) {
      const m = remaining.match(rule.regex);
      if (m) {
        const value = parseCapitalNumber(m[1], m[2]);
        if (value !== null) {
          whereClauses.push(`paid_up_capital_inr ${rule.op} ?`);
          params.push(value);
          explanation.push(
            `Filtered paid_up_capital_inr ${rule.op} ${value.toLocaleString('en-IN')} (${formatINRCompact(value)}).`,
          );
          matchedSomething = true;
          remaining = remaining.replace(m[0], ' ');
        }
      }
    }

    // Also catch currency-unit shorthand without repeating "capital", e.g. "above 2 crore", "under 50 lakhs"
    if (!whereClauses.some((c) => c.includes('paid_up_capital_inr'))) {
      const shortCapRules = [
        { op: '>=', regex: /(?:>=|at\s+least|minimum)\s*(?:₹\s*|rs\.?\s*|inr\s*)?(\d[\d,]*(?:\.\d+)?)\s*(crores?|crs?|cr|lakhs?|lacs?|l|thousands?|k|millions?|mn)\b/i },
        { op: '<=', regex: /(?:<=|at\s+most|up\s*to|maximum)\s*(?:₹\s*|rs\.?\s*|inr\s*)?(\d[\d,]*(?:\.\d+)?)\s*(crores?|crs?|cr|lakhs?|lacs?|l|thousands?|k|millions?|mn)\b/i },
        { op: '>', regex: /(?:>|greater\s+than|more\s+than|above|over|exceeds?)\s*(?:₹\s*|rs\.?\s*|inr\s*)?(\d[\d,]*(?:\.\d+)?)\s*(crores?|crs?|cr|lakhs?|lacs?|l|thousands?|k|millions?|mn)\b/i },
        { op: '<', regex: /(?:<|less\s+than|below|under)\s*(?:₹\s*|rs\.?\s*|inr\s*)?(\d[\d,]*(?:\.\d+)?)\s*(crores?|crs?|cr|lakhs?|lacs?|l|thousands?|k|millions?|mn)\b/i },
      ];
      for (const rule of shortCapRules) {
        const m = remaining.match(rule.regex);
        if (m) {
          const value = parseCapitalNumber(m[1], m[2]);
          if (value !== null) {
            whereClauses.push(`paid_up_capital_inr ${rule.op} ?`);
            params.push(value);
            explanation.push(
              `Filtered paid_up_capital_inr ${rule.op} ${value.toLocaleString('en-IN')} (${formatINRCompact(value)}).`,
            );
            matchedSomething = true;
            remaining = remaining.replace(m[0], ' ');
            break;
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 4. INCORPORATION DATE / YEAR FILTERS
  // ---------------------------------------------------------------------------
  const currentYear = new Date().getFullYear();

  const betweenYears = normalized.match(/\b(?:between|from)\s+(19\d{2}|20\d{2})\s+(?:and|to)\s+(19\d{2}|20\d{2})\b/);
  if (betweenYears) {
    const y1 = Number(betweenYears[1]);
    const y2 = Number(betweenYears[2]);
    const [lo, hi] = y1 <= y2 ? [y1, y2] : [y2, y1];
    whereClauses.push('incorporated BETWEEN ? AND ?');
    params.push(`${lo}-01-01`, `${hi}-12-31`);
    explanation.push(`Filtered incorporation dates between ${lo} and ${hi}.`);
    matchedSomething = true;
  } else {
    const afterDate = normalized.match(/\b(?:incorporated|registered|founded|started|formed|created)?\s*(?:after|since|from)\s+(\d{4}-\d{2}-\d{2}|19\d{2}|20\d{2})\b/);
    if (afterDate) {
      const val = afterDate[1];
      if (/^\d{4}$/.test(val)) {
        whereClauses.push('incorporated > ?');
        params.push(`${val}-12-31`);
        explanation.push(`Filtered companies incorporated after ${val}.`);
      } else {
        whereClauses.push('incorporated > ?');
        params.push(val);
        explanation.push(`Filtered companies incorporated after ${val}.`);
      }
      matchedSomething = true;
    }

    const beforeDate = normalized.match(/\b(?:incorporated|registered|founded|started|formed|created)?\s*(?:before|prior\s+to|earlier\s+than)\s+(\d{4}-\d{2}-\d{2}|19\d{2}|20\d{2})\b/);
    if (beforeDate) {
      const val = beforeDate[1];
      if (/^\d{4}$/.test(val)) {
        whereClauses.push('incorporated < ?');
        params.push(`${val}-01-01`);
        explanation.push(`Filtered companies incorporated before ${val}.`);
      } else {
        whereClauses.push('incorporated < ?');
        params.push(val);
        explanation.push(`Filtered companies incorporated before ${val}.`);
      }
      matchedSomething = true;
    }

    if (!afterDate && !beforeDate) {
      const exactYear = normalized.match(/\b(?:in|year|incorporated\s+in|founded\s+in|registered\s+in)\s+(19\d{2}|20\d{2})\b/);
      if (exactYear) {
        const yr = exactYear[1];
        whereClauses.push('incorporated LIKE ?');
        params.push(`${yr}-%`);
        explanation.push(`Filtered companies incorporated in ${yr}.`);
        matchedSomething = true;
      }
    }

    const lastYears = normalized.match(/\b(?:last|past)\s+(\d{1,2})\s+years?\b/);
    if (lastYears) {
      const n = Number(lastYears[1]);
      const cutoffYear = currentYear - n;
      whereClauses.push('incorporated >= ?');
      params.push(`${cutoffYear}-01-01`);
      explanation.push(`Filtered companies incorporated in the last ${n} years (since ${cutoffYear}).`);
      matchedSomething = true;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. FORMER / OLD NAME FILTERS
  // ---------------------------------------------------------------------------
  const oldNameStartsVal = matchClauseValue(
    normalized,
    '\\b(?:old\\s+name|former\\s+name|previous\\s+name|formerly)\\s+starts?\\s+with',
  );
  const oldNameVal = matchClauseValue(
    normalized,
    '\\b(?:old\\s+name|former\\s+name|previous\\s+name|formerly)\\s+(?:containing|contains?|including|includes?|like|has|with|=|is|named)?',
  );
  if (oldNameStartsVal) {
    whereClauses.push('LOWER(old_name) LIKE ?');
    params.push(`${oldNameStartsVal}%`);
    explanation.push(`Filtered former name (old_name) starting with "${oldNameStartsVal}".`);
    matchedSomething = true;
  } else if (
    oldNameVal &&
    !/^(not\s+null|is\s+not\s+null|null|empty|none|exists?|present|known)$/i.test(oldNameVal)
  ) {
    whereClauses.push('LOWER(old_name) LIKE ?');
    params.push(`%${oldNameVal}%`);
    explanation.push(`Filtered former name (old_name) containing "${oldNameVal}".`);
    matchedSomething = true;
  } else if (/\b(no\s+old\s+name|not\s+renamed|never\s+renamed|without\s+(?:a\s+)?(?:old|former|previous)\s+name|old\s+name\s+is\s+null)\b/.test(normalized)) {
    whereClauses.push("(old_name IS NULL OR old_name = '')");
    explanation.push('Filtered companies with no former name on record.');
    matchedSomething = true;
  } else if (/\b(renamed|changed\s+name|has\s+(?:an?\s+)?(?:old|former|previous)\s+name|with\s+(?:an?\s+)?(?:old|former|previous)\s+name|old\s+name\s+(?:is\s+)?not\s+null|formerly\s+known)\b/.test(normalized)) {
    whereClauses.push("old_name IS NOT NULL AND old_name != ''");
    explanation.push('Filtered companies that have been renamed (old_name present).');
    matchedSomething = true;
  }

  // ---------------------------------------------------------------------------
  // 6. ENTITY CLASS & CIN FILTERS
  // ---------------------------------------------------------------------------
  if (/\b(private\s+limited|private\s+ltd|pvt\.?\s*ltd\.?|ptc)\b/.test(normalized)) {
    whereClauses.push("company_number LIKE '%PTC%'");
    explanation.push('Filtered Private Limited companies (CIN class code PTC).');
    matchedSomething = true;
  } else if (/\b(public\s+limited|public\s+ltd|plc)\b/.test(normalized)) {
    whereClauses.push("company_number LIKE '%PLC%'");
    explanation.push('Filtered Public Limited companies (CIN class code PLC).');
    matchedSomething = true;
  }

  const cinMatch = prompt.match(/\b(?:cin|company\s+number|company_number)\s*(?:=|is|equals?|starts?\s+with|contains?|like)?\s*['"]?([ULul]?\d{2,}[A-Za-z0-9]*)['"]?/i);
  if (cinMatch) {
    const val = cinMatch[1].toUpperCase();
    if (val.length === 21) {
      whereClauses.push('company_number = ?');
      params.push(val);
      explanation.push(`Filtered exact CIN = "${val}".`);
    } else if (/starts?\s+with/i.test(cinMatch[0])) {
      whereClauses.push('company_number LIKE ?');
      params.push(`${val}%`);
      explanation.push(`Filtered CIN starting with "${val}".`);
    } else {
      whereClauses.push('company_number LIKE ?');
      params.push(`%${val}%`);
      explanation.push(`Filtered CIN containing "${val}".`);
    }
    matchedSomething = true;
  }

  // ---------------------------------------------------------------------------
  // 7. EXPLICIT COMPANY NAME FILTER
  // ---------------------------------------------------------------------------
  const nameStartsVal = matchClauseValue(
    normalized,
    '\\b(?<!old\\s)(?<!former\\s)(?<!previous\\s)(?:name|company\\s+name)\\s+starts?\\s+with',
  );
  if (nameStartsVal) {
    whereClauses.push('LOWER(name) LIKE ?');
    params.push(`${nameStartsVal}%`);
    explanation.push(`Filtered name starting with "${nameStartsVal}".`);
    matchedSomething = true;
  } else {
    const nameContainsVal = matchClauseValue(
      normalized,
      '\\b(?<!old\\s)(?<!former\\s)(?<!previous\\s)(?:named|name\\s+(?:containing|contains?|including|includes?|like|has)|companies?\\s+with\\s+name\\s+(?:containing|like))',
    );
    if (nameContainsVal) {
      whereClauses.push('LOWER(name) LIKE ?');
      params.push(`%${nameContainsVal}%`);
      explanation.push(`Filtered name containing "${nameContainsVal}".`);
      matchedSomething = true;
    }
  }

  // ---------------------------------------------------------------------------
  // 8. AGGREGATIONS & GROUP BY
  // ---------------------------------------------------------------------------
  const isCount = /\b(how\s+many|count|number\s+of|total\s+number|total\s+companies)\b/.test(normalized);
  const isAvgCapital = /\b(average|avg|mean)\s+(?:paid\s+up\s+)?capital\b/.test(normalized);
  const isSumCapital = /\b(total|sum)\s+(?:paid\s+up\s+)?capital\b/.test(normalized);
  const isMaxCapital = /\b(max|maximum)\s+(?:paid\s+up\s+)?capital\b/.test(normalized);
  const isMinCapital = /\b(min|minimum)\s+(?:paid\s+up\s+)?capital\b/.test(normalized);

  let groupByCol = null;
  if (/\b(?:by|per|group\s+by|each|across)\s+(?:the\s+)?states?\b/.test(normalized)) {
    groupByCol = 'state';
  } else if (/\b(?:by|per|group\s+by|each|across)\s+(?:the\s+)?status(?:es)?\b/.test(normalized)) {
    groupByCol = 'status';
  } else if (/\b(?:by|per|group\s+by|each|across)\s+(?:incorporation\s+)?years?\b/.test(normalized)) {
    groupByCol = 'SUBSTR(incorporated, 1, 4)';
  }

  // ---------------------------------------------------------------------------
  // 9. SORTING (ORDER BY) & LIMIT
  // ---------------------------------------------------------------------------
  let orderBySql = '';
  const limitMatch =
    normalized.match(/\b(?:top|first|limit|show\s+only|only|bottom|last)\s+(\d{1,3})(?!\s+years?\b)\b/) ||
    normalized.match(/(?:^|\b(?:show|give|get|list|find)\s+(?:me\s+)?(?:the\s+)?)(\d{1,3})\s+(?:oldest|newest|latest|highest|lowest|largest|biggest|smallest|top|recent|renamed|active|private|public|companies?)\b/);
  let limitVal = limitMatch ? Number(limitMatch[1]) : null;

  if (/\b(highest|largest|biggest|most|descending|desc|richest)\b/.test(normalized) && /\b(capital|paid\s+up|inr|funding)\b/.test(normalized)) {
    orderBySql = 'ORDER BY paid_up_capital_inr DESC';
    explanation.push('Sorted by paid_up_capital_inr descending (highest first).');
    matchedSomething = true;
  } else if (/\b(lowest|smallest|least|ascending|asc|cheapest)\b/.test(normalized) && /\b(capital|paid\s+up|inr)\b/.test(normalized)) {
    orderBySql = 'ORDER BY paid_up_capital_inr ASC';
    explanation.push('Sorted by paid_up_capital_inr ascending (lowest first).');
    matchedSomething = true;
  } else if (/\b(newest|latest|most\s+recent|youngest)\b/.test(normalized)) {
    orderBySql = 'ORDER BY incorporated DESC';
    explanation.push('Sorted by incorporation date descending (newest first).');
    matchedSomething = true;
  } else if (/\b(oldest|earliest)\b/.test(normalized)) {
    orderBySql = 'ORDER BY incorporated ASC';
    explanation.push('Sorted by incorporation date ascending (oldest first).');
    matchedSomething = true;
  } else if (/\b(alphabetical\w*|a\s*to\s*z|by\s+name\s+asc)\b/.test(normalized)) {
    orderBySql = 'ORDER BY name ASC';
    explanation.push('Sorted alphabetically by company name (A–Z).');
    matchedSomething = true;
  } else if (/\b(z\s*to\s*a|by\s+name\s+desc)\b/.test(normalized)) {
    orderBySql = 'ORDER BY name DESC';
    explanation.push('Sorted alphabetically by company name (Z–A).');
    matchedSomething = true;
  }

  // Fallback for "top N" without explicit sort column -> sort by capital desc
  if (limitVal && !orderBySql && !groupByCol && !isCount && !isAvgCapital && !isSumCapital) {
    orderBySql = 'ORDER BY paid_up_capital_inr DESC';
    explanation.push('Applied default ranking by paid_up_capital_inr DESC for "top/first" query.');
    matchedSomething = true;
  }

  // ---------------------------------------------------------------------------
  // 10. SELECT CLAUSE & QUERY KIND
  // ---------------------------------------------------------------------------
  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  let selectSql = '';
  let queryKind = 'rows'; // 'rows' | 'projection' | 'aggregate'

  if (groupByCol) {
    matchedSomething = true;
    const alias = groupByCol.startsWith('SUBSTR') ? 'incorporation_year' : groupByCol;
    const metrics = [];
    if (isAvgCapital) metrics.push('ROUND(AVG(paid_up_capital_inr)) AS avg_paid_up_capital_inr');
    if (isSumCapital) metrics.push('SUM(paid_up_capital_inr) AS total_paid_up_capital_inr');
    if (isMaxCapital) metrics.push('MAX(paid_up_capital_inr) AS max_paid_up_capital_inr');
    if (isMinCapital) metrics.push('MIN(paid_up_capital_inr) AS min_paid_up_capital_inr');
    if (metrics.length === 0 || isCount) metrics.unshift('COUNT(*) AS company_count');

    const selectGroupExpr = groupByCol.startsWith('SUBSTR') ? `${groupByCol} AS ${alias}` : groupByCol;
    selectSql = `SELECT ${selectGroupExpr}, ${metrics.join(', ')}`;
    queryKind = 'aggregate';
    const orderAgg =
      groupByCol.startsWith('SUBSTR')
        ? `${alias} DESC`
        : isAvgCapital
          ? 'avg_paid_up_capital_inr DESC'
          : isSumCapital
            ? 'total_paid_up_capital_inr DESC'
            : 'company_count DESC';
    const limitSql = limitVal ? ` LIMIT ${limitVal}` : '';
    const rawSql = `${selectSql} FROM companies ${whereSql ? whereSql + ' ' : ''}GROUP BY ${groupByCol} ORDER BY ${orderAgg}${limitSql}`;
    explanation.push(`Grouped results by ${alias}.`);

    return {
      ok: true,
      sql: formatReadableSql(rawSql, params),
      parameterizedSql: rawSql,
      params,
      explanation,
      warnings,
      queryKind,
    };
  }

  if (isCount || isAvgCapital || isSumCapital || isMaxCapital || isMinCapital) {
    matchedSomething = true;
    const metrics = [];
    if (isCount) metrics.push('COUNT(*) AS company_count');
    if (isAvgCapital) metrics.push('ROUND(AVG(paid_up_capital_inr)) AS avg_paid_up_capital_inr');
    if (isSumCapital) metrics.push('SUM(paid_up_capital_inr) AS total_paid_up_capital_inr');
    if (isMaxCapital) metrics.push('MAX(paid_up_capital_inr) AS max_paid_up_capital_inr');
    if (isMinCapital) metrics.push('MIN(paid_up_capital_inr) AS min_paid_up_capital_inr');
    selectSql = `SELECT ${metrics.join(', ')}`;
    queryKind = 'aggregate';

    const rawSql = `${selectSql} FROM companies${whereSql ? ' ' + whereSql : ''}`;
    return {
      ok: true,
      sql: formatReadableSql(rawSql, params),
      parameterizedSql: rawSql,
      params,
      explanation: explanation.length > 0 ? explanation : ['Computed aggregate over all 600 companies.'],
      warnings,
      queryKind,
    };
  }

  // Handle "show all companies" explicitly
  if (/\b(all\s+companies|show\s+all|list\s+all)\b/.test(normalized)) {
    matchedSomething = true;
  }

  // Reject totally unrecognized prompts (e.g., "what is the weather")
  if (!matchedSomething) {
    return {
      ok: false,
      error:
        'I could not map that prompt to a SQL query on the companies table. Try referencing status, state, paid_up_capital_inr, incorporation year, old_name, or aggregations like count / average.',
    };
  }

  // Check if user requested only specific columns
  const wantsOnlyNames = /\b(only|just)\s+(?:the\s+)?(?:company\s+)?names?\b/.test(normalized);
  const wantsNames = /\b(?:company\s+names?|names?)\b/.test(normalized);

  if (wantsOnlyNames) {
    selectSql = 'SELECT DISTINCT name';
    queryKind = 'projection';
    explanation.push('Selected distinct company names only.');
  } else if (wantsNames && !/\b(all\s+details|full|everything)\b/.test(normalized)) {
    const cols = ['name', 'company_number', 'state', 'status', 'paid_up_capital_inr'];
    if (/\b(incorporated|date|year|oldest|newest)\b/.test(normalized)) cols.push('incorporated');
    if (/\b(old\s+name|former|renamed)\b/.test(normalized)) cols.push('old_name');
    selectSql = `SELECT ${cols.join(', ')}`;
    queryKind = 'rows';
  } else {
    selectSql = 'SELECT company_number, name, old_name, state, incorporated, status, paid_up_capital_inr';
    queryKind = 'rows';
  }

  if (!orderBySql) {
    orderBySql = wantsOnlyNames ? 'ORDER BY name ASC' : 'ORDER BY paid_up_capital_inr DESC';
  }

  const limitSql = limitVal ? ` LIMIT ${limitVal}` : '';
  const rawSql = `${selectSql} FROM companies${whereSql ? ' ' + whereSql : ''} ${orderBySql}${limitSql}`;

  return {
    ok: true,
    sql: formatReadableSql(rawSql, params),
    parameterizedSql: rawSql,
    params,
    explanation,
    warnings,
    queryKind,
  };
}
