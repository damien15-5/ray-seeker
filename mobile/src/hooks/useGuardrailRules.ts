import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const defaults = {
  min_safety_score: 75,
  min_gt_score: 70,
  max_top10_pct: 60,
  min_liquidity_usd: 100000,
  block_mint_auth: true,
  prefer_tokenized_stocks: false,
  trade_size_sol: 0.05,
};

export type Rules = typeof defaults;

export function useGuardrailRules() {
  const [rules, setRules] = useState<Rules>(defaults);
  useEffect(() => {
    AsyncStorage.getItem('ray.rules')
      .then((v) => {
        if (v) setRules({ ...defaults, ...JSON.parse(v) });
      })
      .catch(() => {});
  }, []);
  const update = (patch: Partial<Rules>) =>
    setRules((current) => {
      const next = { ...current, ...patch };
      AsyncStorage.setItem('ray.rules', JSON.stringify(next));
      return next;
    });
  return { rules, update };
}
