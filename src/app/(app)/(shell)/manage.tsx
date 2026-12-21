import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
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
  phase: string;
  route?: string;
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
    phase: 'Phase 4B',
    route: '/manage/events',
  },
  {
    key: 'approvals',
    title: 'Approvals',
    description: 'HOD stage-1 and Super Admin final event approvals.',
    icon: 'checkmark-done-outline',
    anyPermissions: ['event:approve', 'event:hod_approve'],
    phase: 'Phase 4',
    route: '/manage/approvals',
  },
  {
    key: 'registrations',
    title: 'Registrations',
    description: 'Review participants, approve or reject, inspect answers.',
    icon: 'people-outline',
    anyPermissions: ['registration:read_dept', 'registration:read_assigned', 'registration:approve'],
    phase: 'Phase 4',
    route: '/manage/registrations',
  },
  {
    key: 'payments',
    title: 'Payments',
    description: 'Verify manual payments, preview proof and send tickets.',
    icon: 'card-outline',
    anyPermissions: ['payment:read_assigned', 'payment:configure', 'payment:verify'],
    phase: 'Phase 4',
    route: '/manage/payments',
  },
  {
    key: 'checkin',
    title: 'Check-in scanner',
    description: 'Scan QR tickets, manual tokens and attendance roster.',
    icon: 'scan-outline',
    anyPermissions: ['attendance:checkin', 'attendance:manual_checkin'],
    phase: 'Phase 4',
    route: '/manage/checkin',
  },
  {
    key: 'reports',
    title: 'Reports',
    description: 'Event, department and institution summaries with CSV export.',
    icon: 'bar-chart-outline',
    anyPermissions: ['report:read_assigned', 'report:read_dept', 'report:read_any'],
    phase: 'Phase 4',
    route: '/manage/reports',
  },
  {
    key: 'certificates',
    title: 'Certificates',
    description: 'Configure, issue, revoke and download participation certificates.',
    icon: 'ribbon-outline',
    anyPermissions: ['certificate:issue', 'certificate:read_self', 'event:update'],
    phase: 'Phase 4B',
    route: '/manage/certificates',
  },
  {
    key: 'committees',
    title: 'Committees & tasks',
    description: 'Your committees, task lists and status updates.',
    icon: 'people-circle-outline',
    anyPermissions: ['committee:read_assigned', 'committee:manage', 'committee:update_own_task'],
    phase: 'Phase 4',
    route: '/committees',
  },
  {
    key: 'venues',
    title: 'Venues & allocations',
    description: 'Request rooms, review allocations and browse venues.',
    icon: 'business-outline',
    anyPermissions: ['venue:manage', 'venue:approve', 'venue:request', 'venue:read'],
    phase: 'Phase 4B',
    route: '/manage/venues',
  },
  {
    key: 'admin',
    title: 'People & departments',
    description: 'Users, departments and categories.',
    icon: 'person-add-outline',
    anyPermissions: [
      'user:read_dept',
      'user:create',
      'department:read',
      'category:update',
      'category:create',
    ],
    phase: 'Phase 4B',
    route: '/manage/admin',
  },
];

export default function ManageScreen() {
  const { canAny } = useAuth();
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { isTwoPane: isExpanded } = useFoldableLayout();

  const visibleSections = SECTIONS.filter((item) => canAny(item.anyPermissions));
  const selected = visibleSections.find((item) => item.key === section) ?? null;

  const openSection = (item: ManageSection) => {
    if (item.route) {
      router.push(item.route as never);
      return;
    }
    router.push(`/manage?section=${item.key}` as never);
  };

  const closeSection = () => {
    router.replace('/manage' as never);
  };

  const DetailPanel = selected ? (
    <Card style={styles.detailCard}>
      <View style={styles.detailTop}>
        <View style={styles.detailIcon}>
          <Ionicons name={selected.icon} size={24} color={colors.brandStrong} />
        </View>
        <View style={styles.detailTitleWrap}>
          <Text style={styles.detailTitle}>{selected.title}</Text>
          <Text style={styles.detailSub}>{selected.description}</Text>
        </View>
      </View>
      <Badge label={`Planned for ${selected.phase}`} tone="info" dot={false} />
      <View style={styles.placeholderBox}>
        <Ionicons name="construct-outline" size={20} color={colors.ink3} />
        <Text style={styles.placeholderText}>
          Navigation, permissions and data layer are wired. This screen will be implemented in{' '}
          {selected.phase} of the mobile plan.
        </Text>
      </View>
      {!isExpanded ? (
        <Pressable onPress={closeSection} style={styles.backLink}>
          <Ionicons name="chevron-back" size={16} color={colors.brandStrong} />
          <Text style={styles.backLinkText}>All management areas</Text>
        </Pressable>
      ) : null}
    </Card>
  ) : null;

  return (
    <Screen>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Manage</Text>
        <Text style={styles.pageSub}>
          {visibleSections.length} work area{visibleSections.length === 1 ? '' : 's'} available for your role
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
                  onPress={() => openSection(item)}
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
            {DetailPanel ?? (
              <Card>
                <EmptyState
                  icon="apps-outline"
                  title="Choose a management area"
                  message="Select a section on the left to preview its workspace."
                />
              </Card>
            )}
          </View>
        </View>
      ) : selected ? (
        DetailPanel
      ) : (
        <View style={styles.grid}>
          {visibleSections.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => openSection(item)}
              style={({ pressed }) => [styles.gridCard, pressed && { transform: [{ scale: 0.98 }] }]}
            >
              <View style={styles.sectionIcon}>
                <Ionicons name={item.icon} size={21} color={colors.brandStrong} />
              </View>
              <Text style={styles.gridTitle}>{item.title}</Text>
              <Text style={styles.gridDesc} numberOfLines={3}>
                {item.description}
              </Text>
              <Badge label={item.phase} tone="quiet" dot={false} style={styles.gridBadge} />
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: { gap: 2 },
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
  gridTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  gridDesc: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3, flexGrow: 1 },
  gridBadge: { marginTop: 2 },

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
  detailCard: { gap: spacing.md },
  detailTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  detailIcon: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandWash,
  },
  detailTitleWrap: { flex: 1, minWidth: 0, gap: 2 },
  detailTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
  },
  detailSub: { fontSize: 12, lineHeight: 17, color: colors.ink3 },
  placeholderBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface2,
  },
  placeholderText: { flex: 1, fontSize: 12, lineHeight: 18, color: colors.ink3 },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 2 },
  backLinkText: { fontSize: 12, fontWeight: '700', color: colors.brandStrong },
});
