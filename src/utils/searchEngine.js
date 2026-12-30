/**
 * Client-side Indian company search engine.
 * Handles:
 *  - Exact & partial CIN / company_number matching (case/space/hyphen-insensitive + 1-2 char typos)
 *  - Legal abbreviation normalization ("pvt ltd" <-> "private limited", "(India)" <-> "India")
 *  - Current name AND former/old name matching
 *  - Out-of-order multi-word queries ("chemicals devgiri")
 *  - Spelling mistakes via Damerau-Levenshtein distance (including transpositions) + phonetic skeleton
 *  - Transparent match reasons + typo correction pairs for UI clarity
 *  - Filter relaxation diagnostics & "Did you mean?" suggestions for 0-match queries
 */

const ABBREVIATION_MAP = {
  pvt: 'private',
  pvte: 'private',
  p: 'private',
  ltd: 'limited',
  lmtd: 'limited',
  ind: 'india',
  co: 'company',
  corp: 'corporation',
  intl: 'international',
  tech: 'technologies',
  info: 'infotech',
  elec: 'electricals',
  chem: 'chemicals',
  log: 'logistics',
  hlth: 'healthcare',
  pkg: 'packaging',
  pack: 'packaging',
  text: 'textiles',
  tex: 'textiles',
  soft: 'software',
  sw: 'software',
};

const STOP_LEGAL_TOKENS = new Set(['private', 'limited', 'india', 'company', 'llp', 'opc']);

/**
 * Normalizes text for search comparisons: lowercases, removes punctuation/brackets,
 * normalizes whitespace, and expands common Indian corporate abbreviations.
 */
export function normalizeText(str = '', { expandAbbr = true } = {}) {
  const cleaned = String(str)
    .toLowerCase()
    .replace(/p\s*\.\s*ltd\.?/g, 'private limited')
    .replace(/pvt\s*\.\s*ltd\.?/g, 'private limited')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';
  if (!expandAbbr) return cleaned;

  return cleaned
    .split(' ')
    .map((tok) => ABBREVIATION_MAP[tok] || tok)
    .join(' ');
}

export function normalizeCIN(str = '') {
  return String(str).toUpperCase().replace(/[\s\-_/]/g, '');
}

/**
 * Builds a phonetic skeleton tuned for Indian English & common vowel/consonant swaps.
 * Handles pairs like:
 *   "bluepeak" <-> "blupik" / "blupeek"
 *   "westbrooke" <-> "westbruk"
 *   "vasundhra" <-> "vasundara" / "wasundra"
 *   "healthcare" <-> "helthkre"
 *   "kaveriya" <-> "caveriya" / "kaveria"
 */
export function phoneticKey(token = '') {
  let s = token
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  // Strip silent trailing 'e' on longer words BEFORE vowel folding ("westbrooke"->"westbrook", "blue"->"blu")
  if (s.length > 3 && s.endsWith('e')) {
    s = s.slice(0, -1);
  }

  s = s
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'k')
    .replace(/w/g, 'v')
    .replace(/z/g, 's')
    .replace(/c([eiy])/g, 's$1')
    .replace(/c/g, 'k')
    .replace(/ea|ee|ei|ie|ey|e/g, 'i')
    .replace(/oo|ou|ue|oe/g, 'u')
    .replace(/y/g, 'i')
    .replace(/([a-z])h/g, '$1') // drop aspirated/silent h (dh->d, th->t, kh->k, bh->b)
    .replace(/^h/, '') // drop leading silent h (harbour/arbour)
    .replace(/(.)\1+/g, '$1');

  return s;
}

/**
 * Optimal String Alignment / Damerau-Levenshtein distance with early exit threshold.
 * Counts insertion, deletion, substitution, and adjacent transposition as cost 1.
 */
