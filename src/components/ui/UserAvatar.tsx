import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { MediaImage } from '@/components/ui/MediaImage';
import { initials } from '@/lib/format';
import { fonts } from '@/theme';

export function UserAvatar({
  fullName,
  mediaId,
  textStyle,
}: {
  fullName?: string | null;
  mediaId?: string | null;
  textStyle?: StyleProp<TextStyle>;
}) {
  return (
    <MediaImage
      mediaId={mediaId}
      fallback={<Text style={textStyle ?? styles.text}>{initials(fullName)}</Text>}
    />
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
