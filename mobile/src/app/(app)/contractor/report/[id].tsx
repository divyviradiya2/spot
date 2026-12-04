import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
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
  AiAnalysisSection,
  DirectionsButton,
  ErrorView,
  GroupedRow,
  GroupedSection,
  LifecycleProgressBar,
  LifecycleTimeline,
  PrimaryButton,
  Screen,
  SecondaryButton,
  SectionHeader,
  Spinner,
  StatusIndicator,
  ZoomableImage,
  getLatestMilestoneTimestamp,
  palette,
  useHeaderInset
} from '@/components/ui';

type ActiveModal = 'reject-report' | 'assign-worker' | 'reject-work' | null;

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
  const [modal, setModal] = useState<ActiveModal>(null);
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

  async function refreshWorkers() {
    const wRes = await api.availableWorkers(token).catch(() => ({ workers: [] as Worker[] }));
    setWorkers(wRes.workers);
  }

  async function reviewReport(decision: 'approved' | 'rejected') {
    setBusy(true);
    setError(null);
    try {
      await api.reviewReport(token, id as string, {
        decision,
        remarks: remarks.trim() || undefined
      });
      setRemarks('');
      setModal(null);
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
      setModal(null);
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
      setModal(null);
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

  const hasFloatingActions = Boolean(
    task &&
      (task.status === 'pending' ||
        task.status === 'approved' ||
        (task.status === 'work_submitted' && pendingSubmissionId))
  );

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
        <>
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
              {
                paddingTop: headerInset,
                paddingBottom: (hasFloatingActions ? 96 : 48) + insets.bottom
              }
            ]}
          >
            {/* Overview Card */}
            <GroupedSection>
              <GroupedRow>
                <View style={styles.overviewRow}>
                  {task.image_url ? (
                    <ZoomableImage uri={task.image_url} maxWidth={86} maxHeight={86} />
                  ) : null}
                  <View style={styles.overviewInfo}>
                    <Text style={styles.locationTitle} numberOfLines={2}>
                      {task.location_name ?? 'Campus Location'}
                    </Text>
                    {task.location_description ? (
                      <Text style={styles.locationSub} numberOfLines={1}>
                        {task.location_description}
                      </Text>
                    ) : null}
                    <View style={styles.statusBlock}>
                      <StatusIndicator
                        status={task.status}
                        latestSubmissionStatus={task.latest_submission_status}
                        compact
                        timestamp={getLatestMilestoneTimestamp(task.status, task)}
                      />
                      <LifecycleProgressBar
                        status={task.status}
                        latestSubmissionStatus={task.latest_submission_status}
                      />
                    </View>
                  </View>
                </View>
              </GroupedRow>

              <GroupedRow>
                <View style={{ gap: 8 }}>
                  <View style={{ gap: 4 }}>
                    <Text style={styles.fieldLabel}>Issue Description</Text>
                    <Text style={styles.bodyText}>{task.description}</Text>
                  </View>
                  <DirectionsButton
                    latitude={task.reported_latitude}
                    longitude={task.reported_longitude}
                    label={task.location_name}
                  />
                </View>
              </GroupedRow>

              {task.worker_name ? (
                <GroupedRow>
                  <View style={styles.kvRow}>
                    <Text style={styles.fieldLabel}>Assigned Worker</Text>
                    <Text style={styles.kvValue}>{task.worker_name}</Text>
                  </View>
                </GroupedRow>
              ) : null}
            </GroupedSection>

            <View style={{ marginTop: 12 }}>
              <AiAnalysisSection data={task} />
            </View>

            {/* Cleaning Submission / Verified Photo */}
            {task.status === 'work_submitted' && pendingSubmissionImage ? (
              <>
                <SectionHeader title="Submitted Cleaning" />
                <GroupedSection>
                  <GroupedRow>
                    <View style={styles.overviewRow}>
                      <ZoomableImage uri={pendingSubmissionImage} maxWidth={96} maxHeight={96} />
                      <View style={styles.overviewInfo}>
                        <Text style={styles.submissionTitle}>Awaiting Verification</Text>
                        {pendingSubmissionNote ? (
                          <Text style={styles.bodyText}>{pendingSubmissionNote}</Text>
                        ) : null}
                        {task.latest_submission_gps_accuracy_m != null ? (
                          <Text style={styles.locationSub}>
                            Worker GPS verified (±{Math.round(Number(task.latest_submission_gps_accuracy_m))}m)
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  </GroupedRow>
                </GroupedSection>
              </>
            ) : null}

            {task.status === 'completed' && task.approved_submission_image ? (
              <>
                <SectionHeader title="Verified Cleaning Result" />
                <GroupedSection>
                  <GroupedRow>
                    <View style={styles.overviewRow}>
                      <ZoomableImage uri={task.approved_submission_image} maxWidth={96} maxHeight={96} />
                      <View style={styles.overviewInfo}>
                        <Text style={styles.resultTitle}>Area Cleaned & Verified</Text>
                        {task.approved_submission_description ? (
                          <Text style={styles.bodyText}>{task.approved_submission_description}</Text>
                        ) : null}
                      </View>
                    </View>
                  </GroupedRow>
                </GroupedSection>
              </>
            ) : null}

            {error ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <SectionHeader title="Progress Timeline" />
            <LifecycleTimeline status={task.status} timeline={task} />
          </ScrollView>

          {/* Floating Fixed Action Bar */}
          {hasFloatingActions ? (
            <View
              pointerEvents="box-none"
              style={[styles.floatingBarWrap, { bottom: Math.max(insets.bottom, 12) + 8 }]}
            >
              {task.status === 'pending' ? (
                <View style={styles.floatingRow}>
                  <View style={{ flex: 1 }}>
                    <SecondaryButton
                      label="Reject"
                      onPress={() => {
                        setRemarks('');
                        setModal('reject-report');
                      }}
                      disabled={busy}
                      danger
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      label="Approve"
                      onPress={() => reviewReport('approved')}
                      loading={busy}
                    />
                  </View>
                </View>
              ) : null}

              {task.status === 'approved' ? (
                <PrimaryButton
                  label="Assign Worker"
                  onPress={() => {
                    refreshWorkers();
                    setModal('assign-worker');
                  }}
                  loading={busy}
                />
              ) : null}

              {task.status === 'work_submitted' && pendingSubmissionId ? (
                <View style={styles.floatingRow}>
                  <View style={{ flex: 1 }}>
                    <SecondaryButton
                      label="Reject"
                      onPress={() => {
                        setRemarks('');
                        setModal('reject-work');
                      }}
                      disabled={busy}
                      danger
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      label="Verify"
                      onPress={() => reviewSubmission('approved')}
                      loading={busy}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Non-destructive Action Sheet Modal */}
          <Modal
            visible={modal !== null}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={() => setModal(null)}
          >
            <KeyboardAvoidingView
              style={styles.sheetBackdrop}
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
              <Pressable style={{ flex: 1 }} onPress={() => setModal(null)} />
              <View style={[styles.sheetCard, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>
                    {modal === 'reject-report'
                      ? 'Reject Report'
                      : modal === 'reject-work'
                      ? 'Reject Cleaning Work'
                      : 'Assign Worker'}
                  </Text>
                  <Pressable onPress={() => setModal(null)} hitSlop={10}>
                    <Ionicons name="close" size={22} color={palette.textSecondary} />
                  </Pressable>
                </View>

                {modal === 'assign-worker' ? (
                  <>
                    {workers.length === 0 ? (
                      <Text style={styles.sheetMuted}>
                        No workers are currently available. All workers have active tasks.
                      </Text>
                    ) : (
                      <ScrollView style={{ maxHeight: 240 }} bounces={false}>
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
                      </ScrollView>
                    )}
                    <View style={{ marginTop: 14 }}>
                      <PrimaryButton
                        label="Confirm Assignment"
                        onPress={assign}
                        loading={busy}
                        disabled={!selectedWorker}
                      />
                    </View>
                  </>
                ) : (
                  <>
                    <TextInput
                      style={styles.sheetInput}
                      placeholder={
                        modal === 'reject-report'
                          ? 'Optional reason for rejecting this report…'
                          : 'Optional feedback for the worker to fix…'
                      }
                      placeholderTextColor={palette.textTertiary}
                      value={remarks}
                      onChangeText={setRemarks}
                      multiline
                      numberOfLines={3}
                      textAlignVertical="top"
                      editable={!busy}
                    />
                    <View style={{ marginTop: 14 }}>
                      <SecondaryButton
                        label={
                          modal === 'reject-report'
                            ? 'Confirm Rejection'
                            : 'Request Resubmission'
                        }
                        onPress={() =>
                          modal === 'reject-report'
                            ? reviewReport('rejected')
                            : reviewSubmission('rejected')
                        }
                        loading={busy}
                        danger
                      />
                    </View>
                  </>
                )}
              </View>
            </KeyboardAvoidingView>
          </Modal>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 4, paddingVertical: 2 },
  content: { paddingHorizontal: 16 },
  overviewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  overviewInfo: { flex: 1, gap: 3 },
  locationTitle: { fontSize: 17, fontWeight: '700', color: palette.text, letterSpacing: -0.3 },
  locationSub: { fontSize: 13, color: palette.textSecondary },
  statusBlock: { marginTop: 6, gap: 2 },
  fieldLabel: { fontSize: 12, fontWeight: '500', color: palette.textSecondary },
  bodyText: { fontSize: 15, color: palette.text, lineHeight: 21 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  kvValue: { fontSize: 14, fontWeight: '500', color: palette.text },
  submissionTitle: { fontSize: 15, fontWeight: '600', color: palette.accent },
  resultTitle: { fontSize: 15, fontWeight: '600', color: palette.success },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 4
  },
  errorText: { flex: 1, fontSize: 13, color: palette.danger, lineHeight: 18 },

  floatingBarWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 20
  },
  floatingRow: {
    flexDirection: 'row',
    gap: 10
  },

  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.16)',
    justifyContent: 'flex-end'
  },
  sheetCard: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14
  },
  sheetTitle: { fontSize: 17, fontWeight: '600', color: palette.text },
  sheetMuted: { fontSize: 14, color: palette.textSecondary, lineHeight: 20, paddingVertical: 8 },
  sheetInput: {
    backgroundColor: palette.canvas,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: 12,
    fontSize: 15,
    color: palette.text,
    minHeight: 88,
    lineHeight: 21
  },
  workerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  workerName: { fontSize: 15, color: palette.text },
  workerAvail: { fontSize: 12, color: palette.success, marginTop: 1 }
});