export function damerauLevenshtein(a, b, maxDist = Infinity) {
  const lenA = a.length;
  const lenB = b.length;
  if (a === b) return 0;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  // Use 3 rolling rows for speed & minimal memory
  let prevPrev = new Array(lenB + 1).fill(0);
  let prev = new Array(lenB + 1);
  let curr = new Array(lenB + 1);

  for (let j = 0; j <= lenB; j += 1) prev[j] = j;

  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);

    for (let j = 1; j <= lenB; j += 1) {
      const cb = b.charCodeAt(j - 1);
      const cost = ca === cb ? 0 : 1;

      let best = Math.min(
        prev[j] + 1, // deletion
        curr[j - 1] + 1, // insertion
        prev[j - 1] + cost, // substitution
      );

      // Adjacent transposition
      if (
        i > 1 &&
        j > 1 &&
        ca === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === cb
      ) {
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

  return prev[lenB];
}

function maxAllowedDistance(tokenLength) {
  if (tokenLength <= 2) return 0;
  if (tokenLength <= 4) return 1;
  if (tokenLength <= 8) return 2;
  return 3;
}

/**
 * Checks whether a query looks like a CIN or partial company number.
 */
export function looksLikeCIN(rawQuery = '') {
  const cleaned = normalizeCIN(rawQuery);
  if (cleaned.length < 4) return false;
  const hasDigit = /\d/.test(cleaned);
  if (!hasDigit) return false;
  // Pure digits (like sequential suffix "100685" or year "1997")
  if (/^\d{4,}$/.test(cleaned)) return true;
  // Standard CIN prefix or alphanumeric mix like "U16488", "TG1997", "PTC100"
  if (/^[UL]\d{1,5}/.test(cleaned)) return true;
  if (/^[A-Z0-9]+$/.test(cleaned) && (cleaned.match(/\d/g) || []).length >= 3) return true;
  return false;
}

/**
 * Pre-computes normalized search fields on every company record for instant querying.
 */
export function buildSearchIndex(companies) {
  const vocabMap = new Map(); // normalized token -> frequency

  const addVocab = (tokens) => {
    for (const tok of tokens) {
      if (tok.length < 3 || STOP_LEGAL_TOKENS.has(tok)) continue;
      vocabMap.set(tok, (vocabMap.get(tok) || 0) + 1);
    }
  };

  const indexed = companies.map((company) => {
    const cinNorm = normalizeCIN(company.company_number);
    const nameNorm = normalizeText(company.name);
    const nameTokens = nameNorm ? nameNorm.split(' ') : [];
    const nameCoreTokens = nameTokens.filter((t) => !STOP_LEGAL_TOKENS.has(t));
    const nameCore = nameCoreTokens.join(' ');
    const namePhonetics = nameTokens.map(phoneticKey);

    const oldNameNorm = normalizeText(company.old_name);
    const oldTokens = oldNameNorm ? oldNameNorm.split(' ') : [];
    const oldCoreTokens = oldTokens.filter((t) => !STOP_LEGAL_TOKENS.has(t));
    const oldCore = oldCoreTokens.join(' ');
    const oldPhonetics = oldTokens.map(phoneticKey);

    addVocab(nameCoreTokens);
    addVocab(oldCoreTokens);

    return {
      company,
      cinNorm,
      nameNorm,
      nameTokens,
      nameCoreTokens,
      nameCore,
      namePhonetics,
      oldNameNorm,
      oldTokens,
      oldCoreTokens,
      oldCore,
      oldPhonetics,
    };
  });

  const vocab = [...vocabMap.entries()]
    .map(([token, count]) => ({ token, count, phonetic: phoneticKey(token) }))
    .sort((a, b) => b.count - a.count);

  const vocabSet = new Set(vocabMap.keys());

  // Build state & status lookup tables strictly from the dataset for multi-field queries
  const stateMap = new Map();
  const stateCodeMap = new Map();
  const statusMap = new Map();

  for (const company of companies) {
    if (company.state) {
      stateMap.set(company.state.toLowerCase().replace(/\s+/g, ' ').trim(), company.state);
    }
    if (company.cin?.stateCode && company.state) {
      stateCodeMap.set(company.cin.stateCode.toLowerCase(), company.state);
    }
    if (company.status) {
      statusMap.set(company.status.toLowerCase().replace(/\s+/g, ' ').trim(), company.status);
    }
  }

  return { indexed, vocab, vocabSet, stateMap, stateCodeMap, statusMap };
}

/**
 * Merges adjacent query tokens when their joined form matches a known compound word in the dataset
 * (e.g. ["bluepeak", "health", "care"] -> ["bluepeak", "healthcare"],
 *       ["blue", "peak", "chemicals"] -> ["bluepeak", "chemicals"]).
 */
function mergeSplitCompoundTokens(tokens, vocabSet) {
  if (!vocabSet || tokens.length < 2) return tokens;

  const merged = [];
  let i = 0;
  while (i < tokens.length) {
    if (i < tokens.length - 1) {
      const pair = tokens[i] + tokens[i + 1];
      if (pair.length >= 5 && vocabSet.has(pair)) {
        merged.push(pair);
        i += 2;
        continue;
      }
    }
    merged.push(tokens[i]);
    i += 1;
  }
  return merged;
}

/**
 * Extracts inline State and Status terms from a Company Search query so multi-field queries
 * like "Manthan Logistics Telangana" or "Kaveriya Active" or "Devgiri MH Strike Off" work directly.
 */
function extractInlineFacets(rawQuery, index) {
  const { stateMap, stateCodeMap, statusMap } = index;
  if (!stateMap || !statusMap) {
    return { states: [], statuses: [], remainingQuery: rawQuery };
  }

  // Keep raw words lowercased without expanding abbreviations (so "MH" stays "mh", not expanded)
  let work = String(rawQuery || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!work) return { states: [], statuses: [], remainingQuery: '' };

  const states = [];
  const statuses = [];

  // Match longer phrases first (e.g. "under liquidation", "strike off", "uttar pradesh", "tamil nadu")
  const statusEntries = [...statusMap.entries()].sort((a, b) => b[0].length - a[0].length);
  for (const [normStatus, canonical] of statusEntries) {
    const pattern = new RegExp(`(?:^|\\s)${normStatus.replace(/\s+/g, '\\s+')}(?=\\s|$)`, 'i');
    if (pattern.test(work)) {
      statuses.push(canonical);
      work = work.replace(pattern, ' ').replace(/\s+/g, ' ').trim();
    }
  }

  const stateEntries = [...stateMap.entries()].sort((a, b) => b[0].length - a[0].length);
  for (const [normState, canonical] of stateEntries) {
    const pattern = new RegExp(`(?:^|\\s)${normState.replace(/\s+/g, '\\s+')}(?=\\s|$)`, 'i');
    if (pattern.test(work)) {
      states.push(canonical);
      work = work.replace(pattern, ' ').replace(/\s+/g, ' ').trim();
    }
  }

  // Match 2-letter CIN state codes (e.g. "tg", "mh", "ka") ONLY when at least one other token remains
  const remainingWords = work ? work.split(' ') : [];
  if (remainingWords.length >= 2) {
    const kept = [];
    for (const w of remainingWords) {
      if (w.length === 2 && stateCodeMap.has(w) && kept.length + (remainingWords.length - 1) >= 1) {
        const canonical = stateCodeMap.get(w);
        if (!states.includes(canonical)) states.push(canonical);
      } else {
        kept.push(w);
      }
    }
    // Safety: never strip ALL words via 2-letter code heuristic alone
    if (kept.length > 0) {
      work = kept.join(' ');
    }
  }

  // Don't extract if query contains only a common name prefix collision (none of our 25 brands are states/statuses)
  return {
    states: [...new Set(states)],
    statuses: [...new Set(statuses)],
    remainingQuery: work,
  };
}

/**
 * Evaluates a single normalized query token against a list of target tokens.
 * Returns best match descriptor or null.
 */
function scoreTokenAgainstTargets(qToken, qPhonetic, targetTokens, targetPhonetics, relaxed = false) {
  let best = null;
  const maxDist = relaxed ? Math.min(4, maxAllowedDistance(qToken.length) + 1) : maxAllowedDistance(qToken.length);

  for (let i = 0; i < targetTokens.length; i += 1) {
    const tToken = targetTokens[i];
    const tPhonetic = targetPhonetics[i];

    // 1. Exact token match
    if (qToken === tToken) {
      return { kind: 'exact', score: 1, matchedToken: tToken, distance: 0, isTypo: false };
    }

    // 2. Prefix match (min 2 chars for non-noise)
    if (qToken.length >= 2 && tToken.startsWith(qToken)) {
      const ratio = qToken.length / tToken.length;
      const cand = {
        kind: 'prefix',
        score: 0.78 + 0.16 * ratio,
        matchedToken: tToken,
        distance: 0,
        isTypo: false,
      };
      if (!best || cand.score > best.score) best = cand;
      continue;
    }

    // 3. Substring match for partial/middle-of-word queries (min 3 chars; skip stop words for 3-char queries to avoid noise like "iva" -> "Private")
    if (
      qToken.length >= 3 &&
      (qToken.length >= 4 || !STOP_LEGAL_TOKENS.has(tToken)) &&
      tToken.includes(qToken)
    ) {
      const ratio = qToken.length / tToken.length;
      const cand = {
        kind: 'substring',
        score: 0.62 + 0.14 * ratio,
        matchedToken: qToken,
        distance: 0,
        isTypo: false,
      };
      if (!best || cand.score > best.score) best = cand;
      continue;
    }

    // 4. Damerau-Levenshtein fuzzy match (typos & transpositions)
    if (qToken.length >= 3 && tToken.length >= 3) {
      const dist = damerauLevenshtein(qToken, tToken, maxDist);
      if (dist <= maxDist) {
        const longest = Math.max(qToken.length, tToken.length);
        const similarity = 1 - dist / longest;
        const minSim = relaxed ? 0.42 : 0.56;
        if (similarity >= minSim) {
          const cand = {
            kind: 'fuzzy',
            score: 0.52 + similarity * 0.34,
            matchedToken: tToken,
            distance: dist,
            isTypo: true,
          };
          if (!best || cand.score > best.score) best = cand;
          continue;
        }
      }
    }

    // 5. Phonetic skeleton match (exact & 1-edit phonetic match for sound-alike Indian spelling variants)
    if (qToken.length >= 4 && qPhonetic && tPhonetic && !STOP_LEGAL_TOKENS.has(tToken)) {
      if (qPhonetic === tPhonetic) {
        const cand = {
          kind: 'phonetic',
          score: 0.76,
          matchedToken: tToken,
          distance: damerauLevenshtein(qToken, tToken),
          isTypo: true,
        };
        if (!best || cand.score > best.score) best = cand;
        continue;
      }

      if (qPhonetic.length >= 4 && tPhonetic.length >= 4) {
        const pDist = damerauLevenshtein(qPhonetic, tPhonetic, 1);
        const pLongest = Math.max(qPhonetic.length, tPhonetic.length);
        const pSim = 1 - pDist / pLongest;
        const minPhonSim = relaxed ? 0.65 : 0.75;
        if (pDist <= 1 && pSim >= minPhonSim) {
          const cand = {
            kind: 'phonetic',
            score: 0.60 + pSim * 0.14,
            matchedToken: tToken,
            distance: damerauLevenshtein(qToken, tToken),
            isTypo: true,
          };
          if (!best || cand.score > best.score) best = cand;
          continue;
        }
      }
    }

    // 6. Fuzzy prefix match (partial name that also contains a typo, e.g. "bulep" -> "bluepeak", "vasnd" -> "vasundhra")
    if (
      qToken.length >= 5 &&
      tToken.length > qToken.length &&
      !STOP_LEGAL_TOKENS.has(tToken)
    ) {
      const startsAlike =
        qToken[0] === tToken[0] ||
        (qToken[0] === tToken[1] && qToken[1] === tToken[0]);

      if (startsAlike) {
        const maxPrefDist = qToken.length >= 7 ? 2 : 1;
        const prefSame = tToken.slice(0, qToken.length);
        const prefLong = tToken.slice(0, qToken.length + 1);
        const dSame = damerauLevenshtein(qToken, prefSame, maxPrefDist);
        const dLong = damerauLevenshtein(qToken, prefLong, maxPrefDist);
        const bestPrefDist = Math.min(dSame, dLong);

        if (bestPrefDist <= maxPrefDist) {
          const ratio = qToken.length / tToken.length;
          const cand = {
            kind: 'fuzzy_prefix',
            score: 0.56 + 0.14 * ratio - bestPrefDist * 0.06,
            matchedToken: tToken,
            distance: bestPrefDist,
            isTypo: true,
          };
          if (!best || cand.score > best.score) best = cand;
        }
      }
    }
  }

  return best;
}

/**
 * Scores a query against a single field (either current name or old name).
 */
function scoreNameField(
  qNorm,
  qCore,
  qCoreTokens,
  qCorePhonetics,
  qAllTokens,
  qAllPhonetics,
  fieldNorm,
  fieldCore,
  fieldTokens,
  fieldPhonetics,
  isOldName,
  relaxed = false,
) {
  if (!fieldNorm) return null;

  const basePenalty = isOldName ? 0.91 : 1.0;

  // Exact full normalized match
  if (qNorm === fieldNorm) {
    return {
      score: 920 * basePenalty,
      matchType: isOldName ? 'old_name_exact' : 'name_exact',
      matchedField: isOldName ? 'old_name' : 'name',
      matchedTokens: fieldTokens.filter((t) => !STOP_LEGAL_TOKENS.has(t)),
      typoCorrections: [],
      isTypo: false,
      label: isOldName ? 'Former name match' : 'Exact name match',
    };
  }

  // Exact core name match (ignores "Private Limited" / "Pvt Ltd" / "(India)")
  if (qCore && qCore === fieldCore) {
    return {
      score: 880 * basePenalty,
      matchType: isOldName ? 'old_name_exact' : 'name_exact',
      matchedField: isOldName ? 'old_name' : 'name',
      matchedTokens: fieldTokens.filter((t) => !STOP_LEGAL_TOKENS.has(t)),
      typoCorrections: [],
      isTypo: false,
      label: isOldName ? 'Former name match' : 'Exact name match',
    };
  }

  // Token-by-token evaluation: prefer core tokens so "manthan pvt ltd" doesn't match every "Private Limited" company!
  const activeQueryTokens = qCoreTokens.length > 0 ? qCoreTokens : qAllTokens;
  const activeQueryPhonetics = qCoreTokens.length > 0 ? qCorePhonetics : qAllPhonetics;

  let totalScore = 0;
  let matchedCount = 0;
  let hasTypo = false;
  let exactCount = 0;
  const matchedTokens = [];
  const typoCorrections = [];

  for (let i = 0; i < activeQueryTokens.length; i += 1) {
    const qTok = activeQueryTokens[i];
    const qPhon = activeQueryPhonetics[i];
    const res = scoreTokenAgainstTargets(qTok, qPhon, fieldTokens, fieldPhonetics, relaxed);

    if (res) {
      matchedCount += 1;
      totalScore += res.score;
      matchedTokens.push(res.matchedToken);
      if (res.kind === 'exact') exactCount += 1;
      if (res.isTypo) {
        hasTypo = true;
        typoCorrections.push({ from: qTok, to: res.matchedToken });
      }
    }
  }

  // Strict mode requires ALL meaningful query tokens to match so noise words aren't silently ignored.
  // Relaxed mode (used only for "Did you mean?" suggestions) allows partial token overlap.
  const requiredMatches = relaxed
    ? Math.max(1, Math.ceil(activeQueryTokens.length * 0.5))
    : activeQueryTokens.length;

  if (matchedCount < requiredMatches) {
    // Also check compact phrase match without spaces (e.g. "blue peak" <-> "bluepeak", "lotus field" <-> "lotusfield")
    const qCompact = qCore.replace(/\s+/g, '');
    const fCompact = fieldCore.replace(/\s+/g, '');
    if (qCompact.length >= 4 && fCompact.includes(qCompact)) {
      const compactMatched = fieldTokens.filter(
        (t) =>
          !STOP_LEGAL_TOKENS.has(t) &&
          (qCompact.includes(t) || t.includes(qCompact) || qCoreTokens.some((qt) => t.includes(qt))),
      );
      return {
        score: (730 - (fCompact.length - qCompact.length) * 2) * basePenalty,
        matchType: isOldName ? 'old_name_partial' : 'name_partial',
        matchedField: isOldName ? 'old_name' : 'name',
        matchedTokens: compactMatched.length > 0 ? compactMatched : fieldTokens,
        typoCorrections: [],
        isTypo: false,
        label: isOldName ? 'Former name match' : 'Name match',
      };
    }
    if (qCompact.length >= 5) {
      const targetNoSpace = fieldCore.replace(/\s+/g, '');
      const dist = damerauLevenshtein(qCompact, targetNoSpace, 2);
      if (dist <= 2 && 1 - dist / Math.max(qCompact.length, targetNoSpace.length) >= 0.65) {
        return {
          score: (640 - dist * 40) * basePenalty,
          matchType: isOldName ? 'old_name_fuzzy' : 'name_fuzzy',
          matchedField: isOldName ? 'old_name' : 'name',
          matchedTokens: fieldTokens.filter((t) => !STOP_LEGAL_TOKENS.has(t)),
          typoCorrections: [{ from: qCore, to: fieldCore }],
          isTypo: true,
          label: isOldName ? 'Former name (spelling match)' : 'Spelling match',
        };
      }
    }
    return null;
  }

  const coverage = matchedCount / activeQueryTokens.length;
  const avgTokenScore = totalScore / activeQueryTokens.length;

  // Phrase order bonus
  const startsWithCore = fieldCore.startsWith(qCore) && qCore.length >= 3;
  const containsCore = qCore.length >= 3 && fieldCore.includes(qCore);
  const phraseBonus = startsWithCore ? 70 : containsCore ? 40 : 0;

  // Bonus if legal class token ("private" vs "limited") also matches when the user specified one
  let legalBonus = 0;
  if (qAllTokens.length > qCoreTokens.length) {
    const wantsPrivate = qAllTokens.includes('private');
    const wantsPublicOnly = !wantsPrivate && qAllTokens.includes('limited');
    const isPrivate = fieldTokens.includes('private');
    if (wantsPrivate && isPrivate) legalBonus += 18;
    if (wantsPublicOnly && !isPrivate && fieldTokens.includes('limited')) legalBonus += 18;
  }

  // Slight preference for shorter names when scores tie (so "Kaveriya Trading" ranks above "Kaveriya Trading India" if exact)
  const brevityBonus = Math.max(0, 14 - fieldTokens.length * 1.8);

  const rawScore =
    avgTokenScore * 640 * coverage +
    phraseBonus +
    legalBonus +
    brevityBonus -
    (hasTypo ? 35 : 0);

  let matchType = isOldName ? 'old_name_partial' : 'name_partial';
  let label = isOldName ? 'Former name match' : 'Name match';

  if (hasTypo) {
    matchType = isOldName ? 'old_name_fuzzy' : 'name_fuzzy';
    label = isOldName ? 'Former name (spelling match)' : 'Spelling match';
  } else if (exactCount === activeQueryTokens.length && startsWithCore) {
    matchType = isOldName ? 'old_name_exact' : 'name_exact';
    label = isOldName ? 'Former name match' : 'Name match';
  }

  return {
    score: rawScore * basePenalty,
    matchType,
    matchedField: isOldName ? 'old_name' : 'name',
    matchedTokens: [...new Set(matchedTokens)],
    typoCorrections,
    isTypo: hasTypo,
    label,
  };
}

/**
 * Scores a query against the company's CIN.
 */
function scoreCINField(qCin, entry) {
  if (qCin.length < 3) return null;
  const { cinNorm } = entry;

  if (qCin === cinNorm) {
    return {
      score: 1000,
      matchType: 'cin_exact',
      matchedField: 'company_number',
      matchedTokens: [cinNorm],
      typoCorrections: [],
      isTypo: false,
      label: 'Exact CIN match',
    };
  }

  // Prefix / suffix / substring CIN match (requires at least 1 digit or 5+ chars)
  const hasDigit = /\d/.test(qCin);
  if ((hasDigit && qCin.length >= 3) || qCin.length >= 5) {
    if (cinNorm.startsWith(qCin)) {
      return {
        score: 910 + Math.min(40, qCin.length * 2),
        matchType: 'cin_partial',
        matchedField: 'company_number',
        matchedTokens: [qCin],
        typoCorrections: [],
        isTypo: false,
        label: 'CIN prefix match',
      };
    }
    if (cinNorm.endsWith(qCin)) {
      return {
        score: 900 + Math.min(40, qCin.length * 2),
        matchType: 'cin_partial',
        matchedField: 'company_number',
        matchedTokens: [qCin],
        typoCorrections: [],
        isTypo: false,
        label: 'CIN suffix match',
      };
    }
    if (cinNorm.includes(qCin)) {
      return {
        score: 860 + Math.min(35, qCin.length * 2),
        matchType: 'cin_partial',
        matchedField: 'company_number',
        matchedTokens: [qCin],
        typoCorrections: [],
        isTypo: false,
        label: 'CIN match',
      };
    }
  }

  // Fuzzy CIN match when user enters near-full CIN with 1–2 char typo
  if (qCin.length >= 10 && Math.abs(qCin.length - cinNorm.length) <= 2) {
    const dist = damerauLevenshtein(qCin, cinNorm, 2);
    if (dist <= 2) {
      return {
        score: 790 - dist * 55,
        matchType: 'cin_fuzzy',
        matchedField: 'company_number',
        matchedTokens: [cinNorm],
        typoCorrections: [{ from: qCin, to: cinNorm }],
        isTypo: true,
        label: `CIN (${dist} char typo match)`,
      };
    }
  }

  return null;
}

/**
 * Runs the search across the entire indexed dataset (ignores filters so callers
 * can compute filter relaxation stats and per-facet counts accurately).
 */
export function searchCompanies(index, rawQuery, { relaxed = false } = {}) {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) {
    return index.indexed.map((entry) => ({
      company: entry.company,
      score: entry.company.status === 'Active' ? 10 : 0,
      matchType: 'all',
      matchedField: null,
      matchedTokens: [],
      typoCorrections: [],
      isTypo: false,
      label: null,
    }));
  }

  const isCinQuery = looksLikeCIN(trimmed);

  // Extract inline State/Status terms (e.g. "Manthan Logistics Telangana", "Kaveriya Active")
  const inlineFacets =
    !isCinQuery && !relaxed
      ? extractInlineFacets(trimmed, index)
      : { states: [], statuses: [], remainingQuery: trimmed };

  const hasInlineFacets = inlineFacets.states.length > 0 || inlineFacets.statuses.length > 0;
  const effectiveQuery = hasInlineFacets ? inlineFacets.remainingQuery : trimmed;

  const qCin = normalizeCIN(effectiveQuery || trimmed);
  const qNorm = normalizeText(effectiveQuery);
  const rawAllTokens = qNorm ? qNorm.split(' ') : [];
  const rawCoreTokens = rawAllTokens.filter((t) => !STOP_LEGAL_TOKENS.has(t));

  // Merge split compound words before scoring (e.g. "bluepeak health care" -> "bluepeak healthcare")
  const mergedCoreTokens = mergeSplitCompoundTokens(rawCoreTokens, index.vocabSet);
  const qAllTokens = mergeSplitCompoundTokens(rawAllTokens, index.vocabSet);
  const qAllPhonetics = qAllTokens.map(phoneticKey);
  const qCoreTokens = mergedCoreTokens;
  const qCorePhonetics = qCoreTokens.map(phoneticKey);
  const qCore = qCoreTokens.join(' ');
  const qNormEffective = qAllTokens.join(' ');

  const results = [];

  for (const entry of index.indexed) {
    // Apply inline State/Status filters if extracted from the search text
    if (
      inlineFacets.states.length > 0 &&
      !inlineFacets.states.includes(entry.company.state)
    ) {
      continue;
    }
    if (
      inlineFacets.statuses.length > 0 &&
      !inlineFacets.statuses.includes(entry.company.status)
    ) {
      continue;
    }

    // Pure State/Status query with no remaining name text (e.g. "Telangana Active")
    if (hasInlineFacets && !effectiveQuery) {
      const parts = [];
      if (inlineFacets.states.length) parts.push(inlineFacets.states.join('/'));
      if (inlineFacets.statuses.length) parts.push(inlineFacets.statuses.join('/'));
      results.push({
        company: entry.company,
        score: entry.company.status === 'Active' ? 510 : 500,
        matchType: 'inline_filter',
        matchedField: 'meta',
        matchedTokens: [],
        typoCorrections: [],
        isTypo: false,
        label: `Matched ${parts.join(' · ')}`,
        inlineFacets,
      });
      continue;
    }

    const candidates = [];

    const cinHit = scoreCINField(qCin, entry);
    if (cinHit) candidates.push(cinHit);

    if (!isCinQuery || !cinHit) {
      const nameHit = scoreNameField(
        qNormEffective,
        qCore,
        qCoreTokens,
        qCorePhonetics,
        qAllTokens,
        qAllPhonetics,
        entry.nameNorm,
        entry.nameCore,
        entry.nameTokens,
        entry.namePhonetics,
        false,
        relaxed,
      );
      if (nameHit) candidates.push(nameHit);

      if (entry.oldNameNorm) {
        const oldHit = scoreNameField(
          qNormEffective,
          qCore,
          qCoreTokens,
          qCorePhonetics,
          qAllTokens,
          qAllPhonetics,
          entry.oldNameNorm,
          entry.oldCore,
          entry.oldTokens,
          entry.oldPhonetics,
          true,
          relaxed,
        );
        if (oldHit) candidates.push(oldHit);
      }
    }

    if (candidates.length === 0) continue;

    // Pick strongest match reason
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];

    // Tiny tie-breaker boost for Active companies so equal-relevance active entities show first
    const statusBoost = entry.company.status === 'Active' ? 8 : 0;

    results.push({
      company: entry.company,
      score: best.score + statusBoost,
      matchType: best.matchType,
      matchedField: best.matchedField,
      matchedTokens: best.matchedTokens,
      typoCorrections: best.typoCorrections,
      isTypo: best.isTypo,
      label: best.label,
      inlineFacets: hasInlineFacets ? inlineFacets : null,
      alsoMatchedOldName:
        best.matchedField === 'name' &&
        candidates.some((c) => c.matchedField === 'old_name'),
    });
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.company.name.localeCompare(b.company.name);
  });

  return results;
}

