import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError } from '@/services/api';
import type { Task, Worker } from '@/types';
import {
  ErrorView,
  GroupedRow,
  GroupedSection,
  LifecycleTimeline,
  PrimaryButton,
  Screen,
  SecondaryButton,
  SectionHeader,
  Spinner,
  StatusIndicator,
  ZoomableImage,
  formatTimestamp,
  getLatestMilestoneTimestamp,
  palette,
  useHeaderInset
} from '@/components/ui';

export default function ContractorReportDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { auth } = useAuth();
  const insets = useSafeAreaInsets();
  const headerInset = useHeaderInset();
  const token = auth?.token ?? '';

  const [task, setTask] = useState<Task | null>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [selectedWorker, setSelectedWorker] = useState<string | null>(null);
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.taskDetail(token, id as string);
        setTask(res.task);
        if (res.task.status === 'approved') {
          const wRes = await api.availableWorkers(token).catch(() => ({ workers: [] as Worker[] }));
          setWorkers(wRes.workers);
        }
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load this report.');
      } finally {
        setRefreshing(false);
      }
    },
    [token, id]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  async function reviewReport(decision: 'approved' | 'rejected') {
    setBusy(true);
    setError(null);
    try {
      await api.reviewReport(token, id as string, {
        decision,
        remarks: remarks.trim() || undefined
      });
      setRemarks('');
      await load(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function assign() {
    if (!selectedWorker) return;
    setBusy(true);
    setError(null);
    try {
      await api.assignWorker(token, id as string, selectedWorker);
      setSelectedWorker(null);
      await load(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Assignment failed.');
    } finally {
      setBusy(false);
    }
  }

  async function reviewSubmission(decision: 'approved' | 'rejected') {
    const submissionId = task?.latest_submission_id ?? task?.pending_submission?.id;
    if (!submissionId) return;
    setBusy(true);
    setError(null);
    try {
      await api.reviewSubmission(token, id as string, {
        submissionId,
        decision,
        remarks: remarks.trim() || undefined
      });
      setRemarks('');
      await load(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  const pendingSubmissionId = task?.latest_submission_id ?? task?.pending_submission?.id ?? null;
  const pendingSubmissionImage =
    task?.latest_submission_image ?? task?.pending_submission?.image_url ?? null;
  const pendingSubmissionNote =
    task?.latest_submission_description ?? task?.pending_submission?.description ?? null;

  return (
    <Screen
      title="Report Details"
      left={
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={palette.accent} />
        </Pressable>
      }
    >
      {error && !task ? (
        <ErrorView message={error} onRetry={() => load(false)} />
      ) : !task ? (
        <Spinner label="Loading report…" />
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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
            keyboardShouldPersistTaps="handled"
          >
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
                  <Text style={styles.kvLabel}>
                    {task.student_name ? `Reported by ${task.student_name}` : 'Description'}
                  </Text>
                  <Text style={styles.bodyText}>{task.description}</Text>
                </View>
              </GroupedRow>
              {task.worker_name ? (
                <GroupedRow>
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>Assigned Worker</Text>
                    <Text style={styles.kvValue}>{task.worker_name}</Text>
                  </View>
                </GroupedRow>
              ) : null}
            </GroupedSection>

            <SectionHeader title="Timeline" />
            <LifecycleTimeline status={task.status} timeline={task} workerName={task.worker_name} />

            {task.image_url ? (
              <>
                <SectionHeader title="Reported Photo" />
                <ZoomableImage uri={task.image_url} caption="Tap photo to expand" />
              </>
            ) : null}

            {error ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {task.status === 'pending' ? (
              <>
                <SectionHeader title="Review Report" />
                <View style={styles.textAreaWrap}>
                  <TextInput
                    style={styles.textArea}
                    placeholder="Optional remarks (e.g. reason if rejecting)…"
                    placeholderTextColor={palette.textTertiary}
                    value={remarks}
                    onChangeText={setRemarks}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    editable={!busy}
                  />
                </View>
                <View style={styles.actionStack}>
                  <PrimaryButton
                    label="Approve Report"
                    onPress={() => reviewReport('approved')}
                    loading={busy}
                  />
                  <SecondaryButton
                    label="Reject Report"
                    onPress={() => reviewReport('rejected')}
                    disabled={busy}
                    danger
                  />
                </View>
              </>
            ) : null}

            {task.status === 'approved' ? (
              <>
                <SectionHeader
                  title="Assign Available Worker"
                  right={
                    <Pressable onPress={() => load(false)} hitSlop={8}>
                      <Text style={styles.refreshLink}>Refresh</Text>
                    </Pressable>
                  }
                />
                {workers.length === 0 ? (
                  <GroupedSection>
                    <GroupedRow>
                      <Text style={styles.muted}>No workers are currently available.</Text>
                    </GroupedRow>
                  </GroupedSection>
                ) : (
                  <>
                    <GroupedSection>
                      {workers.map((w) => {
                        const selected = selectedWorker === w.id;
                        return (
                          <GroupedRow
                            key={w.id}
                            onPress={() => setSelectedWorker(w.id)}
                            style={selected ? { backgroundColor: palette.accentSoft } : undefined}
                          >
                            <View style={styles.workerRow}>
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={[
                                    styles.workerName,
                                    selected && { color: palette.accent, fontWeight: '600' }
                                  ]}
                                >
                                  {w.name}
                                </Text>
                                <Text style={styles.workerAvail}>Available</Text>
                              </View>
                              {selected ? (
                                <Ionicons name="checkmark" size={18} color={palette.accent} />
                              ) : null}
                            </View>
                          </GroupedRow>
                        );
                      })}
                    </GroupedSection>
                    <View style={styles.actionStack}>
                      <PrimaryButton
                        label="Assign Selected Worker"
                        onPress={assign}
                        loading={busy}
                        disabled={!selectedWorker}
                      />
                    </View>
                  </>
                )}
              </>
            ) : null}

            {task.status === 'work_submitted' ? (
              <>
                <SectionHeader title="Submitted Cleaning Photo" />
                {pendingSubmissionImage ? (
                  <ZoomableImage
                    uri={pendingSubmissionImage}
                    caption={pendingSubmissionNote ?? 'Tap photo to inspect cleaning result'}
                  />
                ) : null}

                {pendingSubmissionId ? (
                  <>
                    <SectionHeader title="Verify Cleaning" />
                    <View style={styles.textAreaWrap}>
                      <TextInput
                        style={styles.textArea}
                        placeholder="Optional feedback for the worker…"
                        placeholderTextColor={palette.textTertiary}
                        value={remarks}
                        onChangeText={setRemarks}
                        multiline
                        numberOfLines={3}
                        textAlignVertical="top"
                        editable={!busy}
                      />
                    </View>
                    <View style={styles.actionStack}>
                      <PrimaryButton
                        label="Verify & Complete"
                        onPress={() => reviewSubmission('approved')}
                        loading={busy}
                      />
                      <SecondaryButton
                        label="Reject — Request Resubmission"
                        onPress={() => reviewSubmission('rejected')}
                        disabled={busy}
                        danger
                      />
                    </View>
                  </>
                ) : null}
              </>
            ) : null}

            {task.status === 'completed' && task.approved_submission_image ? (
              <>
                <SectionHeader title="Verified Cleaning Result" />
                <ZoomableImage
                  uri={task.approved_submission_image}
                  caption={task.approved_submission_description ?? 'Verified and marked completed'}
                />
              </>
            ) : null}

            {task.status === 'assigned' || task.status === 'in_progress' ? (
              <View style={styles.noteBox}>
                <Text style={styles.muted}>
                  {task.status === 'assigned'
                    ? `Waiting for ${task.worker_name ?? 'the worker'} to start cleaning.`
                    : `${task.worker_name ?? 'The worker'} is currently cleaning this area.`}
                </Text>
              </View>
            ) : null}

            {task.reviews && task.reviews.length > 0 ? (
              <>
                <SectionHeader title="Review Notes" />
                <GroupedSection>
                  {task.reviews.map((rev) => (
                    <GroupedRow key={rev.id}>
                      <View style={{ gap: 3 }}>
                        <View style={styles.kvRow}>
                          <Text style={styles.reviewTitle}>
                            {rev.review_type === 'report' ? 'Report' : 'Cleaning'} {rev.decision}
                          </Text>
                          <Text style={styles.timeText}>{formatTimestamp(rev.created_at)}</Text>
                        </View>
                        {rev.remarks ? <Text style={styles.muted}>{rev.remarks}</Text> : null}
                      </View>
                    </GroupedRow>
                  ))}
                </GroupedSection>
              </>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 4, paddingVertical: 2 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 40 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  kvLabel: { fontSize: 12, fontWeight: '500', color: palette.textSecondary },
  kvValue: { fontSize: 14, fontWeight: '500', color: palette.text },
  locationTitle: { fontSize: 16, fontWeight: '600', color: palette.text, marginTop: 2 },
  muted: { fontSize: 13, color: palette.textSecondary, lineHeight: 19 },
  bodyText: { fontSize: 15, color: palette.text, lineHeight: 21 },
  timeText: { fontSize: 12, color: palette.textTertiary },
  refreshLink: { fontSize: 13, fontWeight: '600', color: palette.accent },
  workerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  workerName: { fontSize: 15, color: palette.text },
  workerAvail: { fontSize: 12, color: palette.success, marginTop: 1 },
  textAreaWrap: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: 12
  },
  textArea: { fontSize: 15, color: palette.text, minHeight: 74, lineHeight: 20 },
  actionStack: { gap: 10, marginTop: 14 },
  noteBox: { marginTop: 16, paddingHorizontal: 4 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 4
  },
  errorText: { flex: 1, fontSize: 13, color: palette.danger, lineHeight: 18 },
  reviewTitle: { fontSize: 14, fontWeight: '600', color: palette.text, textTransform: 'capitalize' }
});
