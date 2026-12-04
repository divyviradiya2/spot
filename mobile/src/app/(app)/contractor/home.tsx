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
import type { ReportStatus, Task } from '@/types';
import {
  EmptyState,
  ErrorView,
  GroupedRow,
  GroupedSection,
  LifecycleProgressBar,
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

type FilterValue = 'all' | ReportStatus | 'work_rejected' | 'manual_review';

const CONTRACTOR_FILTERS: { value: FilterValue; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Reported' },
  { value: 'manual_review', label: 'Manual Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'Cleaning Started' },
  { value: 'work_rejected', label: 'Work Rejected' },
  { value: 'work_submitted', label: 'Cleaning Completed' },
  { value: 'completed', label: 'Verified' },
  { value: 'rejected', label: 'Report Rejected' }
];

export default function ContractorHome() {
  const { auth, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const headerInset = useHeaderInset();
  const token = auth?.token ?? '';

  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [filter, setFilter] = useState<FilterValue>('all');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.contractorTasks(token, 'all');
        setTasks(res.tasks);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load reports.');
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
    if (!tasks) return {};
    const map: Partial<Record<FilterValue, number>> = { all: tasks.length, manual_review: 0 };
    for (const t of tasks) {
      const key = getDisplayStatus(t.status, t.latest_submission_status) as FilterValue;
      map[key] = (map[key] ?? 0) + 1;
      if (t.ai_manual_review_required) {
        map.manual_review = (map.manual_review ?? 0) + 1;
      }
    }
    return map;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (!tasks) return [];
    if (filter === 'all') return tasks;
    if (filter === 'manual_review') return tasks.filter((t) => Boolean(t.ai_manual_review_required));
    return tasks.filter((t) => getDisplayStatus(t.status, t.latest_submission_status) === filter);
  }, [tasks, filter]);

  return (
    <Screen
      title="Reports"
      subtitle={auth?.user.name}
      right={
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push('/(app)/contractor/locations' as never)}
            hitSlop={8}
            style={styles.iconActionBtn}
            accessibilityLabel="Manage Locations"
          >
            <Ionicons name="location-outline" size={18} color={palette.textSecondary} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/(app)/contractor/exports' as never)}
            hitSlop={8}
            style={styles.iconActionBtn}
            accessibilityLabel="Export Reports"
          >
            <Ionicons name="download-outline" size={18} color={palette.textSecondary} />
          </Pressable>
          <Pressable onPress={signOut} hitSlop={8} style={styles.signOutBtn}>
            <Ionicons name="log-out-outline" size={18} color={palette.textSecondary} />
          </Pressable>
        </View>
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
          styles.content,
          { paddingTop: headerInset, paddingBottom: 48 + insets.bottom }
        ]}
      >
        {tasks && tasks.length > 0 ? (
          <StatusFilterBar
            options={CONTRACTOR_FILTERS}
            value={filter}
            onChange={setFilter}
            counts={counts}
          />
        ) : null}
        {error && !tasks ? (
          <ErrorView message={error} onRetry={() => load(false)} />
        ) : !tasks ? (
          <Spinner label="Loading reports…" />
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon="clipboard-outline"
            title={tasks.length === 0 ? 'No reports yet' : 'No matching reports'}
            body={
              tasks.length === 0
                ? 'Student cleaning reports will appear here for review, worker assignment, and verification.'
                : 'No reports currently match this status.'
            }
          />
        ) : (
          <GroupedSection>
            {filteredTasks.map((t) => {
              const thumb = resolveImageUrl(
                t.pending_submission?.image_url ?? t.completed_image ?? t.image_url
              );
              const milestoneTs = getLatestMilestoneTimestamp(t.status, t);

              return (
                <GroupedRow
                  key={t.id}
                  chevron
                  onPress={() =>
                    router.push({
                      pathname: '/(app)/contractor/report/[id]',
                      params: { id: t.id }
                    })
                  }
                >
                  <View style={styles.rowInner}>
                    {thumb ? (
                      <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
                    ) : null}
                    <View style={styles.rowBody}>
                      <View style={styles.rowTop}>
                        <Text style={styles.location} numberOfLines={1}>
                          {t.location_name ?? 'Campus Location'}
                        </Text>
                        <Text style={styles.time}>
                          {formatRelativeTime(t.updated_at ?? t.created_at)}
                        </Text>
                      </View>
                      <Text style={styles.desc} numberOfLines={1}>
                        {t.description}
                      </Text>
                      {t.worker_name ? (
                        <Text style={styles.meta} numberOfLines={1}>
                          Worker: {t.worker_name}
                        </Text>
                      ) : null}
                      <View style={{ marginTop: 4 }}>
                        <StatusIndicator
                          status={t.status}
                          latestSubmissionStatus={t.latest_submission_status}
                          compact
                          timestamp={milestoneTs}
                        />
                        <LifecycleProgressBar
                          status={t.status}
                          latestSubmissionStatus={t.latest_submission_status}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border
  },
  signOutBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 2 },
  signOutText: { fontSize: 13, fontWeight: '500', color: palette.textSecondary },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24 },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 56, height: 56, borderRadius: 8, backgroundColor: palette.border },
  rowBody: { flex: 1, gap: 2 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  location: { fontSize: 15, fontWeight: '600', color: palette.text, flex: 1 },
  time: { fontSize: 12, color: palette.textTertiary },
  desc: { fontSize: 13, color: palette.textSecondary, lineHeight: 18 },
  meta: { fontSize: 12, color: palette.textTertiary }
});
