import type { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export const NOTIFICATION_TYPE_STYLE: Record<
  string,
  { icon: IconName; bg: string; ink: string }
> = {
  PAYMENT_STATUS: { icon: 'card-outline', bg: colors.brandWash, ink: colors.brandStrong },
  REGISTRATION_STATUS: {
    icon: 'checkmark-circle-outline',
    bg: colors.brandWash,
    ink: colors.brandStrong,
  },
  EVENT_ANNOUNCEMENT: {
    icon: 'megaphone-outline',
    bg: colors.accentWash,
    ink: colors.accentStrong,
  },
  EVENT_UPDATE: { icon: 'calendar-outline', bg: colors.infoWash, ink: colors.infoInk },
  EVENT_APPROVAL_REQUEST: {
    icon: 'shield-checkmark-outline',
    bg: colors.accentWash,
    ink: colors.accentStrong,
  },
  EVENT_APPROVAL_DECISION: {
    icon: 'shield-checkmark-outline',
    bg: colors.brandWash,
    ink: colors.brandStrong,
  },
  CERTIFICATE_ISSUED: { icon: 'ribbon-outline', bg: colors.accentWash, ink: colors.accentStrong },
  EVENT_ASSIGNMENT: { icon: 'people-outline', bg: colors.infoWash, ink: colors.infoInk },
};

export const FALLBACK_NOTIFICATION_STYLE = {
  icon: 'notifications-outline' as IconName,
  bg: colors.surface3,
  ink: colors.ink2,
};
