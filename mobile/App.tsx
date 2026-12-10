import './src/polyfills';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  NativeModules,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  api,
  BASE,
  CheckResult,
  MirrorEntry,
  ResolveMirrorResponse,
  ScoreboardResult,
  TreasuryStatus,
  UniverseResponse,
  UniverseToken,
} from './src/services/api';
import { extractSolanaAddress } from './src/services/address';
import { connectWallet, signAndSendMirrorTrade } from './src/hooks/useMwaWallet';
import { defaults as ruleDefaults, useGuardrailRules } from './src/hooks/useGuardrailRules';
import { ThemeProvider, useGlassTheme } from './src/theme/glassTheme';
import {
  AmbientBackground,
  FloatingGlassDock,
  GlassDockTab,
  LiquidSplashView,
} from './src/components/glass';
import { RayHomeScreen } from './src/screens/RayHomeScreen';
import { MirrorsScreen } from './src/screens/MirrorsScreen';
import { OverlaySheet } from './src/screens/OverlaySheet';
import { ScoreboardScreen, ScoreboardTrade } from './src/screens/ScoreboardScreen';
import { RulesScreen } from './src/screens/RulesScreen';

const WALLET_STORAGE_KEY = 'ray.wallet';
const TRADES_STORAGE_KEY = 'ray.trades';

function openExplorerTx(signature: string) {
  Linking.openURL(`https://explorer.solana.com/tx/${signature}?cluster=devnet`).catch(() => {});
}

function openExplorerAddr(address: string) {
  Linking.openURL(`https://explorer.solana.com/address/${address}?cluster=devnet`).catch(() => {});
}

function openExplorerUrl(url: string) {
  if (url) Linking.openURL(url).catch(() => {});
}

