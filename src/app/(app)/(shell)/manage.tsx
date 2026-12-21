import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { EmptyState } from '@/components/ui/States';
import { colors, fonts, radii, spacing } from '@/theme';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';

interface ManageSection {
  key: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  anyPermissions: string[];
  route: string;
}

const SECTIONS: ManageSection[] = [
  {
    key: 'events',
    title: 'Event management',
    description: 'Create, edit, submit, publish and manage event lifecycle.',
    icon: 'calendar-outline',
    anyPermissions: [
      'event:create',
      'event:update',
      'event:read_dept',
      'event:read_any',
      'event:read_assigned',
    ],
    route: '/manage/events',
  },
  {
    key: 'approvals',
    title: 'Approvals',
    description: 'HOD stage-1 and Super Admin final event approvals.',
    icon: 'checkmark-done-outline',
    anyPermissions: ['event:approve', 'event:hod_approve'],
    route: '/manage/approvals',
  },
  {
    key: 'registrations',
    title: 'Registrations',
    description: 'Review participants, approve or reject, inspect answers.',
    icon: 'people-outline',
    anyPermissions: [
      'registration:read_dept',
      'registration:read_assigned',
      'registration:approve',
    ],
    route: '/manage/registrations',
  },
  {
    key: 'payments',
    title: 'Payments',
    description: 'Verify manual payments, preview proof and send tickets.',
    icon: 'card-outline',
    anyPermissions: [
      'payment:read_assigned',
      'payment:configure',
      'payment:verify',
      'payment:reject',
    ],
    route: '/manage/payments',
  },
  {
    key: 'checkin',
    title: 'Check-in scanner',
    description: 'Scan QR tickets, manual tokens and attendance roster.',
    icon: 'scan-outline',
    anyPermissions: ['attendance:checkin', 'attendance:manual_checkin'],
    route: '/manage/checkin',
  },
  {
    key: 'reports',
    title: 'Reports',
    description: 'Event, department and institution summaries with CSV export.',
    icon: 'bar-chart-outline',
    anyPermissions: ['report:read_assigned', 'report:read_dept', 'report:read_any'],
    route: '/manage/reports',
  },
  {
    key: 'certificates',
    title: 'Certificates',
    description: 'Configure, issue, revoke and download participation certificates.',
    icon: 'ribbon-outline',
    anyPermissions: ['certificate:issue', 'certificate:revoke', 'event:update'],
    route: '/manage/certificates',
  },
  {
    key: 'committees',
    title: 'Committees & tasks',
    description: 'Your committees, task lists and status updates.',
    icon: 'people-circle-outline',
    anyPermissions: [
      'committee:read_assigned',
      'committee:manage',
      'committee:update_own_task',
    ],
    route: '/committees',
  },
  {
    key: 'venues',
    title: 'Venues & allocations',
    description: 'Request rooms, review allocations and browse venues.',
    icon: 'business-outline',
    anyPermissions: [
      'venue:manage',
      'venue:approve',
      'venue:request',
      'venue:read_allocations',
    ],
    route: '/manage/venues',
  },
  {
    key: 'admin',
    title: 'People & departments',
    description: 'Users, departments and categories.',
    icon: 'person-add-outline',
    anyPermissions: [
      'user:read_dept',
      'user:read_any',
      'user:create',
      'user:update',
      'user:deactivate',
      'department:read',
      'department:create',
      'department:update',
      'department:deactivate',
      'category:update',
      'category:create',
      'category:deactivate',
    ],
    route: '/manage/admin',
  },
];

export default function ManageScreen() {
  const { canAny } = useAuth();
  const router = useRouter();
  const { isTwoPane: isExpanded } = useFoldableLayout();
  const visibleSections = SECTIONS.filter((item) => canAny(item.anyPermissions));
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected =
    visibleSections.find((item) => item.key === selectedKey) ?? visibleSections[0] ?? null;

  const openSection = (item: ManageSection) => {
    router.push(item.route as never);
  };

  return (
    <Screen withTabBar>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Manage</Text>
        <Text style={styles.pageSub}>
          {visibleSections.length} work area{visibleSections.length === 1 ? '' : 's'} available for
          your role
        </Text>
      </View>

      {visibleSections.length === 0 ? (
        <Card>
          <EmptyState
            icon="briefcase-outline"
            title="No management areas"
            message="Your account has participant permissions only. Use the home and tickets tabs."
          />
        </Card>
      ) : isExpanded ? (
        <View style={styles.twoPane}>
          <View style={styles.paneList}>
            {visibleSections.map((item) => {
              const active = selected?.key === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setSelectedKey(item.key)}
                  accessibilityRole="button"
                  accessibilityLabel={item.title}
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.sectionRow,
                    active && styles.sectionRowActive,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <View style={[styles.sectionIcon, active && styles.sectionIconActive]}>
                    <Ionicons
                      name={item.icon}
                      size={19}
                      color={active ? colors.brandStrong : colors.ink3}
                    />
                  </View>
                  <View style={styles.sectionText}>
                    <Text style={[styles.sectionTitle, active && { color: colors.brandInk }]}>
                      {item.title}
                    </Text>
                    <Text style={styles.sectionDesc} numberOfLines={2}>
                      {item.description}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={colors.ink4} />
                </Pressable>
              );
            })}
          </View>
          <View style={styles.paneDetail}>
            {selected ? (
              <Card style={styles.detailCard}>
                <View style={styles.detailIcon}>
                  <Ionicons name={selected.icon} size={28} color={colors.brandStrong} />
                </View>
                <Text style={styles.detailTitle}>{selected.title}</Text>
                <Text style={styles.detailSub}>{selected.description}</Text>
                <Button
                  label="Open workspace"
                  icon="arrow-forward"
                  fullWidth
                  onPress={() => openSection(selected)}
                />
              </Card>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={styles.grid}>
          {visibleSections.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => openSection(item)}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              style={({ pressed }) => [
                styles.gridCard,
                pressed && { transform: [{ scale: 0.98 }] },
              ]}
            >
              <View style={styles.gridTop}>
                <View style={styles.sectionIcon}>
                  <Ionicons name={item.icon} size={21} color={colors.brandStrong} />
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.ink4} />
              </View>
              <Text style={styles.gridTitle}>{item.title}</Text>
              <Text style={styles.gridDesc} numberOfLines={3}>
                {item.description}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: { gap: 2, paddingLeft: 48 },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  pageSub: { fontSize: 12, color: colors.ink3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  gridCard: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  gridTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gridTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  gridDesc: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3, flexGrow: 1 },

  twoPane: { flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start' },
  paneList: { width: 300, gap: spacing.sm },
  paneDetail: { flex: 1, minWidth: 0 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    shadowColor: colors.ink,
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  sectionRowActive: { backgroundColor: '#EDF8F1' },
  sectionIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandWash,
  },
  sectionIconActive: { backgroundColor: '#D8F0E1' },
  sectionText: { flex: 1, minWidth: 0, gap: 2 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.ink },
  sectionDesc: { fontSize: 11, lineHeight: 15.5, color: colors.ink3 },
  detailCard: { gap: spacing.md, alignItems: 'flex-start' },
  detailIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandWash,
  },
  detailTitle: {
    fontFamily: fonts.bold,
    fontSize: 20,
    fontWeight: '800',
    color: colors.ink,
  },
  detailSub: { fontSize: 12.5, lineHeight: 18, color: colors.ink3 },
});
