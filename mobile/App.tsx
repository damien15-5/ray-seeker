import './src/polyfills';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Linking,
  NativeModules,
  PermissionsAndroid,
  Platform,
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
  StockEntry,
  TreasuryStatus,
  UniverseResponse,
  UniverseToken,
} from './src/services/api';
import {
  ClipboardCandidate,
  detectClipboardCandidate,
  extractSolanaAddress,
  isValidScanInput,
} from './src/services/address';
import {
  clearWalletAuthToken,
  connectWallet,
  signAndSendMirrorTrade,
} from './src/hooks/useMwaWallet';
import { useGuardrailRules } from './src/hooks/useGuardrailRules';
import { ThemeProvider, useGlassTheme } from './src/theme/glassTheme';
import {
  AmbientBackground,
  CameraScannerModal,
  FloatingGlassDock,
  GlassDockTab,
  LiquidSplashView,
  PasteToRayBanner,
} from './src/components/glass';
import { RayHomeScreen } from './src/screens/RayHomeScreen';
import { OverlaySheet } from './src/screens/OverlaySheet';
import {
  ScoreboardScreen,
  ScoreboardTrade,
  YouVsRaySegment,
} from './src/screens/ScoreboardScreen';
import { RulesScreen } from './src/screens/RulesScreen';

const WALLET_STORAGE_KEY = 'ray.wallet';
const TRADES_STORAGE_KEY = 'ray.trades';
const QUICK_SCAN_BAR_KEY = 'ray.quick_scan_bar';
const FLOATING_BUBBLE_KEY = 'ray.floating_bubble';

