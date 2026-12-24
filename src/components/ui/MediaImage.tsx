import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp } from 'react-native';
import { Image, type ImageStyle } from 'expo-image';
import { mediaSource, renewMediaSource } from '@/api/client';

/** Files already shown once, so a cached photo never flashes its fallback. */
const shownIds = new Set<string>();

/**
 * A private image from the API. It is downloaded and decoded natively and kept
 * in the device cache, so it appears at once the next time.
 */
export function MediaImage({
  mediaId,
  style,
  fallback = null,
}: {
  mediaId?: string | null;
  style?: StyleProp<ImageStyle>;
  fallback?: ReactNode;
}) {
  if (!mediaId) return <>{fallback}</>;
  return <CachedImage key={mediaId} mediaId={mediaId} style={style} fallback={fallback} />;
}

function CachedImage({
  mediaId,
  style,
  fallback,
}: {
  mediaId: string;
  style?: StyleProp<ImageStyle>;
  fallback: ReactNode;
}) {
  const [source, setSource] = useState(() => mediaSource(mediaId));
  const [retried, setRetried] = useState(false);
  const [state, setState] = useState<'loading' | 'shown' | 'failed'>(() =>
    shownIds.has(mediaId) ? 'shown' : 'loading',
  );

  const onError = async () => {
    setState('loading');
    // The sign-in token may have expired since the last request; renew it once.
    const next = retried ? null : await renewMediaSource(mediaId);
    if (next) {
      setSource(next);
      setRetried(true);
    } else {
      setState('failed');
    }
  };

  return (
    <>
      {state === 'shown' ? null : fallback}
      {state === 'failed' ? null : (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image
            // A new token alone does not make the view load the same address again.
            key={retried ? 'retry' : 'first'}
            source={source}
            style={[styles.image, style]}
            contentFit="cover"
            cachePolicy="memory-disk"
            onLoad={() => {
              shownIds.add(mediaId);
              setState('shown');
            }}
            onError={() => void onError()}
          />
        </View>
      )}
    </>
  );
}

/** Private photos must not stay on the device after signing out. */
export async function clearMediaCache(): Promise<void> {
  shownIds.clear();
  await Promise.allSettled([Image.clearMemoryCache(), Image.clearDiskCache()]);
}

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
});
