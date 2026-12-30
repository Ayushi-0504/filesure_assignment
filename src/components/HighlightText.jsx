/**
 * Safely highlights matched tokens inside plain text using React elements (no HTML injection).
 */
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function HighlightText({
  text = '',
  tokens = [],
  highlightClass = 'bg-brand-100 text-brand-900 rounded-[3px] px-0.5 font-semibold',
}) {
  if (!text || !tokens || tokens.length === 0) return text;

  const unique = [...new Set(tokens.map((t) => String(t).trim()).filter((t) => t.length >= 2))];
  if (unique.length === 0) return text;

  // Sort longest first so "private" doesn't split before "chemicals" etc.
  unique.sort((a, b) => b.length - a.length);

  const pattern = new RegExp(`(${unique.map(escapeRegExp).join('|')})`, 'gi');
  const parts = String(text).split(pattern);

  return parts.map((part, idx) => {
    const isMatch = unique.some((tok) => tok.toLowerCase() === part.toLowerCase());
    if (!isMatch) return part;
    return (
      <mark key={idx} className={highlightClass}>
        {part}
      </mark>
    );
  });
}
