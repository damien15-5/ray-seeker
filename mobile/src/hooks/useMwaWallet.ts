import AsyncStorage from '@react-native-async-storage/async-storage';
import { transact } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js';
import { PublicKey, Transaction } from '@solana/web3.js';
import { Buffer } from 'buffer';

export const APP_IDENTITY = {
  name: 'Ray — Solana Reality Check',
  uri: 'https://ray-seeker.app',
  icon: 'favicon.ico',
};

const MWA_DEVNET_CHAIN = 'solana:devnet' as const;
const AUTH_TOKEN_STORAGE_KEY = 'ray.mwa_auth_token_devnet';

function decodeAccountAddress(rawAddress: string): string {
  const bytes = Buffer.from(rawAddress, 'base64');
  return bytes.length === 32 ? new PublicKey(bytes).toBase58() : rawAddress;
}

async function authorizeDevnet(
  wallet: Parameters<Parameters<typeof transact>[0]>[0],
  savedToken: string | null,
) {
  if (savedToken) {
    try {
      return await wallet.authorize({
        chain: MWA_DEVNET_CHAIN,
        identity: APP_IDENTITY,
        auth_token: savedToken,
      });
    } catch {
      await AsyncStorage.removeItem(AUTH_TOKEN_STORAGE_KEY).catch(() => {});
    }
  }
  return wallet.authorize({
    chain: MWA_DEVNET_CHAIN,
    identity: APP_IDENTITY,
  });
}

export async function clearWalletAuthToken(): Promise<void> {
  await AsyncStorage.removeItem(AUTH_TOKEN_STORAGE_KEY).catch(() => {});
}

export async function connectWallet(): Promise<string> {
  const savedToken = await AsyncStorage.getItem(AUTH_TOKEN_STORAGE_KEY).catch(() => null);
  return transact(async (wallet) => {
    const auth = await authorizeDevnet(wallet, savedToken);
    if (auth.auth_token) {
      await AsyncStorage.setItem(AUTH_TOKEN_STORAGE_KEY, auth.auth_token).catch(() => {});
    }
    return decodeAccountAddress(auth.accounts[0].address);
  });
}

export async function signAndSendMirrorTrade(base64Tx: string): Promise<string> {
  const transaction = Transaction.from(Buffer.from(base64Tx, 'base64'));
  const savedToken = await AsyncStorage.getItem(AUTH_TOKEN_STORAGE_KEY).catch(() => null);
  return transact(async (wallet) => {
    const auth = await authorizeDevnet(wallet, savedToken);
    if (auth.auth_token) {
      await AsyncStorage.setItem(AUTH_TOKEN_STORAGE_KEY, auth.auth_token).catch(() => {});
    }
    const signatures = await wallet.signAndSendTransactions({ transactions: [transaction] });
    return signatures[0];
  });
}
