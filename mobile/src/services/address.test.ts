import { extractSolanaAddress } from './address';
test('extracts an address from shared text', () => expect(extractSolanaAddress('Check EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v now')).toBe('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'));
test('returns null for non-address text', () => expect(extractSolanaAddress('no contract here')).toBeNull());
test('rejects base58-invalid characters', () => expect(extractSolanaAddress('00000000000000000000000000000000')).toBeNull());
