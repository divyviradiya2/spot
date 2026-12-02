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
import type { ReportStatus, WorkerTask } from '@/types';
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

type FilterValue =
  | 'all'
  | Extract<ReportStatus, 'assigned' | 'in_progress' | 'work_submitted' | 'completed'>
  | 'work_rejected';

const WORKER_FILTERS: { value: FilterValue; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'Cleaning Started' },
  { value: 'work_rejected', label: 'Work Rejected' },
  { value: 'work_submitted', label: 'Cleaning Completed' },
  { value: 'completed', label: 'Verified' }
];

export default function WorkerHome() {
  const { auth, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const headerInset = useHeaderInset();
  const token = auth?.token ?? '';

  const [tasks, setTasks] = useState<WorkerTask[] | null>(null);
  const [filter, setFilter] = useState<FilterValue>('all');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.workerTasks(token);
        setTasks(res.tasks);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load your tasks.');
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
    const map: Partial<Record<FilterValue, number>> = { all: tasks.length };
    for (const t of tasks) {
      const k = getDisplayStatus(t.status, t.latest_submission_status) as FilterValue;
      map[k] = (map[k] ?? 0) + 1;
    }
    return map;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (!tasks) return [];
    if (filter === 'all') return tasks;
    return tasks.filter((t) => getDisplayStatus(t.status, t.latest_submission_status) === filter);
  }, [tasks, filter]);

  return (
    <Screen
      title="Tasks"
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
          styles.content,
          { paddingTop: headerInset, paddingBottom: 48 + insets.bottom }
        ]}
      >
        {tasks && tasks.length > 0 ? (
          <StatusFilterBar
            options={WORKER_FILTERS}
            value={filter}
            onChange={setFilter}
            counts={counts}
          />
        ) : null}
        {error && !tasks ? (
          <ErrorView message={error} onRetry={() => load(false)} />
        ) : !tasks ? (
          <Spinner label="Loading assigned tasks…" />
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon="clipboard-outline"
            title={tasks.length === 0 ? 'No tasks yet' : 'No matching tasks'}
            body={
              tasks.length === 0
                ? 'When a contractor assigns you a cleaning task, it will appear here.'
                : 'No tasks currently match this status.'
            }
          />
        ) : (
          <GroupedSection>
            {filteredTasks.map((t) => {
              const thumb = resolveImageUrl(t.latest_submission_image ?? t.complaint_image);
              const milestoneTs = getLatestMilestoneTimestamp(t.status, t);
              return (
                <GroupedRow
                  key={t.id}
                  chevron
                  onPress={() => router.push(`/(app)/worker/work/${t.id}`)}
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
                      <Text style={styles.desc} numberOfLines={2}>
                        {t.description}
                      </Text>
                      {t.latest_rejection_remarks ? (
                        <Text style={styles.revisionNote} numberOfLines={1}>
                          Revision requested: {t.latest_rejection_remarks}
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
  signOutBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  signOutText: { fontSize: 13, fontWeight: '500', color: palette.textSecondary },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24 },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 56, height: 56, borderRadius: 8, backgroundColor: palette.border },
  rowBody: { flex: 1, gap: 2 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  location: { fontSize: 15, fontWeight: '600', color: palette.text, flex: 1 },
  time: { fontSize: 12, color: palette.textTertiary },
  desc: { fontSize: 13, color: palette.textSecondary, lineHeight: 18 },
  revisionNote: { fontSize: 12, fontWeight: '500', color: palette.danger, marginTop: 2 }
});
