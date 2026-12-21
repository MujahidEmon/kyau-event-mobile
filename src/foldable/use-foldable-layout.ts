import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import {
  addNativeFoldListener,
  getNativeFoldState,
  isNativeFoldableAvailable,
  type FoldState,
} from '../../modules/foldable';

export type WindowSizeClass = 'compact' | 'medium' | 'expanded';
export type HingeOrientation = 'VERTICAL' | 'HORIZONTAL' | 'NONE';

export interface FoldableLayout {
  width: number;
  height: number;
  isLandscape: boolean;
  sizeClass: WindowSizeClass;
  /** Cover display / phone-portrait: bottom tab bar. */
  isCompact: boolean;
  /** Foldable unfolded / tablet: navigation rail instead of bottom tabs. */
  useRail: boolean;
  /** Wide inner display / tablet landscape: master-detail two-pane layouts. */
  isTwoPane: boolean;
  /** Flex-mode friendly (inner display or hinge detected). */
  supportsFlexLayout: boolean;
  /** True when the native Jetpack WindowManager module is built in. */
  nativeFoldSupport: boolean;
  /** Raw hinge/posture state from the native module (null in Expo Go). */
  foldState: FoldState | null;
  hasHinge: boolean;
  /** Device is half-opened around its hinge (flex posture). */
  flexMode: boolean;
  hingeOrientation: HingeOrientation;
  /** Hinge position as a 0–1 fraction of the window (null when unknown). */
  hingeRatio: number | null;
}

/**
 * Window size-class hook for foldable adaptation. Uses Android Jetpack
 * WindowManager posture state from the local FoldableModule when available
 * (development/production builds) and gracefully falls back to window
 * dimensions in Expo Go or on non-foldable devices.
 */
export function useFoldableLayout(): FoldableLayout {
  const { width, height } = useWindowDimensions();
  const [foldState, setFoldState] = useState<FoldState | null>(null);
  const nativeAvailable = isNativeFoldableAvailable();

  useEffect(() => {
    if (!nativeAvailable) return;
    const timer = setTimeout(() => {
      const initial = getNativeFoldState();
      if (initial) setFoldState(initial);
    }, 0);
    const subscription = addNativeFoldListener((next) => setFoldState(next));
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [nativeAvailable]);

  const hasHinge = Boolean(foldState?.hasHinge);
  const hingeOrientation: HingeOrientation = foldState?.orientation ?? 'NONE';
  const flexMode = hasHinge && foldState?.foldState === 'HALF_OPENED';

  const isLandscape = width > height;
  const sizeClass: WindowSizeClass =
    width >= 840 || (hasHinge && hingeOrientation === 'VERTICAL' && width >= 600)
      ? 'expanded'
      : width >= 600
        ? 'medium'
        : 'compact';
  const isCompact = sizeClass === 'compact';
  const useRail = width >= 600 || (hasHinge && width >= 540);
  const isTwoPane =
    width >= 760 || (hasHinge && hingeOrientation === 'VERTICAL' && width >= 600);

  return {
    width,
    height,
    isLandscape,
    sizeClass,
    isCompact,
    useRail,
    isTwoPane,
    supportsFlexLayout: width >= 600 || hasHinge,
    nativeFoldSupport: nativeAvailable,
    foldState,
    hasHinge,
    flexMode,
    hingeOrientation,
    hingeRatio: foldState?.hingeRatio ?? null,
  };
}
