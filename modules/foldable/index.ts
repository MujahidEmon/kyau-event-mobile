import { requireOptionalNativeModule } from 'expo';

export interface FoldState {
  supported: boolean;
  hasHinge: boolean;
  folded: boolean;
  foldState: 'FLAT' | 'HALF_OPENED' | 'NONE';
  orientation: 'VERTICAL' | 'HORIZONTAL' | 'NONE';
  occlusion: 'FULL' | 'NONE';
  separating: boolean;
  hingeBounds: { left: number; top: number; right: number; bottom: number } | null;
  hingeRatio: number | null;
  windowBounds: { width: number; height: number } | null;
}

interface FoldableNativeModule {
  getFoldState(): FoldState;
  addListener(
    eventName: 'onFoldChanged',
    listener: (state: FoldState) => void,
  ): { remove(): void };
}

const NativeFoldable = requireOptionalNativeModule<FoldableNativeModule>('FoldableModule');

export function isNativeFoldableAvailable(): boolean {
  return Boolean(NativeFoldable);
}

export function getNativeFoldState(): FoldState | null {
  if (!NativeFoldable) return null;
  try {
    return NativeFoldable.getFoldState();
  } catch {
    return null;
  }
}

export function addNativeFoldListener(
  listener: (state: FoldState) => void,
): { remove(): void } {
  if (!NativeFoldable) return { remove() {} };
  try {
    return NativeFoldable.addListener('onFoldChanged', listener);
  } catch {
    return { remove() {} };
  }
}
