import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  NativeModules,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { extractCameraPayload, extractOcrCandidates } from '../../services/address';
import { useGlassTheme } from '../../theme/glassTheme';
import { GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';

export interface CameraScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onDetected: (query: string) => void;
}

export function CameraScannerModal({
  visible,
  onClose,
  onDetected,
}: CameraScannerModalProps) {
  const { theme } = useGlassTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [autoOcr, setAutoOcr] = useState(true);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Auto-scanning QR & printed contracts…');
  const [lastOcrSnippet, setLastOcrSnippet] = useState('');
  const [candidates, setCandidates] = useState<Array<{ query: string; label: string }>>([]);
  const [reduceMotion, setReduceMotion] = useState(false);

  const cameraRef = useRef<CameraView | null>(null);
  const scanLockRef = useRef(false);
  const ocrBusyRef = useRef(false);
  const laserAnim = useRef(new Animated.Value(-1)).current;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
    });
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      scanLockRef.current = false;
      ocrBusyRef.current = false;
      setTorch(false);
      setOcrBusy(false);
      setLastOcrSnippet('');
      setCandidates([]);
      setStatusMsg('Auto-scanning QR & printed contracts…');
      return;
    }

    if (permission && !permission.granted && permission.canAskAgain) {
      requestPermission().catch(() => {});
    }
  }, [visible, permission, requestPermission]);

  useEffect(() => {
    if (!visible || reduceMotion) {
      laserAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: 1,
          duration: 1450,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(laserAnim, {
          toValue: -1,
          duration: 1450,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, reduceMotion, laserAnim]);

  const handleSuccess = useCallback(
    (query: string) => {
      if (scanLockRef.current) return;
      scanLockRef.current = true;
      Vibration.vibrate(30);
      onDetected(query);
    },
    [onDetected],
  );

  const handleBarcodeScanned = useCallback(
    (event: BarcodeScanningResult) => {
      if (!visible || scanLockRef.current || !event?.data) return;
      const payload = extractCameraPayload(event.data);
      if (payload) {
        setStatusMsg(`QR detected: ${payload.label}`);
        handleSuccess(payload.raw);
      } else if (event.data.trim().length >= 2) {
        setStatusMsg('QR read — scanning with Ray…');
        handleSuccess(event.data.trim());
      }
    },
    [visible, handleSuccess],
  );

  const runOcrCapture = useCallback(
    async (silentIfEmpty = false) => {
      if (!visible || scanLockRef.current || ocrBusyRef.current || !cameraRef.current) return;
      const recognizer = NativeModules.RayWidget?.recognizeTextFromImage;
      if (!recognizer) {
        setStatusMsg('On-device text OCR requires the Android build.');
        return;
      }
      ocrBusyRef.current = true;
      setOcrBusy(true);
      if (!silentIfEmpty) {
        setStatusMsg('Reading printed contract address…');
      }
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.85,
          exif: true,
          shutterSound: false,
        });
        if (!photo?.uri || !visible || scanLockRef.current) return;
        const text: string = await recognizer(photo.uri);
        if (!text || !text.trim()) {
          setLastOcrSnippet('');
          if (!silentIfEmpty) {
            setCandidates([]);
            setStatusMsg('No text spotted — move closer or toggle torch');
          }
          return;
        }

        const compact = text.replace(/\s+/g, ' ').trim();
        setLastOcrSnippet(compact.slice(0, 56));

        const direct = extractCameraPayload(text);
        if (direct && (direct.kind === 'address' || direct.kind === 'link')) {
          setStatusMsg(`Contract detected: ${direct.label}`);
          handleSuccess(direct.raw);
          return;
        }

        const chips = extractOcrCandidates(text);
        setCandidates(chips);
        if (chips.length > 0) {
          setStatusMsg('Tap a detected token below to X-Ray & Buy');
        } else if (!silentIfEmpty) {
          setStatusMsg('Reading screen text — hold steady over the full CA');
        }
      } catch (err) {
        if (!silentIfEmpty) {
          const msg = err instanceof Error ? err.message : 'Unable to capture frame';
          setStatusMsg(`OCR error: ${msg.slice(0, 60)}`);
        }
      } finally {
        ocrBusyRef.current = false;
        setOcrBusy(false);
      }
    },
    [visible, handleSuccess],
  );

  useEffect(() => {
    if (!visible || !autoOcr || !permission?.granted) return;
    const initial = setTimeout(() => {
      runOcrCapture(true);
    }, 900);
    const timer = setInterval(() => {
      runOcrCapture(true);
    }, 1800);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [visible, autoOcr, permission?.granted, runOcrCapture]);

  const laserTranslateY = laserAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: [-72, 72],
  });

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {!permission ? (
          <View style={[styles.permissionCenter, { backgroundColor: theme.canvas }]}>
            <ActivityIndicator size="large" color={theme.ink} />
          </View>
        ) : !permission.granted ? (
          <View style={[styles.permissionCenter, { backgroundColor: theme.canvas }]}>
            <GlassCard strong radius={30} padding={22} style={styles.permCard}>
              <View style={styles.permIconWrap}>
                <Ionicons name="camera-outline" size={30} color={theme.accentAzure} />
              </View>
              <Text style={[styles.permTitle, { color: theme.ink }]}>Camera Access Needed</Text>
              <Text style={[styles.permBody, { color: theme.inkMuted }]}>
                Allow camera access so Ray can scan QR codes and read printed Solana contract addresses on screen or paper.
              </Text>
              <View style={styles.permActions}>
                <GlassButton
                  title="Enable Camera"
                  onPress={() => requestPermission().catch(() => {})}
                  variant="primary"
                  icon="camera-outline"
                />
                <GlassButton
                  title="Cancel"
                  onPress={onClose}
                  variant="ghost"
                  compact
                />
              </View>
            </GlassCard>
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleBarcodeScanned}
            />

            {/* Translucent Liquid Glass HUD */}
            <SafeAreaView style={styles.hudSafe}>
              {/* Top Controls */}
              <View style={styles.topBar}>
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel="Close camera scanner"
                  style={({ pressed }) => [
                    styles.roundHudBtn,
                    pressed && { opacity: 0.78, transform: [{ scale: 0.94 }] },
                  ]}
                >
                  <Ionicons name="close" size={22} color="#FFFFFF" />
                </Pressable>

                <View style={styles.hudTitlePill}>
                  <View style={[styles.hudDot, { backgroundColor: '#34D399' }]} />
                  <Text style={styles.hudTitleText}>QR + Text X-Ray</Text>
                </View>

                <Pressable
                  onPress={() => setTorch((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel="Toggle camera flashlight"
                  accessibilityState={{ selected: torch }}
                  style={({ pressed }) => [
                    styles.roundHudBtn,
                    torch && styles.roundHudBtnActive,
                    pressed && { opacity: 0.78, transform: [{ scale: 0.94 }] },
                  ]}
                >
                  <Ionicons name={torch ? 'flash' : 'flash-outline'} size={20} color="#FFFFFF" />
                </Pressable>
              </View>

              {/* Center Optical Viewfinder Reticle */}
              <View style={styles.reticleStage} pointerEvents="none">
                <View style={styles.reticleBox}>
                  <View style={[styles.corner, styles.cornerTL]} />
                  <View style={[styles.corner, styles.cornerTR]} />
                  <View style={[styles.corner, styles.cornerBL]} />
                  <View style={[styles.corner, styles.cornerBR]} />

                  <Animated.View
                    style={[
                      styles.laserBar,
                      { transform: [{ translateY: laserTranslateY }] },
                    ]}
                  >
                    <LinearGradient
                      colors={['rgba(52,211,153,0)', 'rgba(56,189,248,0.85)', 'rgba(52,211,153,0)']}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={styles.laserGradient}
                    />
                  </Animated.View>
                </View>

                <View style={styles.statusPill}>
                  <Text numberOfLines={2} style={styles.statusText}>
                    {statusMsg}
                  </Text>
                  {lastOcrSnippet ? (
                    <Text numberOfLines={1} style={styles.ocrPreviewText}>
                      Seen: {lastOcrSnippet}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Bottom OCR Action Dock */}
              <View style={styles.bottomZone}>
                {candidates.length > 0 ? (
                  <View style={styles.chipsWrap}>
                    {candidates.map((c) => (
                      <Pressable
                        key={c.query}
                        onPress={() => handleSuccess(c.query)}
                        accessibilityRole="button"
                        accessibilityLabel={`Scan detected ${c.label}`}
                        style={({ pressed }) => [
                          styles.candidateChip,
                          pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] },
                        ]}
                      >
                        <Ionicons name="sparkles" size={14} color="#6EE7B7" />
                        <Text style={styles.candidateText}>{c.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <View style={styles.dockShell}>
                  <BlurView intensity={65} tint="dark" style={styles.dockBlur}>
                    <Pressable
                      onPress={() => runOcrCapture(false)}
                      disabled={ocrBusy}
                      accessibilityRole="button"
                      accessibilityLabel="Read printed contract address using OCR"
                      style={({ pressed }) => [
                        styles.ocrPrimaryBtn,
                        { opacity: ocrBusy ? 0.65 : pressed ? 0.85 : 1 },
                      ]}
                    >
                      {ocrBusy ? (
                        <ActivityIndicator size="small" color="#0B1220" />
                      ) : (
                        <Ionicons name="text-outline" size={18} color="#0B1220" />
                      )}
                      <Text style={styles.ocrPrimaryText}>
                        {ocrBusy ? 'Reading…' : 'Read Text (OCR)'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setAutoOcr((v) => !v)}
                      accessibilityRole="switch"
                      accessibilityLabel="Toggle live auto text OCR"
                      accessibilityState={{ checked: autoOcr }}
                      style={({ pressed }) => [
                        styles.autoPill,
                        autoOcr && styles.autoPillActive,
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      <Ionicons
                        name={autoOcr ? 'radio-button-on' : 'radio-button-off'}
                        size={15}
                        color={autoOcr ? '#6EE7B7' : '#E2E8F0'}
                      />
                      <Text style={[styles.autoText, autoOcr && styles.autoTextActive]}>
                        Auto
                      </Text>
                    </Pressable>
                  </BlurView>
                </View>
              </View>
            </SafeAreaView>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050814',
  },
  permissionCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  permCard: {
    width: '100%',
    maxWidth: 360,
  },
  permIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(56,189,248,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  permTitle: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 6,
  },
  permBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 18,
  },
  permActions: {
    gap: 10,
  },
  cameraWrap: {
    flex: 1,
  },
  hudSafe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 40 : 12,
    paddingBottom: 24,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  roundHudBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(9, 17, 36, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundHudBtnActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.45)',
    borderColor: '#7DD3FC',
  },
  hudTitlePill: {
    minHeight: 40,
    borderRadius: 999,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(9, 17, 36, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  hudDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  hudTitleText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  reticleStage: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  reticleBox: {
    width: 244,
    height: 196,
    justifyContent: 'center',
    alignItems: 'center',
  },
  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#FFFFFF',
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 14,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 14,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 14,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 14,
  },
  laserBar: {
    width: '92%',
    height: 3,
  },
  laserGradient: {
    width: '100%',
    height: '100%',
  },
  statusPill: {
    maxWidth: '90%',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: 'rgba(9, 17, 36, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  statusText: {
    color: '#F8FAFC',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  ocrPreviewText: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 3,
  },
  bottomZone: {
    gap: 12,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  candidateChip: {
    minHeight: 44,
    borderRadius: 999,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(9, 17, 36, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(110, 231, 183, 0.65)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  candidateText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  dockShell: {
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  dockBlur: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 7,
  },
  ocrPrimaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  ocrPrimaryText: {
    color: '#0B1220',
    fontSize: 14,
    fontWeight: '800',
  },
  autoPill: {
    minHeight: 48,
    minWidth: 88,
    borderRadius: 999,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  autoPillActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.28)',
    borderColor: 'rgba(110, 231, 183, 0.7)',
  },
  autoText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  autoTextActive: {
    color: '#6EE7B7',
  },
});
