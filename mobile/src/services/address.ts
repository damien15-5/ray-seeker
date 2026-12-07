export const SOLANA_CA_REGEX = /[1-9A-HJ-NP-Za-km-z]{32,44}/;
export function extractSolanaAddress(rawText: string): string | null {
  return rawText.trim().match(SOLANA_CA_REGEX)?.[0] ?? null;
}
