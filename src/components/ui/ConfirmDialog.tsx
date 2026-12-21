import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { GlassModal } from './GlassModal';
import { colors, fonts, glass, spacing } from '@/theme';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [snapshot, setSnapshot] = useState<ConfirmOptions | null>(null);
  const resolveRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>(
    (options) =>
      new Promise<boolean>((resolve) => {
        if (resolveRef.current) resolveRef.current(false);
        resolveRef.current = resolve;
        setSnapshot(options);
        setVisible(true);
      }),
    [],
  );

  const settle = useCallback((value: boolean) => {
    setVisible(false);
    const resolve = resolveRef.current;
    resolveRef.current = null;
    resolve?.(value);
  }, []);

  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <GlassModal visible={visible} onClose={() => settle(false)} variant="center">
        {snapshot ? (
          <>
            <View
              style={[
                styles.iconWrap,
                snapshot.danger ? styles.iconDanger : styles.iconBrand,
              ]}
            >
              <Ionicons
                name={snapshot.icon ?? (snapshot.danger ? 'alert-circle-outline' : 'help-circle-outline')}
                size={25}
                color={snapshot.danger ? colors.badInk : colors.brandStrong}
              />
            </View>
            <View style={styles.copy}>
              <Text style={styles.title}>{snapshot.title}</Text>
              {snapshot.message ? <Text style={styles.message}>{snapshot.message}</Text> : null}
            </View>
            <View style={styles.actions}>
              <Button
                label={snapshot.cancelLabel ?? 'Cancel'}
                variant="secondary"
                onPress={() => settle(false)}
                style={styles.action}
              />
              <Button
                label={snapshot.confirmLabel ?? 'Confirm'}
                variant={snapshot.danger ? 'danger' : 'primary'}
                onPress={() => settle(true)}
                style={styles.action}
              />
            </View>
          </>
        ) : null}
      </GlassModal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error('useConfirm must be used within ConfirmProvider');
  return context;
}

const styles = StyleSheet.create({
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: glass.border,
  },
  iconBrand: { backgroundColor: glass.brandTint, borderColor: glass.brandBorder },
  iconDanger: { backgroundColor: 'rgba(175,52,32,0.12)', borderColor: 'rgba(175,52,32,0.18)' },
  copy: { gap: 5 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.ink,
  },
  message: { fontSize: 12.5, lineHeight: 19, color: colors.ink3 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  action: { flex: 1 },
});
