import { transact } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js';
import { PublicKey, Transaction } from '@solana/web3.js';
import { Buffer } from 'buffer';
export const APP_IDENTITY = { name: 'Ray — Solana Reality Check', uri: 'https://ray-seeker.app', icon: 'favicon.ico' };
export async function connectWallet(): Promise<string> {
  return transact(async wallet => {
    const auth = await wallet.authorize({ cluster: 'devnet', identity: APP_IDENTITY });
    return Buffer.from(auth.accounts[0].address, 'base64').length === 32
      ? new PublicKey(Buffer.from(auth.accounts[0].address, 'base64')).toBase58()
      : auth.accounts[0].address;
  });
}
export async function signAndSendMirrorTrade(base64Tx: string): Promise<string> {
  const transaction = Transaction.from(Buffer.from(base64Tx, 'base64'));
  return transact(async wallet => {
    await wallet.authorize({ cluster: 'devnet', identity: APP_IDENTITY });
    const signatures = await wallet.signAndSendTransactions({ transactions: [transaction] });
    return signatures[0];
  });
}
