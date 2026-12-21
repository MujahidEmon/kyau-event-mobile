import { useWindowDimensions } from 'react-native';

export type WindowSizeClass = 'compact' | 'medium' | 'expanded';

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
  /** Flex-mode friendly (inner display in portrait or landscape). */
  supportsFlexLayout: boolean;
}

/**
 * Window size-class hook for foldable adaptation. React Native reports the
 * current window bounds and updates them when a foldable is folded/unfolded or
 * rotated, so layouts switch between cover (compact), unfolded rail and
 * two-pane master/detail automatically.
 *
 * Breakpoints follow Android window size classes:
 *   compact  < 600dp
 *   medium   600–839dp
 *   expanded >= 840dp
 */
export function useFoldableLayout(): FoldableLayout {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const sizeClass: WindowSizeClass = width >= 840 ? 'expanded' : width >= 600 ? 'medium' : 'compact';
  const isCompact = sizeClass === 'compact';
  const useRail = width >= 600;
  const isTwoPane = width >= 760;

  return {
    width,
    height,
    isLandscape,
    sizeClass,
    isCompact,
    useRail,
    isTwoPane,
    supportsFlexLayout: width >= 600,
  };
}
