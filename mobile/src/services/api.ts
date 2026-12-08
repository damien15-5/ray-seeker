// Expo replaces this public environment variable at bundle time.
// @ts-ignore Expo environment typing varies between SDK tooling versions.
export const BASE = process.env.EXPO_PUBLIC_RAY_API_URL;
async function request(path: string, body?: unknown): Promise<any> {
  if (!BASE) throw new Error('Set EXPO_PUBLIC_RAY_API_URL to your Ray backend URL.');
  const response = await fetch(`${BASE.replace(/\/$/, '')}${path}`, body === undefined ? undefined : {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : JSON.stringify(result.detail ?? result));
  return result;
}
export const api = {
  treasury: () => request('/treasury'),
  claim: (wallet:string) => request('/faucet/claim', {wallet}),
  check: (address:string, rules:unknown) => request('/check', {address, rules}),
  trade: (wallet:string, address:string, sol_amount:number, decision:'follow'|'override') => request('/trade/build', {wallet, address, sol_amount, decision}),
  confirm: (wallet:string, signature:string) => request('/trade/confirm', {wallet, signature}),
  scoreboard: (wallet:string) => request(`/scoreboard?wallet=${encodeURIComponent(wallet)}`),
  prices: (addresses:string[]) => request(`/prices?addresses=${encodeURIComponent(addresses.join(','))}`),
};
