import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { glass } from '@/theme';

export const GlassBackdrop = memo(function GlassBackdrop() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root]}>
      <LinearGradient
        colors={[...glass.background]}
        locations={[0, 0.55, 1]}
        start={{ x: 0.08, y: 0 }}
        end={{ x: 0.92, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={['rgba(15,137,67,0.22)', 'rgba(15,137,67,0.04)', 'rgba(15,137,67,0)']}
        start={{ x: 0.85, y: 0 }}
        end={{ x: 0.1, y: 1 }}
        style={[styles.orb, styles.orbTop]}
      />
      <LinearGradient
        colors={['rgba(243,116,44,0.14)', 'rgba(243,116,44,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.orb, styles.orbMid]}
      />
      <LinearGradient
        colors={['rgba(42,93,113,0.14)', 'rgba(42,93,113,0)']}
        start={{ x: 1, y: 1 }}
        end={{ x: 0, y: 0 }}
        style={[styles.orb, styles.orbBottom]}
      />
      <View style={styles.sheen} />
    </View>
  );
});

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  orb: { position: 'absolute', borderRadius: 999 },
  orbTop: { width: 340, height: 340, right: -130, top: -120 },
  orbMid: { width: 260, height: 260, left: -130, top: '34%' },
  orbBottom: { width: 360, height: 360, right: -100, bottom: -170 },
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 220,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
});