function computeBucketRoi(board: ScoreboardResult | null, side: 'override' | 'follow'): string {
  const bucket = side === 'override' ? board?.you : board?.ray;
  if (bucket && bucket.roi_pct !== null && bucket.roi_pct !== undefined && Number.isFinite(bucket.roi_pct)) {
    const sign = bucket.roi_pct > 0 ? '+' : '';
    return `${sign}${bucket.roi_pct.toFixed(2)}%`;
  }
  const all = board?.holdings;
  if (!all) return '—';
  if (all.some((x) => x.decisions.includes(side) && !x.decisions.every((d) => d === side))) {
    return '—';
  }
  const h = all.filter((x) => x.decisions.every((d) => d === side));
  if (!h.length || h.some((x) => x.pnl_usd == null)) return '—';
  const cost = h.reduce((n, x) => n + x.cost_usd, 0);
  if (!cost) return '—';
  const pct = (100 * h.reduce((n, x) => n + (x.pnl_usd ?? 0), 0)) / cost;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

function formatUniverseTicker(universe: UniverseResponse | null): string {
  const tokens: UniverseToken[] = universe?.tokens ?? [];
  const parts = tokens
    .filter((t) => t.price_usd !== null && t.price_usd !== undefined && Number.isFinite(t.price_usd))
    .slice(0, 3)
    .map((t) => {
      const sym = t.symbol || t.core_id || t.address.slice(0, 4);
      const p = Number(t.price_usd);
      const formatted = p >= 100 ? `$${p.toFixed(0)}` : p >= 1 ? `$${p.toFixed(2)}` : `$${p.toFixed(4)}`;
      return `${sym} ${formatted}`;
    });
  return parts.length ? parts.join(' · ') : 'SOL · JUP · NVDAx · Live CoinGecko';
}

function computeOverrideMood(board: ScoreboardResult | null): string {
  const you = board?.you;
  const ray = board?.ray;
  if (!you || !you.trade_count || you.roi_pct === null || you.roi_pct === undefined || !Number.isFinite(you.roi_pct)) {
    return '';
  }
  const effectiveRay = ray && ray.roi_pct !== null && ray.roi_pct !== undefined && Number.isFinite(ray.roi_pct) ? ray.roi_pct : 0;
  if (effectiveRay > you.roi_pct) return '\uD83D\uDE02';
  if (effectiveRay < you.roi_pct) return '\uD83D\uDE21';
  return '';
}

function RayShell({ raySharedText }: { raySharedText?: string }) {
  const { mode, theme } = useGlassTheme();
  const [tab, setTab] = useState<GlassDockTab>('home');
  const [wallet, setWallet] = useState('');
  const [walletHydrated, setWalletHydrated] = useState(false);
  const [showSplash, setShowSplash] = useState(() => !raySharedText);
  const [treasury, setTreasury] = useState<TreasuryStatus | null>(null);
  const [universe, setUniverse] = useState<UniverseResponse | null>(null);
  const [mirrors, setMirrors] = useState<MirrorEntry[]>([]);
  const [mirrorsLoading, setMirrorsLoading] = useState(false);
  const [board, setBoard] = useState<ScoreboardResult | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [trades, setTrades] = useState<ScoreboardTrade[]>([]);
  const [lastClaimSig, setLastClaimSig] = useState('');
  const [input, setInput] = useState('');

  const [overlayVisible, setOverlayVisible] = useState(Boolean(raySharedText));
  const [result, setResult] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [tradeStep, setTradeStep] = useState<string | null>(null);

  const { rules, update } = useGuardrailRules();

  const loadTreasury = useCallback(async () => {
    try {
      setTreasury(await api.treasury());
    } catch {
      setTreasury(null);
    }
  }, []);

  const loadUniverse = useCallback(async (forceRefresh = false) => {
    try {
      const data = await api.universe(forceRefresh);
      setUniverse(data);
    } catch {
      // Keep last cached universe snapshot on transient error
    }
  }, []);

  const loadMirrors = useCallback(async () => {
    setMirrorsLoading(true);
    try {
      const data = await api.mirrors();
      setMirrors(data.mirrors ?? []);
    } catch {
      // Keep existing mirrors list
    } finally {
      setMirrorsLoading(false);
    }
  }, []);

  const loadScoreboard = useCallback(
    async (activeWallet: string, activeTrades: ScoreboardTrade[]) => {
      if (!activeWallet) {
        setBoard(null);
        return;
      }
      setBoardLoading(true);
      try {
        await Promise.allSettled(
          activeTrades
            .filter((t) => t.wallet === activeWallet)
            .map((t) => api.confirm(activeWallet, t.signature)),
        );
        const b = await api.scoreboard(activeWallet);
        setBoard(b);
      } catch {
        setBoard(null);
      } finally {
        setBoardLoading(false);
      }
    },
    [],
  );

  const refreshAll = useCallback(async () => {
    await Promise.allSettled([
      loadTreasury(),
      loadUniverse(true),
      loadMirrors(),
      wallet ? loadScoreboard(wallet, trades) : Promise.resolve(),
    ]);
  }, [loadTreasury, loadUniverse, loadMirrors, loadScoreboard, wallet, trades]);

  // Initial load + 30s live universe polling
  useEffect(() => {
    loadTreasury();
    loadUniverse(false);
    loadMirrors();

    AsyncStorage.getItem(WALLET_STORAGE_KEY)
      .then((saved) => {
        if (saved) setWallet(saved);
      })
      .catch(() => {})
      .finally(() => {
        setWalletHydrated(true);
      });

    AsyncStorage.getItem(TRADES_STORAGE_KEY)
      .then((raw) => {
        if (raw) setTrades(JSON.parse(raw));
      })
      .catch(() => {});

    const timer = setInterval(() => {
      loadUniverse(false);
    }, 30_000);

    return () => clearInterval(timer);
  }, [loadTreasury, loadUniverse, loadMirrors]);

  // Push live ROI + 30s universe ticker into native Android home-screen widget
  useEffect(() => {
    if (BASE) {
      NativeModules.RayWidget?.configure(BASE, wallet || '');
    }
  }, [wallet]);

  useEffect(() => {
    const youRoi = computeBucketRoi(board, 'override');
    const rayRoi = computeBucketRoi(board, 'follow');
    const ticker = formatUniverseTicker(universe);
    const mood = computeOverrideMood(board);
    if (NativeModules.RayWidget?.updateWidgetState) {
      NativeModules.RayWidget.updateWidgetState(youRoi, rayRoi, ticker, mood);
    } else if (NativeModules.RayWidget?.updateUniverse) {
      NativeModules.RayWidget.updateUniverse(youRoi, rayRoi, ticker);
    } else {
      NativeModules.RayWidget?.update(youRoi, rayRoi);
    }
  }, [board, universe]);

  // Refresh scoreboard when switching to Score tab or after trades update
  useEffect(() => {
    if (tab === 'score' && wallet) {
      loadScoreboard(wallet, trades);
    }
  }, [tab, wallet, trades, loadScoreboard]);

  const ensureWallet = useCallback(async (): Promise<string> => {
    if (wallet) return wallet;
    const connected = await connectWallet();
    setWallet(connected);
    await AsyncStorage.setItem(WALLET_STORAGE_KEY, connected);
    return connected;
  }, [wallet]);

  const handleConnectWallet = useCallback(async () => {
    try {
      setBusy(true);
      const connected = await connectWallet();
      setWallet(connected);
      await AsyncStorage.setItem(WALLET_STORAGE_KEY, connected);
    } catch (e) {
      Alert.alert('Wallet', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const handleWalletPress = useCallback(() => {
    if (!wallet) {
      handleConnectWallet();
      return;
    }
    Alert.alert('Solana Wallet', wallet, [
      {
        text: 'Copy Address',
        onPress: () => Clipboard.setStringAsync(wallet),
      },
      {
        text: 'Switch Wallet',
        onPress: handleConnectWallet,
      },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: async () => {
          setWallet('');
          setBoard(null);
          await AsyncStorage.removeItem(WALLET_STORAGE_KEY);
          setShowSplash(true);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [wallet, handleConnectWallet]);

  const handleAddWidget = useCallback(async () => {
    try {
      const pinned = await NativeModules.RayWidget?.requestPinWidget?.();
      if (!pinned) {
        Alert.alert(
          'Add Ray Widget',
          'Long-press your Android Home Screen, tap Widgets, and drag Ray onto your wallpaper for live You vs. Ray tracking.',
        );
      }
    } catch {
      Alert.alert(
        'Add Ray Widget',
        'Long-press your Android Home Screen, tap Widgets, and drag Ray onto your wallpaper.',
      );
    }
  }, []);

  const scan = useCallback(
    async (text: string) => {
      const address = extractSolanaAddress(text);
      setInput(text);
      setResult(null);
      setTradeStep(null);
      setOverlayVisible(true);
      if (!address) {
        Alert.alert('No Solana address found', 'Paste or share a valid Solana contract address.');
        return;
      }
      try {
        setBusy(true);
        const checked = await api.check(address, rules);
        setResult(checked);
      } catch (e) {
        Alert.alert('Ray Reality Check', e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [rules],
  );

  const pasteAndScan = useCallback(async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text.trim()) {
        Alert.alert('Clipboard empty', 'Copy a Solana contract address or tweet first.');
        return;
      }
      setInput(text);
      await scan(text);
    } catch (e) {
      Alert.alert('Clipboard', e instanceof Error ? e.message : String(e));
    }
  }, [scan]);

  // Deep links & external Android overlay intents (PROCESS_TEXT / ACTION_SEND / ray://)
  useEffect(() => {
    const handleUrl = async (url: string | null) => {
      if (!url) return;
      if (url.startsWith('ray://scan-clipboard')) {
        const text = await Clipboard.getStringAsync();
        setInput(text);
        await scan(text);
      } else if (url.startsWith('ray://check')) {
        const text = decodeURIComponent(url.split('text=')[1] || '');
        setInput(text);
        await scan(text);
      }
    };
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => handleUrl(e.url));
    return () => sub.remove();
  }, [scan]);

  useEffect(() => {
    if (!raySharedText) return;
    setOverlayVisible(true);
    if (raySharedText === '__RAY_SCAN_CLIPBOARD__') {
      Clipboard.getStringAsync()
        .then((text) => {
          setInput(text);
          return scan(text);
        })
        .catch(() => {});
    } else {
      setInput(raySharedText);
      scan(raySharedText);
    }
  }, [raySharedText, scan]);

  const closeOverlay = useCallback(() => {
    setOverlayVisible(false);
    setTradeStep(null);
    // RayPackage.closeOverlay() safely finishes ONLY OverlayActivity (no-op on MainActivity).
    NativeModules.RayWidget?.closeOverlay();
  }, []);

  const claimFaucet = useCallback(async () => {
    try {
      setBusy(true);
      const activeWallet = await ensureWallet();
      if (treasury && Number(treasury.balance_sol) < 0.20001) {
        throw new Error('Treasury empty — refill pending.');
      }
      const res = await api.claim(activeWallet);
      const sig = res.signature || res.transaction_signature || '';
      setLastClaimSig(sig);
      await loadTreasury();
      Alert.alert('0.20 Devnet SOL Sent', 'Real Devnet SOL has landed in your wallet.', [
        ...(sig ? [{ text: 'View on Explorer', onPress: () => openExplorerTx(sig) }] : []),
        { text: 'Done' },
      ]);
    } catch (e) {
      Alert.alert('Devnet Faucet', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [ensureWallet, treasury, loadTreasury]);

  const executeTrade = useCallback(
    async (follow: boolean) => {
      try {
        setBusy(true);
        setTradeStep('Linking Devnet wallet via Mobile Wallet Adapter…');
        const activeWallet = await ensureWallet();

        if (treasury && Number(treasury.balance_sol) < 0.01) {
          throw new Error('Treasury empty — refill pending.');
        }
        const address = follow
          ? result?.counter_pick?.address || ''
          : result?.token?.address || extractSolanaAddress(input) || '';
        if (!address) {
          throw new Error('No quoted token address is available for this trade.');
        }

        setTradeStep('Fetching live CoinGecko quote & resolving Devnet SPL mirror…');
        const built = await api.trade(
          activeWallet,
          address,
          rules.trade_size_sol,
          follow ? 'follow' : 'override',
        );
        const encoded = built.transaction_base64 || built.transaction || built.base64_transaction;
        if (!encoded) {
          throw new Error('Backend did not return a partially signed transaction.');
        }

        setTradeStep('Waiting for Mobile Wallet Adapter signature…');
        const sig = await signAndSendMirrorTrade(encoded);

        const nextTrades: ScoreboardTrade[] = [
          {
            signature: sig,
            wallet: activeWallet,
            token_address: address,
            side: follow ? 'Ray' : 'You',
            sol_amount: rules.trade_size_sol,
          },
          ...trades,
        ];
        setTrades(nextTrades);
        await AsyncStorage.setItem(TRADES_STORAGE_KEY, JSON.stringify(nextTrades));

        setTradeStep('Confirming Devnet mirror mint on-chain…');
        for (let attempt = 0; attempt < 5; attempt++) {
          try {
            await api.confirm(activeWallet, sig);
            break;
          } catch {
            if (attempt < 4) {
              await new Promise((resolve) => setTimeout(resolve, 2000));
            }
          }
        }

        await Promise.allSettled([
          loadMirrors(),
          loadTreasury(),
          loadScoreboard(activeWallet, nextTrades),
        ]);

        setTradeStep(null);
        Alert.alert(
          'Devnet Mirror Trade Confirmed',
          `Minted ${built.symbol || 'mirror token'} to your Devnet wallet.`,
          [
            { text: 'View on Explorer', onPress: () => openExplorerTx(sig) },
            { text: 'Done', onPress: closeOverlay },
          ],
        );
      } catch (e) {
        setTradeStep(null);
        Alert.alert('Mirror Trade', e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [
      ensureWallet,
      treasury,
      result,
      input,
      rules.trade_size_sol,
      trades,
      loadMirrors,
      loadTreasury,
      loadScoreboard,
      closeOverlay,
    ],
  );

  const handleResolveAndDeployMirror = useCallback(
    async (address: string): Promise<ResolveMirrorResponse | null> => {
      try {
        const res = await api.resolveMirror(address);
        await loadMirrors();
        return res;
      } catch (e) {
        Alert.alert('Mirror Bridge', e instanceof Error ? e.message : String(e));
        return null;
      }
    },
    [loadMirrors],
  );

  const handleCopyAddress = useCallback(async (addr: string, label: string) => {
    await Clipboard.setStringAsync(addr);
    Alert.alert('Copied', `${label} copied to clipboard.`);
  }, []);

  // When launched externally via OverlayActivity over X/Telegram, keep root background transparent!
  if (raySharedText && overlayVisible) {
    return (
      <View style={styles.transparentRoot}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
        <OverlaySheet
          result={result}
          busy={busy}
          tradeStep={tradeStep}
          tradeSizeSol={rules.trade_size_sol}
          wallet={wallet}
          onFollowRay={() => executeTrade(true)}
          onOverrideRay={() => executeTrade(false)}
          onClose={closeOverlay}
          onCopyAddress={handleCopyAddress}
          onOpenExplorerUrl={openExplorerUrl}
        />
      </View>
    );
  }

  return (
    <AmbientBackground>
      <StatusBar
        barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.canvas}
      />
      <SafeAreaView style={styles.safe}>
        <View style={styles.screenArea}>
          {tab === 'home' && (
            <RayHomeScreen
              wallet={wallet}
              treasury={treasury}
              universe={universe}
              input={input}
              onChangeInput={setInput}
              onScan={scan}
              onPasteAndScan={pasteAndScan}
              onClaimFaucet={claimFaucet}
              onConnectWallet={handleWalletPress}
              onOpenMirrors={() => setTab('mirrors')}
              lastClaimSig={lastClaimSig}
              onOpenExplorer={openExplorerTx}
              busy={busy}
              onRefreshAll={refreshAll}
              onAddWidget={handleAddWidget}
            />
          )}

          {tab === 'mirrors' && (
            <MirrorsScreen
              mirrors={mirrors}
              loading={mirrorsLoading}
              onRefresh={loadMirrors}
              onResolveAndDeploy={handleResolveAndDeployMirror}
              onScanAndMint={(addr) => scan(addr)}
              onCopyAddress={handleCopyAddress}
              onOpenExplorerUrl={openExplorerUrl}
            />
          )}

          {tab === 'score' && (
            <ScoreboardScreen
              wallet={wallet}
              board={board}
              trades={trades}
              loading={boardLoading}
              onRefresh={() => loadScoreboard(wallet, trades)}
              onConnectWallet={handleWalletPress}
              onOpenExplorerTx={openExplorerTx}
              onOpenExplorerAddr={openExplorerAddr}
              onAddWidget={handleAddWidget}
            />
          )}

          {tab === 'rules' && (
            <RulesScreen
              rules={rules}
              onUpdate={update}
              onReset={() => update(ruleDefaults)}
            />
          )}
        </View>

        <FloatingGlassDock activeTab={tab} onSelect={setTab} />

        {overlayVisible && (
          <View style={StyleSheet.absoluteFill}>
            <OverlaySheet
              result={result}
              busy={busy}
              tradeStep={tradeStep}
              tradeSizeSol={rules.trade_size_sol}
              wallet={wallet}
              onFollowRay={() => executeTrade(true)}
              onOverrideRay={() => executeTrade(false)}
              onClose={closeOverlay}
              onCopyAddress={handleCopyAddress}
              onOpenExplorerUrl={openExplorerUrl}
            />
          </View>
        )}
        {!raySharedText && showSplash && (
          <LiquidSplashView
            visible={showSplash}
            wallet={wallet}
            walletHydrated={walletHydrated}
            connecting={busy}
            onConnectWallet={handleConnectWallet}
            onSkipToExplore={() => setShowSplash(false)}
            onFinish={() => setShowSplash(false)}
          />
        )}
      </SafeAreaView>
    </AmbientBackground>
  );
}

export default function App({ raySharedText }: { raySharedText?: string }) {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <RayShell raySharedText={raySharedText} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  transparentRoot: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  safe: {
    flex: 1,
  },
  screenArea: {
    flex: 1,
  },
});
