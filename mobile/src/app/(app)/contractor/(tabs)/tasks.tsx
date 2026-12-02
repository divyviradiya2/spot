import { useCallback, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError, resolveImageUrl } from '@/services/api';
import type { Task } from '@/types';
import {
  EmptyState,
  ErrorView,
  GroupedRow,
  GroupedSection,
  LifecycleProgressBar,
  Screen,
  SegmentedControl,
  Spinner,
  StatusIndicator,
  formatRelativeTime,
  getLatestMilestoneTimestamp,
  palette
} from '@/components/ui';

type TaskTab = 'active' | 'completed';

export default function ContractorTasks() {
  const { auth, signOut } = useAuth();
  const token = auth?.token ?? '';

  const [tab, setTab] = useState<TaskTab>('active');
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.contractorTasks(token, tab === 'completed' ? 'completed' : undefined);
        setTasks(res.tasks);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load tasks.');
      } finally {
        setRefreshing(false);
      }
    },
    [token, tab]
  );

  useFocusEffect(
    useCallback(() => {
      load(false);
    }, [load])
  );

  function onTabChange(next: TaskTab) {
    setTasks(null);
    setTab(next);
  }

  return (
    <Screen
      title="Tasks"
      subtitle={auth?.user.name}
      edges={['top', 'left', 'right']}
      right={
        <Pressable onPress={signOut} hitSlop={8} style={styles.signOutBtn}>
          <Ionicons name="log-out-outline" size={18} color={palette.textSecondary} />
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      }
    >
      <View style={styles.segmentWrap}>
        <SegmentedControl
          value={tab}
          onChange={onTabChange}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'completed', label: 'Completed' }
          ]}
        />
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={palette.textSecondary} />
        }
        contentContainerStyle={styles.content}
      >
        {error && !tasks ? (
          <ErrorView message={error} onRetry={() => load(false)} />
        ) : !tasks ? (
          <Spinner label="Loading tasks…" />
        ) : tasks.length === 0 ? (
          <EmptyState
            icon="checkbox-outline"
            title={tab === 'active' ? 'No active tasks' : 'No completed tasks yet'}
            body={
              tab === 'active'
                ? 'Approved reports and assigned cleaning tasks will appear here.'
                : 'Approved cleaning completions will appear here.'
            }
          />
        ) : (
          <GroupedSection>
            {tasks.map((t) => {
              const thumb = resolveImageUrl(
                t.pending_submission?.image_url ?? t.completed_image ?? t.image_url
              );
              return (
                <GroupedRow
                  key={t.id}
                  chevron
                  onPress={() => router.push(`/(app)/contractor/tasks/${t.id}`)}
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
                      <Text style={styles.workerLine} numberOfLines={1}>
                        {t.worker_name ? `Worker: ${t.worker_name}` : 'Unassigned'}
                      </Text>
                      <View style={{ marginTop: 4 }}>
                        <StatusIndicator
                          status={t.status}
                          compact
                          timestamp={getLatestMilestoneTimestamp(t.status, t)}
                        />
                        <LifecycleProgressBar status={t.status} />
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
  segmentWrap: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 52, height: 52, borderRadius: 8, backgroundColor: palette.border },
  rowBody: { flex: 1, gap: 2 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  location: { fontSize: 15, fontWeight: '600', color: palette.text, flex: 1 },
  time: { fontSize: 12, color: palette.textTertiary },
  workerLine: { fontSize: 13, color: palette.textSecondary }
});