/**
 * Generates helpful "Did you mean?" suggestions when strict search returns 0 matches.
 */
export function getDidYouMeanSuggestions(index, rawQuery, limit = 5) {
  const trimmed = String(rawQuery || '').trim();
  if (trimmed.length < 3) return [];

  // If query is CIN-like, try closest CINs
  if (looksLikeCIN(trimmed)) {
    const qCin = normalizeCIN(trimmed);
    const cinMatches = index.indexed
      .map((entry) => ({
        text: entry.company.company_number,
        sub: entry.company.name,
        dist: damerauLevenshtein(qCin, entry.cinNorm),
      }))
      .filter((m) => m.dist <= 4 || m.text.includes(qCin.slice(0, 5)))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, limit);
    return cinMatches.map((m) => ({ value: m.text, label: m.text, hint: m.sub }));
  }

  // 1. Check relaxed company-level matches first
  const relaxed = searchCompanies(index, trimmed, { relaxed: true });
  const seen = new Set();
  const suggestions = [];

  for (const r of relaxed) {
    const core = r.company.coreName
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    if (core && !seen.has(core.toLowerCase())) {
      seen.add(core.toLowerCase());
      suggestions.push({
        value: core,
        label: core,
        hint: r.matchedField === 'old_name' ? `Former name of ${r.company.name.split(' ')[0]}` : r.company.state,
      });
    }
    if (suggestions.length >= limit) break;
  }

  if (suggestions.length >= 2) return suggestions;

  // 2. Fall back to single-token vocabulary suggestions
  const qNorm = normalizeText(trimmed);
  const qTokens = qNorm.split(' ').filter((t) => t.length >= 3 && !STOP_LEGAL_TOKENS.has(t));
  const tokenHits = [];

  for (const qTok of qTokens) {
    const qPhon = phoneticKey(qTok);
    for (const v of index.vocab) {
      const dist = damerauLevenshtein(qTok, v.token, 3);
      const phonMatch = qPhon.length >= 3 && qPhon === v.phonetic;
      const subMatch = qTok.length >= 3 && v.token.includes(qTok);
      if (subMatch || dist <= 3 || phonMatch) {
        tokenHits.push({
          token: v.token,
          dist: subMatch ? 0 : dist,
          subMatch,
          phonMatch,
          count: v.count,
        });
      }
    }
  }

  tokenHits.sort((a, b) => {
    if (a.subMatch !== b.subMatch) return a.subMatch ? -1 : 1;
    if (a.phonMatch !== b.phonMatch) return a.phonMatch ? -1 : 1;
    if (a.dist !== b.dist) return a.dist - b.dist;
    return b.count - a.count;
  });

  for (const hit of tokenHits) {
    const label = hit.token.charAt(0).toUpperCase() + hit.token.slice(1);
    if (!seen.has(hit.token)) {
      seen.add(hit.token);
      suggestions.push({
        value: label,
        label,
        hint: `${hit.count} companies`,
      });
    }
    if (suggestions.length >= limit) break;
  }

  return suggestions;
}

