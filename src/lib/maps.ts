/**
 * Verified Google Maps link builders & explicit JPY / RMB formatters.
 * Never uses ambiguous currency signs — always displays explicit JPY and RMB.
 */

export function buildMapsUrl(query?: string, fallbackName?: string): string {
  const q = (query || fallbackName || '').trim();
  if (!q) return 'https://www.google.com/maps';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function buildDirectionsUrl(originQuery: string, destQuery: string): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originQuery)}&destination=${encodeURIComponent(destQuery)}&travelmode=transit`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    return true;
  } catch {
    return false;
  }
}

export function formatJpy(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} JPY`;
}

export function formatRmbNumber(amount: number): string {
  const abs = Math.abs(amount);
  if (abs < 10) {
    return amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
  }
  return Math.round(amount).toLocaleString('en-US');
}

export function formatRmb(amount: number): string {
  return `${formatRmbNumber(amount)} RMB`;
}

export function formatCny(amount: number): string {
  return formatRmb(amount);
}

export function formatJpyWithRmb(amountJpy: number, jpyRate: number): string {
  return `${formatJpy(amountJpy)}（约 ${formatRmb(amountJpy * jpyRate)}）`;
}

const JPY_EXPR_RE =
  /(\d{1,3}(?:,\d{3})*(?:\.\d+)?)(?:\s*([–\-~～])\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?))?\s*JPY((?:\/(?:人|晚|条|间|小时|次))+)?(\s*起)?/g;

/**
 * Automatically annotates every JPY price or price range inside display text with its
 * live-converted RMB equivalent based on the current trip exchange rate.
 */
export function annotateJpyText(text: string | undefined, jpyRate: number): string {
  if (!text || !text.includes('JPY') || !Number.isFinite(jpyRate) || jpyRate <= 0) {
    return text || '';
  }

  let out = '';
  let lastIndex = 0;
  let openParens = 0;

  const updateParenDepth = (segment: string) => {
    for (const ch of segment) {
      if (ch === '（' || ch === '(') openParens += 1;
      else if (ch === '）' || ch === ')') openParens = Math.max(0, openParens - 1);
    }
  };

  JPY_EXPR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = JPY_EXPR_RE.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const before = text.slice(lastIndex, start);
    out += before;
    updateParenDepth(before);

    const rest = text.slice(end);
    // Skip if already annotated with RMB/CNY immediately after
    const alreadyAnnotated =
      /^\s*(?:≈|约|=)\s*[\d,.]+\s*(?:[–\-~～]\s*[\d,.]+\s*)?(?:RMB|CNY)/i.test(rest) ||
      /^\s*[（(][^）)]*(?:RMB|CNY)/i.test(rest);

    if (alreadyAnnotated) {
      out += match[0];
      lastIndex = end;
      continue;
    }

    const n1 = Number(match[1].replace(/,/g, ''));
    const sep = match[2];
    const n2 = match[3] ? Number(match[3].replace(/,/g, '')) : null;
    const hasQi = Boolean(match[5]);

    const rmbCore =
      n2 !== null && sep
        ? `${formatRmbNumber(n1 * jpyRate)}${sep}${formatRmbNumber(n2 * jpyRate)} RMB`
        : `${formatRmbNumber(n1 * jpyRate)} RMB${hasQi ? ' 起' : ''}`;

    if (openParens > 0) {
      out += `${match[0]} ≈ ${rmbCore}`;
      lastIndex = end;
    } else if (rest.startsWith('（')) {
      out += `${match[0]}（约 ${rmbCore}，`;
      openParens += 1;
      lastIndex = end + 1;
    } else {
      out += `${match[0]}（约 ${rmbCore}）`;
      lastIndex = end;
    }
  }

  out += text.slice(lastIndex);
  return out;
}

export function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
