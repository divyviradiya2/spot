import { useCallback, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError, resolveImageUrl } from '@/services/api';
import type { Report, ReportStatus } from '@/types';
import {
  EmptyState,
  ErrorView,
  GroupedRow,
  GroupedSection,
  LifecycleProgressBar,
  PrimaryButton,
  Screen,
  Spinner,
  StatusFilterBar,
  StatusIndicator,
  formatRelativeTime,
  getDisplayStatus,
  getLatestMilestoneTimestamp,
  palette,
  useHeaderInset
} from '@/components/ui';

type FilterValue = 'all' | ReportStatus | 'work_rejected';

const STUDENT_FILTERS: { value: FilterValue; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Reported' },
  { value: 'approved', label: 'Approved' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'Cleaning Started' },
  { value: 'work_rejected', label: 'Work Rejected' },
  { value: 'work_submitted', label: 'Cleaning Completed' },
  { value: 'completed', label: 'Verified' },
  { value: 'rejected', label: 'Report Rejected' }
];

export default function StudentHome() {
  const { auth, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const headerInset = useHeaderInset();
  const token = auth?.token ?? '';

  const [reports, setReports] = useState<Report[] | null>(null);
  const [filter, setFilter] = useState<FilterValue>('all');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.myReports(token);
        setReports(res.reports);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load your reports.');
      } finally {
        setRefreshing(false);
      }
    },
    [token]
  );

  useFocusEffect(
    useCallback(() => {
      load(false);
    }, [load])
  );

  const counts = useMemo(() => {
    if (!reports) return {};
    const map: Partial<Record<FilterValue, number>> = { all: reports.length };
    for (const r of reports) {
      const key = getDisplayStatus(r.status, r.latest_submission_status) as FilterValue;
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [reports]);

  const filteredReports = useMemo(() => {
    if (!reports) return [];
    if (filter === 'all') return reports;
    return reports.filter((r) => getDisplayStatus(r.status, r.latest_submission_status) === filter);
  }, [reports, filter]);

  return (
    <Screen
      title="Reports"
      subtitle={auth?.user.name}
      right={
        <Pressable onPress={signOut} hitSlop={8} style={styles.signOutBtn}>
          <Ionicons name="log-out-outline" size={18} color={palette.textSecondary} />
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      }
    >
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={palette.textSecondary}
            progressViewOffset={headerInset}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: headerInset, paddingBottom: 96 + insets.bottom }
        ]}
      >
        {reports && reports.length > 0 ? (
          <StatusFilterBar
            options={STUDENT_FILTERS}
            value={filter}
            onChange={setFilter}
            counts={counts}
          />
        ) : null}
        {error && !reports ? (
          <ErrorView message={error} onRetry={() => load(false)} />
        ) : !reports ? (
          <Spinner label="Loading reports…" />
        ) : filteredReports.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title={reports.length === 0 ? 'No reports yet' : 'No matching reports'}
            body={
              reports.length === 0
                ? 'Report an area on campus that needs cleaning.'
                : 'No reports currently match this status.'
            }
          />
        ) : (
          <GroupedSection>
            {filteredReports.map((r) => {
              const thumb = resolveImageUrl(r.last_image_url ?? r.image_url);
              const milestoneTs = getLatestMilestoneTimestamp(r.status, r);
              return (
                <GroupedRow
                  key={r.id}
                  chevron
                  onPress={() => router.push(`/(app)/student/report/${r.id}`)}
                >
                  <View style={styles.rowInner}>
                    {thumb ? (
                      <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
                    ) : null}
                    <View style={styles.rowBody}>
                      <View style={styles.rowTop}>
                        <Text style={styles.location} numberOfLines={1}>
                          {r.location_name ?? 'Campus Location'}
                        </Text>
                        <Text style={styles.time}>{formatRelativeTime(r.reported_at ?? r.created_at)}</Text>
                      </View>
                      <Text style={styles.desc} numberOfLines={2}>
                        {r.description}
                      </Text>
                      <View style={{ marginTop: 4 }}>
                        <StatusIndicator
                          status={r.status}
                          latestSubmissionStatus={r.latest_submission_status}
                          compact
                          timestamp={milestoneTs}
                        />
                        <LifecycleProgressBar
                          status={r.status}
                          latestSubmissionStatus={r.latest_submission_status}
                        />
                      </View>
                    </View>
                  </View>
                </GroupedRow>
              );
            })}
          </GroupedSection>
        )}
      </ScrollView>

      <View
        pointerEvents="box-none"
        style={[styles.floatingBarWrap, { bottom: Math.max(insets.bottom, 12) + 8 }]}
      >
        <View style={styles.floatingShadow}>
          <PrimaryButton
            label="New Cleaning Report"
            icon="add"
            onPress={() => router.push('/(app)/student/new')}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  signOutBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  signOutText: { fontSize: 13, fontWeight: '500', color: palette.textSecondary },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12
  },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: palette.border
  },
  rowBody: { flex: 1, gap: 2 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  location: { fontSize: 15, fontWeight: '600', color: palette.text, flex: 1 },
  time: { fontSize: 12, color: palette.textTertiary },
  desc: { fontSize: 13, color: palette.textSecondary, lineHeight: 18 },
  floatingBarWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 20
  },
  floatingShadow: {
    borderRadius: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4
  }
});