async function readClipboardWithFocusRetry(): Promise<string> {
  const first = (await Clipboard.getStringAsync()).trim();
  if (first || Platform.OS !== 'android') return first;
  for (const delayMs of [180, 420]) {
    await new Promise((r) => setTimeout(r, delayMs));
    const retry = (await Clipboard.getStringAsync()).trim();
    if (retry) return retry;
  }
  return '';
}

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
  const [scoreSegment, setScoreSegment] = useState<YouVsRaySegment>('board');
  const [wallet, setWallet] = useState('');
  const [walletHydrated, setWalletHydrated] = useState(false);
  const [showSplash, setShowSplash] = useState(() => !raySharedText);
  const [treasury, setTreasury] = useState<TreasuryStatus | null>(null);
  const [universe, setUniverse] = useState<UniverseResponse | null>(null);
  const [stocks, setStocks] = useState<StockEntry[]>([]);
  const [mirrors, setMirrors] = useState<MirrorEntry[]>([]);
  const [mirrorsLoading, setMirrorsLoading] = useState(false);
  const [board, setBoard] = useState<ScoreboardResult | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [trades, setTrades] = useState<ScoreboardTrade[]>([]);
  const [lastClaimSig, setLastClaimSig] = useState('');
  const [input, setInput] = useState('');

  const [detectedCopy, setDetectedCopy] = useState<ClipboardCandidate | null>(null);
  const lastSeenClipRef = useRef<string>('');
  const [quickScanBar, setQuickScanBar] = useState(true);
  const [floatingBubble, setFloatingBubble] = useState(false);
  const pendingBubbleRef = useRef(false);

  const [overlayVisible, setOverlayVisible] = useState(Boolean(raySharedText));
  const [cameraOpen, setCameraOpen] = useState(false);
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
      // Keep cached widget ticker snapshot
    }
  }, []);

  const loadStocks = useCallback(async () => {
    try {
      const data = await api.stocks();
      setStocks(data.stocks ?? []);
    } catch {
      // Keep cached stocks list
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
      loadStocks(),
      loadMirrors(),
      wallet ? loadScoreboard(wallet, trades) : Promise.resolve(),
    ]);
  }, [loadTreasury, loadUniverse, loadStocks, loadMirrors, loadScoreboard, wallet, trades]);

  // Initial load + 30s background sync for home-screen widget
  useEffect(() => {
    loadTreasury();
    loadUniverse(false);
    loadStocks();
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

    AsyncStorage.getItem(QUICK_SCAN_BAR_KEY)
      .then((v) => {
        const enabled = v !== '0';
        setQuickScanBar(enabled);
        if (enabled) {
          NativeModules.RayWidget?.showQuickScanNotification?.();
        }
      })
      .catch(() => {});

    AsyncStorage.getItem(FLOATING_BUBBLE_KEY)
      .then(async (v) => {
        if (v === '1') {
          const canDraw = await NativeModules.RayWidget?.canDrawOverlays?.();
          if (canDraw) {
            setFloatingBubble(true);
            NativeModules.RayWidget?.showFloatingBubble?.();
          }
        }
      })
      .catch(() => {});

    const timer = setInterval(() => {
      loadUniverse(false);
    }, 30_000);

    return () => clearInterval(timer);
  }, [loadTreasury, loadUniverse, loadMirrors]);

  // Zero-friction auto copy detection when app returns to foreground
  const inspectClipboard = useCallback(async () => {
    if (raySharedText || showSplash || overlayVisible) return;
    try {
      const raw = await readClipboardWithFocusRetry();
      if (!raw || raw === lastSeenClipRef.current || raw === wallet) return;
      const candidate = detectClipboardCandidate(raw);
      if (candidate) {
        lastSeenClipRef.current = raw;
        setDetectedCopy(candidate);
      }
    } catch {
      // Clipboard access optional
    }
  }, [raySharedText, showSplash, overlayVisible, wallet]);

  useEffect(() => {
    if (!showSplash && quickScanBar) {
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
          .then((has) => {
            if (has) {
              NativeModules.RayWidget?.showQuickScanNotification?.();
            } else {
              PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
                .then((res) => {
                  if (res === PermissionsAndroid.RESULTS.GRANTED) {
                    NativeModules.RayWidget?.showQuickScanNotification?.();
                  }
                })
                .catch(() => {});
            }
          })
          .catch(() => {});
      } else {
        NativeModules.RayWidget?.showQuickScanNotification?.();
      }
    }
  }, [showSplash, quickScanBar]);

  const toggleQuickScanBar = useCallback(async (enabled: boolean) => {
    if (enabled && Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      try {
        const res = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        );
        if (res !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert(
            'Notification Permission',
            'Enable notifications in Android Settings so Ray can show the 1-tap Paste to Ray status-bar shortcut.',
          );
          return;
        }
      } catch {
        return;
      }
    }
    setQuickScanBar(enabled);
    await AsyncStorage.setItem(QUICK_SCAN_BAR_KEY, enabled ? '1' : '0').catch(() => {});
    if (enabled) {
      NativeModules.RayWidget?.showQuickScanNotification?.();
    } else {
      NativeModules.RayWidget?.hideQuickScanNotification?.();
    }
  }, []);

  const toggleFloatingBubble = useCallback(async (enabled: boolean) => {
    if (!enabled) {
      setFloatingBubble(false);
      pendingBubbleRef.current = false;
      await AsyncStorage.setItem(FLOATING_BUBBLE_KEY, '0').catch(() => {});
      NativeModules.RayWidget?.hideFloatingBubble?.();
      return;
    }
    try {
      const allowed = await NativeModules.RayWidget?.canDrawOverlays?.();
      if (!allowed) {
        pendingBubbleRef.current = true;
        Alert.alert(
          'Display Over X & Other Apps',
          'Allow Ray to draw a small draggable bubble over X, Telegram & Chrome so you can tap it anytime after copying a coin.',
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => {
                pendingBubbleRef.current = false;
              },
            },
            {
              text: 'Open Settings',
              onPress: () => {
                NativeModules.RayWidget?.requestOverlayPermission?.();
              },
            },
          ],
        );
        return;
      }
      const shown = await NativeModules.RayWidget?.showFloatingBubble?.();
      if (shown) {
        setFloatingBubble(true);
        pendingBubbleRef.current = false;
        await AsyncStorage.setItem(FLOATING_BUBBLE_KEY, '1').catch(() => {});
      }
    } catch {
      Alert.alert('Floating Bubble', 'Unable to enable floating bubble on this device.');
    }
  }, []);

  useEffect(() => {
    if (!showSplash) {
      inspectClipboard();
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        inspectClipboard();
        if (pendingBubbleRef.current) {
          NativeModules.RayWidget?.canDrawOverlays?.()
            .then(async (ok: boolean) => {
              if (ok && pendingBubbleRef.current) {
                pendingBubbleRef.current = false;
                const shown = await NativeModules.RayWidget?.showFloatingBubble?.();
                if (shown) {
                  setFloatingBubble(true);
                  await AsyncStorage.setItem(FLOATING_BUBBLE_KEY, '1').catch(() => {});
                }
              }
            })
            .catch(() => {});
        }
      }
    });
    return () => sub.remove();
  }, [inspectClipboard, showSplash]);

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

  // Refresh scoreboard when switching to You vs Ray tab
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
          await clearWalletAuthToken();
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
      const trimmed = (text || '').trim();
      setDetectedCopy(null);
      setInput(trimmed);
      setResult(null);
      setTradeStep(null);
      setOverlayVisible(true);
      if (!isValidScanInput(trimmed)) {
        Alert.alert('Enter a coin', 'Paste a Solana contract address, post link, or token name.');
        setOverlayVisible(false);
        return;
      }
      try {
        setBusy(true);
        const checked = await api.check(trimmed, rules);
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
        Alert.alert('Clipboard empty', 'Copy a Solana contract, token name, or link first.');
        return;
      }
      lastSeenClipRef.current = text.trim();
      await scan(text);
    } catch (e) {
      Alert.alert('Clipboard', e instanceof Error ? e.message : String(e));
    }
  }, [scan]);

  // Deep links & external Android overlay intents (PROCESS_TEXT / ACTION_SEND / QS Tile / ray://)
  useEffect(() => {
    const handleUrl = async (url: string | null) => {
      if (!url) return;
      if (url.startsWith('ray://scan-clipboard')) {
        const text = await readClipboardWithFocusRetry();
        await scan(text);
      } else if (url.startsWith('ray://check')) {
        const text = decodeURIComponent(url.split('text=')[1] || '');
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
      readClipboardWithFocusRetry()
        .then((text) => scan(text))
        .catch(() => {});
    } else {
      scan(raySharedText);
    }
  }, [raySharedText, scan]);

  const closeOverlay = useCallback(() => {
    setOverlayVisible(false);
    setTradeStep(null);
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
      const txUrl = sig ? `https://explorer.solana.com/tx/${sig}?cluster=devnet` : '';
      Alert.alert(
        '0.20 Devnet SOL Sent',
        txUrl ? `Real Devnet SOL landed in your wallet.\n\n${txUrl}` : 'Real Devnet SOL landed in your wallet.',
        [
          ...(sig ? [{ text: 'View on Explorer', onPress: () => openExplorerTx(sig) }] : []),
          { text: 'Done' },
        ],
      );
    } catch (e) {
      Alert.alert('Devnet Faucet', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [ensureWallet, treasury, loadTreasury]);

  const executeTrade = useCallback(
    async (
      target: 'counter' | 'scanned',
      solAmount: number,
      decision: 'follow' | 'override',
    ) => {
      try {
        setBusy(true);
        setTradeStep('Linking Devnet wallet via Mobile Wallet Adapter…');
        const activeWallet = await ensureWallet();

        if (treasury && Number(treasury.balance_sol) < 0.01) {
          throw new Error('Treasury empty — refill pending.');
        }
        const address =
          target === 'counter'
            ? result?.counter_pick?.address || ''
            : result?.token?.address || extractSolanaAddress(input) || '';
        if (!address) {
          throw new Error('No quoted token address is available for this trade.');
        }

        setTradeStep('Deploying Devnet SPL contract & fetching live CoinGecko quote…');
        const recommendedAddress =
          decision === 'override' ? result?.counter_pick?.address || null : null;
        const built = await api.trade(
          activeWallet,
          address,
          solAmount,
          decision,
          recommendedAddress,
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
            side: decision === 'follow' ? 'Ray' : 'You',
            sol_amount: solAmount,
          },
          ...trades,
        ];
        setTrades(nextTrades);
        await AsyncStorage.setItem(TRADES_STORAGE_KEY, JSON.stringify(nextTrades));

        setTradeStep('Confirming tokens in your Devnet wallet…');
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

        const txUrl = `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
        setTradeStep(null);
        Alert.alert(
          'Devnet Token Minted',
          `${built.symbol || 'Token'} (${solAmount} SOL) is now in your Devnet wallet.\n\n${txUrl}`,
          [
            { text: 'View on Explorer', onPress: () => openExplorerTx(sig) },
            { text: 'Done', onPress: closeOverlay },
          ],
        );
      } catch (e) {
        setTradeStep(null);
        Alert.alert('Trade Execution', e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [
      ensureWallet,
      treasury,
      result,
      input,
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
          onBuySafe={(amt) => executeTrade('scanned', amt, 'follow')}
          onFollowRay={(amt) => executeTrade('counter', amt, 'follow')}
          onOverrideRay={(amt) => executeTrade('scanned', amt, 'override')}
          onClaimFaucet={claimFaucet}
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
              stocks={stocks}
              input={input}
              onChangeInput={setInput}
              onScan={scan}
              onPasteAndScan={pasteAndScan}
              onOpenCamera={() => setCameraOpen(true)}
              onClaimFaucet={claimFaucet}
              onConnectWallet={handleWalletPress}
              onOpenContracts={() => {
                setScoreSegment('contracts');
                setTab('score');
              }}
              lastClaimSig={lastClaimSig}
              onOpenExplorer={openExplorerTx}
              onCopyUrl={handleCopyAddress}
              busy={busy}
              onRefreshAll={refreshAll}
              onAddWidget={handleAddWidget}
              floatingBubble={floatingBubble}
              onToggleFloatingBubble={toggleFloatingBubble}
            />
          )}

          {tab === 'score' && (
            <ScoreboardScreen
              wallet={wallet}
              board={board}
              trades={trades}
              loading={boardLoading}
              segment={scoreSegment}
              onChangeSegment={setScoreSegment}
              mirrors={mirrors}
              mirrorsLoading={mirrorsLoading}
              onRefreshMirrors={loadMirrors}
              onResolveAndDeploy={handleResolveAndDeployMirror}
              onScanAndMint={(addr) => scan(addr)}
              onCopyAddress={handleCopyAddress}
              onOpenExplorerUrl={openExplorerUrl}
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
              wallet={wallet}
              quickScanBar={quickScanBar}
              onToggleQuickScanBar={toggleQuickScanBar}
              floatingBubble={floatingBubble}
              onToggleFloatingBubble={toggleFloatingBubble}
              onUpdate={update}
              onConnectWallet={handleWalletPress}
              onAddWidget={handleAddWidget}
            />
          )}
        </View>

        <FloatingGlassDock activeTab={tab} onSelect={setTab} />

        {!showSplash && !overlayVisible ? (
          <PasteToRayBanner
            candidate={detectedCopy}
            onPasteToRay={(raw) => scan(raw)}
            onDismiss={() => setDetectedCopy(null)}
          />
        ) : null}

        {overlayVisible && (
          <View style={StyleSheet.absoluteFill}>
            <OverlaySheet
              result={result}
              busy={busy}
              tradeStep={tradeStep}
              tradeSizeSol={rules.trade_size_sol}
              wallet={wallet}
              onBuySafe={(amt) => executeTrade('scanned', amt, 'follow')}
              onFollowRay={(amt) => executeTrade('counter', amt, 'follow')}
              onOverrideRay={(amt) => executeTrade('scanned', amt, 'override')}
              onClaimFaucet={claimFaucet}
              onClose={closeOverlay}
              onCopyAddress={handleCopyAddress}
              onOpenExplorerUrl={openExplorerUrl}
            />
          </View>
        )}

        <CameraScannerModal
          visible={cameraOpen}
          onClose={() => setCameraOpen(false)}
          onDetected={(detectedQuery) => {
            setCameraOpen(false);
            scan(detectedQuery);
          }}
        />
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
