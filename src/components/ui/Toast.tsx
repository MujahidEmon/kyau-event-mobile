import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, glass, radii, spacing } from '@/theme';

type ToastTone = 'ok' | 'error' | 'info' | 'warn';

interface ToastContextValue {
  show: (message: string, tone?: ToastTone) => void;
  ok: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  warn: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const toneConfig: Record<ToastTone, { bg: string; ink: string; icon: keyof typeof Ionicons.glyphMap }> = {
  ok: { bg: colors.okWash, ink: colors.okInk, icon: 'checkmark-circle' },
  error: { bg: colors.badWash, ink: colors.badInk, icon: 'alert-circle' },
  info: { bg: colors.infoWash, ink: colors.infoInk, icon: 'information-circle' },
  warn: { bg: colors.accentWash, ink: colors.accentStrong, icon: 'warning' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ message: string; tone: ToastTone; id: number } | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(18));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 14, duration: 180, useNativeDriver: true }),
    ]).start(() => setToast(null));
  }, [opacity, translateY]);

  const show = useCallback(
    (message: string, tone: ToastTone = 'ok') => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setToast({ message, tone, id: Date.now() });
      opacity.setValue(0);
      translateY.setValue(18);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.spring(translateY, {
          toValue: 0,
          damping: 16,
          stiffness: 180,
          mass: 0.8,
          useNativeDriver: true,
        }),
      ]).start();
      timerRef.current = setTimeout(hide, 3200);
    },
    [hide, opacity, translateY],
  );

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      ok: (message) => show(message, 'ok'),
      error: (message) => show(message, 'error'),
      info: (message) => show(message, 'info'),
      warn: (message) => show(message, 'warn'),
    }),
    [show],
  );

  const config = toast ? toneConfig[toast.tone] : null;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && config ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            { bottom: Math.max(insets.bottom, 12) + 92, opacity, transform: [{ translateY }] },
          ]}
        >
          <View style={[styles.iconWrap, { backgroundColor: config.bg }]}>
            <Ionicons name={config.icon} size={17} color={config.ink} />
          </View>
          <Text style={styles.message}>{toast.message}</Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 200,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: glass.border,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.ink,
  },
});
