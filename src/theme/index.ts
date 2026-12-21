import { Platform } from 'react-native';

export const colors = {
  canvas: '#E9F2EC',
  canvas2: '#F4F9F6',
  surface: '#FFFFFF',
  surface2: '#F7FAF8',
  surface3: '#EEF5F0',
  ink: '#0D1A12',
  ink2: '#2F4036',
  ink3: '#56665B',
  ink4: '#7E8E83',
  line: '#E4ECE7',
  line2: '#D5E2DA',
  brand: '#0F8943',
  brandStrong: '#0B6C34',
  brandInk: '#083F20',
  brandWash: 'rgba(15, 137, 67, 0.09)',
  brandWashSolid: '#EAF5EF',
  brandBorder: '#CFE5D8',
  brandLine: 'rgba(15, 137, 67, 0.26)',
  accent: '#F3742C',
  accentStrong: '#B94C0D',
  accentWash: 'rgba(243, 116, 44, 0.11)',
  ok: '#0B7A3C',
  okInk: '#085F2D',
  okWash: 'rgba(15, 137, 67, 0.10)',
  warnInk: '#6E4A06',
  warnWash: 'rgba(150, 101, 10, 0.12)',
  badInk: '#872717',
  badWash: 'rgba(175, 52, 32, 0.10)',
  infoInk: '#1E4555',
  infoWash: 'rgba(42, 93, 113, 0.10)',
  infoWashSolid: '#ECF4F8',
  infoBorder: '#D5E5EC',
  white: '#FFFFFF',
  black: '#000000',
} as const;

export const brandGradient = ['#083F20', '#0B6C34', '#0F8943'] as const;
export const headerGradient = ['#042512', '#083F20', '#0B6C34', '#0F8943'] as const;

export const glass = {
  background: ['#F6FBF8', '#E8F4ED', '#F3FAF6'] as const,
  surface: 'rgba(255,255,255,0.62)',
  surfaceStrong: 'rgba(255,255,255,0.78)',
  surfaceSoft: 'rgba(255,255,255,0.42)',
  border: 'rgba(255,255,255,0.88)',
  borderMuted: 'rgba(255,255,255,0.58)',
  brandTint: 'rgba(232,245,238,0.78)',
  brandBorder: 'rgba(207,229,216,0.86)',
  infoTint: 'rgba(234,244,249,0.78)',
  infoBorder: 'rgba(213,229,236,0.88)',
  accentTint: 'rgba(255,243,234,0.80)',
  dark: 'rgba(8,44,24,0.82)',
  darkBorder: 'rgba(255,255,255,0.16)',
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  xxl: 26,
  pill: 999,
} as const;

export const fonts = {
  regular: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }),
  medium: Platform.select({ ios: 'System', android: 'sans-serif-medium', default: 'system-ui' }),
  bold: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }),
} as const;

export const shadows = {
  card: {
    shadowColor: '#0D1A12',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 3,
  },
  floating: {
    shadowColor: '#0D1A12',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.18,
    shadowRadius: 34,
    elevation: 10,
  },
  brandButton: {
    shadowColor: '#083F20',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 5,
  },
} as const;

export const statusTones: Record<string, { bg: string; ink: string }> = {
  ok: { bg: colors.okWash, ink: colors.okInk },
  brand: { bg: colors.brandWash, ink: colors.brandStrong },
  warn: { bg: colors.warnWash, ink: colors.warnInk },
  accent: { bg: colors.accentWash, ink: colors.accentStrong },
  bad: { bg: colors.badWash, ink: colors.badInk },
  info: { bg: colors.infoWash, ink: colors.infoInk },
  quiet: { bg: colors.surface3, ink: colors.ink2 },
};
