import { useCallback, useState } from 'react';
import {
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
import { api, ApiError } from '@/services/api';
import type { WorkerTask } from '@/types';
import {
  EmptyState,
  ErrorView,
  GroupedRow,
  GroupedSection,
  LifecycleTimeline,
  PrimaryButton,
  Screen,
  SectionHeader,
  Spinner,
  StatusIndicator,
  ZoomableImage,
  getLatestMilestoneTimestamp,
  palette
} from '@/components/ui';

export default function WorkerHome() {
  const { auth, signOut } = useAuth();
  const token = auth?.token ?? '';

  const [task, setTask] = useState<WorkerTask | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.workerTask(token);
        setTask(res.task);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load your task.');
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

  async function handleAction() {
    if (!task) return;
    if (task.status === 'assigned') {
      setStarting(true);
      try {
        await api.startTask(token, task.id);
        router.push(`/(app)/worker/work/${task.id}`);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not start the task.');
      } finally {
        setStarting(false);
      }
      return;
    }
    router.push(`/(app)/worker/work/${task.id}`);
  }

  return (
    <Screen
      title="Current Task"
      subtitle={auth?.user.name}
      edges={['top', 'left', 'right']}
      right={
        <Pressable onPress={signOut} hitSlop={8} style={styles.signOutBtn}>
          <Ionicons name="log-out-outline" size={18} color={palette.textSecondary} />
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      }
    >
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={palette.textSecondary} />
        }
        contentContainerStyle={styles.content}
      >
        {error && task === undefined ? (
          <ErrorView message={error} onRetry={() => load(false)} />
        ) : task === undefined ? (
          <Spinner label="Checking assigned task…" />
        ) : !task ? (
          <EmptyState
            icon="clipboard-outline"
            title="No active task"
            body="When a contractor assigns you a cleaning job, it will appear here."
          />
        ) : (
          <>
            {task.latest_rejection_remarks ? (
              <View style={styles.rejectionBox}>
                <View style={styles.rejectionHeader}>
                  <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                  <Text style={styles.rejectionTitle}>Correction Requested</Text>
                </View>
                <Text style={styles.rejectionBody}>{task.latest_rejection_remarks}</Text>
              </View>
            ) : null}

            <GroupedSection>
              <GroupedRow>
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Status</Text>
                  <StatusIndicator
                    status={task.status}
                    timestamp={getLatestMilestoneTimestamp(task.status, task)}
                  />
                </View>
              </GroupedRow>
              <GroupedRow>
                <View style={{ gap: 2 }}>
                  <Text style={styles.kvLabel}>Location</Text>
                  <Text style={styles.locationTitle}>{task.location_name ?? 'Campus Location'}</Text>
                  {task.location_description ? (
                    <Text style={styles.muted}>{task.location_description}</Text>
                  ) : null}
                </View>
              </GroupedRow>
              <GroupedRow>
                <View style={{ gap: 4 }}>
                  <Text style={styles.kvLabel}>Issue Description</Text>
                  <Text style={styles.bodyText}>{task.description}</Text>
                </View>
              </GroupedRow>
            </GroupedSection>

            <SectionHeader title="Timeline" />
            <LifecycleTimeline status={task.status} timeline={task} />

            {task.complaint_image ? (
              <>
                <SectionHeader title="Complaint Photo" />
                <ZoomableImage uri={task.complaint_image} caption="Tap photo to expand" />
              </>
            ) : null}

            {task.status === 'work_submitted' && task.latest_submission_image ? (
              <>
                <SectionHeader title="Your Submitted Photo" />
                <ZoomableImage
                  uri={task.latest_submission_image}
                  caption={task.latest_submission_description ?? 'Awaiting contractor review'}
                />
              </>
            ) : null}

            {error ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.actionWrap}>
              <PrimaryButton
                label={
                  task.status === 'assigned'
                    ? 'Start Cleaning'
                    : task.status === 'in_progress'
                    ? task.latest_rejection_remarks
                      ? 'Resubmit Cleaned Photo'
                      : 'Submit Cleaned Photo'
                    : 'View Submission Status'
                }
                loading={starting}
                onPress={handleAction}
              />
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  signOutBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  signOutText: { fontSize: 13, fontWeight: '500', color: palette.textSecondary },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32 },
  rejectionBox: {
    backgroundColor: palette.dangerSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
    gap: 4,
    marginBottom: 14
  },
  rejectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rejectionTitle: { fontSize: 13, fontWeight: '600', color: palette.danger },
  rejectionBody: { fontSize: 14, color: palette.text, lineHeight: 19 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kvLabel: { fontSize: 12, fontWeight: '500', color: palette.textSecondary },
  locationTitle: { fontSize: 16, fontWeight: '600', color: palette.text, marginTop: 2 },
  muted: { fontSize: 13, color: palette.textSecondary },
  bodyText: { fontSize: 15, color: palette.text, lineHeight: 21 },
  timeText: { fontSize: 12, color: palette.textTertiary, marginTop: 2 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 4
  },
  errorText: { flex: 1, fontSize: 13, color: palette.danger, lineHeight: 18 },
  actionWrap: { marginTop: 20 }
});
