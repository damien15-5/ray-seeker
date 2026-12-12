export const SOLANA_CA_REGEX = /[1-9A-HJ-NP-Za-km-z]{32,44}/;

export function extractSolanaAddress(rawText: string): string | null {
  return rawText.trim().match(SOLANA_CA_REGEX)?.[0] ?? null;
}

export interface ClipboardCandidate {
  raw: string;
  label: string;
  kind: 'address' | 'link' | 'ticker';
}

const KNOWN_LINK_RE =
  /https?:\/\/(?:www\.)?(?:pump\.fun|dexscreener\.com|birdeye\.so|solscan\.io|gmgn\.ai|jup\.ag|x\.com|twitter\.com|t\.me)\/\S+/i;

const KNOWN_TICKER_RE = /\$([A-Za-z][A-Za-z0-9]{1,11})\b/;

const KNOWN_NAMES = new Set([
  'sol',
  'solana',
  'jup',
  'jupiter',
  'nvdax',
  'nvidia',
  'tslax',
  'tesla',
  'bonk',
  'pyth',
  'ray',
  'raydium',
  'jto',
  'jito',
  'render',
  'rndr',
  'wormhole',
  'libra',
]);

export function detectClipboardCandidate(rawText: string): ClipboardCandidate | null {
  const trimmed = (rawText || '').trim();
  if (trimmed.length < 2 || trimmed.length > 1000) return null;

  const addr = extractSolanaAddress(trimmed);
  if (addr) {
    return {
      raw: trimmed,
      label: `${addr.slice(0, 4)}…${addr.slice(-4)}`,
      kind: 'address',
    };
  }

  const linkMatch = KNOWN_LINK_RE.exec(trimmed);
  if (linkMatch) {
    try {
      const host = linkMatch[0].replace(/^https?:\/\/(?:www\.)?/, '').split('/')[0];
      return {
        raw: trimmed,
        label: `${host} link`,
        kind: 'link',
      };
    } catch {
      return { raw: trimmed, label: 'post link', kind: 'link' };
    }
  }

  const tickerMatch = KNOWN_TICKER_RE.exec(trimmed);
  if (tickerMatch) {
    return {
      raw: trimmed,
      label: `$${tickerMatch[1].toUpperCase()}`,
      kind: 'ticker',
    };
  }

  const lower = trimmed.toLowerCase();
  if (KNOWN_NAMES.has(lower)) {
    return {
      raw: trimmed,
      label: trimmed.toUpperCase(),
      kind: 'ticker',
    };
  }

  return null;
}

export function isValidScanInput(rawText: string): boolean {
  const trimmed = (rawText || '').trim();
  return trimmed.length >= 2 && trimmed.length <= 10_000;
}

const SOLANA_URI_RE = /solana:([1-9A-HJ-NP-Za-km-z]{32,44})/i;
const STRICT_BASE58_CA_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function repairOcrLookalikes(candidate: string): string | null {
  const repaired = candidate.replace(/[Il]/g, '1');
  if (
    repaired.length >= 32 &&
    repaired.length <= 44 &&
    STRICT_BASE58_CA_RE.test(repaired) &&
    /[0-9]/.test(repaired) &&
    /[A-Z]/.test(repaired) &&
    /[a-z]/.test(repaired)
  ) {
    return repaired;
  }
  return null;
}

export function extractCameraPayload(rawText: string): ClipboardCandidate | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  const uriMatch = SOLANA_URI_RE.exec(trimmed);
  if (uriMatch) {
    const addr = uriMatch[1];
    return {
      raw: addr,
      label: `${addr.slice(0, 4)}…${addr.slice(-4)}`,
      kind: 'address',
    };
  }

  const direct = detectClipboardCandidate(trimmed);
  if (direct) return direct;

  // Check individual OCR lines after stripping stray spaces inside contract strings
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const squashed = line.replace(/\s+/g, '');
    const m = squashed.match(SOLANA_CA_REGEX);
    if (m && /[0-9]/.test(m[0]) && /[A-Z]/.test(m[0])) {
      return { raw: m[0], label: `${m[0].slice(0, 4)}…${m[0].slice(-4)}`, kind: 'address' };
    }
  }

  // Handle wrapped Base58 contract addresses across 2 or 3 adjacent lines/chunks
  const base58Chunks = trimmed.match(/[1-9A-HJ-NP-Za-km-z]{6,44}/g) || [];
  for (let i = 0; i < base58Chunks.length; i++) {
    for (const span of [2, 3]) {
      if (i + span > base58Chunks.length) continue;
      const joined = base58Chunks.slice(i, i + span).join('');
      if (joined.length >= 32 && joined.length <= 44 && /[0-9]/.test(joined) && /[A-Z]/.test(joined)) {
        return {
          raw: joined,
          label: `${joined.slice(0, 4)}…${joined.slice(-4)}`,
          kind: 'address',
        };
      }
    }
  }

  // Fallback OCR lookalike repair (I / l misread for 1 on glowing screens)
  const looseChunks = trimmed.replace(/[\r\n]+/g, ' ').match(/[1-9A-Za-z]{8,44}/g) || [];
  for (let i = 0; i < looseChunks.length; i++) {
    for (const span of [1, 2]) {
      if (i + span > looseChunks.length) continue;
      const candidate = looseChunks.slice(i, i + span).join('');
      const repaired = repairOcrLookalikes(candidate);
      if (repaired) {
        return {
          raw: repaired,
          label: `${repaired.slice(0, 4)}…${repaired.slice(-4)}`,
          kind: 'address',
        };
      }
    }
  }

  return null;
}

export function extractOcrCandidates(rawText: string): Array<{ query: string; label: string }> {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return [];

  const out: Array<{ query: string; label: string }> = [];
  const seen = new Set<string>();
  const add = (query: string, label: string) => {
    const key = query.toLowerCase();
    if (seen.has(key) || out.length >= 3) return;
    seen.add(key);
    out.push({ query, label });
  };

  const payload = extractCameraPayload(trimmed);
  if (payload && payload.kind === 'address') {
    add(payload.raw, payload.label);
  }

  for (const m of trimmed.matchAll(/\$([A-Za-z][A-Za-z0-9]{1,10})\b/g)) {
    add(m[1], `$${m[1].toUpperCase()}`);
  }

  for (const word of trimmed.split(/[\s,;:()[\]{}"'<>]+/)) {
    const clean = word.trim();
    if (!clean) continue;
    if (KNOWN_NAMES.has(clean.toLowerCase())) {
      add(clean, clean.toUpperCase());
    } else if (/^[A-Z]{3,8}$/.test(clean) && !['THE', 'AND', 'FOR', 'SOLANA', 'TOKEN', 'COIN', 'USD', 'BUY', 'SELL'].includes(clean)) {
      add(clean, clean);
    }
  }

  return out;
}