/**
 * Checks whether relaxing specific filters would reveal matches.
 */
export function getFilterRelaxationInfo(unfilteredResults, filters) {
  const { states, statuses, entityTypes, onlyWithOldName } = filters;
  const totalWithoutFilters = unfilteredResults.length;

  const hasAnyFilter =
    states.length > 0 ||
    statuses.length > 0 ||
    entityTypes.length > 0 ||
    onlyWithOldName;

  if (!hasAnyFilter || totalWithoutFilters === 0) {
    return {
      totalWithoutFilters,
      withoutStates: 0,
      withoutStatuses: 0,
      withoutEntityTypes: 0,
      withoutOldNameOnly: 0,
      hasAnyFilter,
    };
  }

  const applyFilter = (items, f) =>
    items.filter(({ company }) => {
      if (f.states.length > 0 && !f.states.includes(company.state)) return false;
      if (f.statuses.length > 0 && !f.statuses.includes(company.status)) return false;
      if (f.entityTypes.length > 0 && !f.entityTypes.includes(company.cin.classCode)) return false;
      if (f.onlyWithOldName && !company.hasOldName) return false;
      return true;
    });

  return {
    hasAnyFilter,
    totalWithoutFilters,
    withoutStates:
      states.length > 0 ? applyFilter(unfilteredResults, { ...filters, states: [] }).length : 0,
    withoutStatuses:
      statuses.length > 0 ? applyFilter(unfilteredResults, { ...filters, statuses: [] }).length : 0,
    withoutEntityTypes:
      entityTypes.length > 0
        ? applyFilter(unfilteredResults, { ...filters, entityTypes: [] }).length
        : 0,
    withoutOldNameOnly: onlyWithOldName
      ? applyFilter(unfilteredResults, { ...filters, onlyWithOldName: false }).length
      : 0,
  };
}

/**
 * Finds the best spelling corrections summarized across the top search results.
 */
export function summarizeTypoCorrections(results) {
  if (!results || results.length === 0) return [];
  // Only show the correction banner when top result is a typo match (not exact!)
  if (!results[0].isTypo) return [];

  const counts = new Map();
  for (const r of results.slice(0, 20)) {
    for (const c of r.typoCorrections || []) {
      const key = `${c.from.toLowerCase()}->${c.to.toLowerCase()}`;
      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else counts.set(key, { from: c.from, to: c.to, count: 1 });
    }
  }

  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
}
