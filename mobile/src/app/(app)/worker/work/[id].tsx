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
import type { WorkerTaskStatus } from '@/types';
import {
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
  formatRelativeTime,
  getLatestMilestoneTimestamp,
  palette,
  useHeaderInset
} from '@/components/ui';
import { PhotoPicker, type PickedPhoto } from '@/components/PhotoPicker';

export default function WorkerTaskWork() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { auth } = useAuth();
  const insets = useSafeAreaInsets();
  const headerInset = useHeaderInset();
  const token = auth?.token ?? '';

  const [status, setStatus] = useState<WorkerTaskStatus | null>(null);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.workStatus(token, id as string);
        setStatus(res);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load task status.');
      } finally {
        setRefreshing(false);
      }
    },
    [token, id]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  async function startTask() {
    setBusy(true);
    setError(null);
    try {
      await api.startTask(token, id as string);
      await load(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not start the task.');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      const imageUrl = await api.uploadImage(token, photo.uri, photo.mimeType);
      await api.submitWork(token, id as string, {
        imageUrl,
        description: note.trim() || undefined
      });
      setPhoto(null);
      setNote('');
      await load(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not submit work.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      title="Task Workspace"
      left={
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={palette.accent} />
        </Pressable>
      }
    >
      {error && !status ? (
        <ErrorView message={error} onRetry={() => load(false)} />
      ) : !status ? (
        <Spinner label="Loading task…" />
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
            {status.rejection_remarks && status.report_status === 'in_progress' ? (
              <View style={styles.rejectionBox}>
                <View style={styles.rejectionHeader}>
                  <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                  <Text style={styles.rejectionTitle}>Contractor Requested Changes</Text>
                </View>
                <Text style={styles.rejectionBody}>{status.rejection_remarks}</Text>
              </View>
            ) : null}

            <GroupedSection>
              <GroupedRow>
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Status</Text>
                  <StatusIndicator
                    status={status.report_status}
                    timestamp={getLatestMilestoneTimestamp(status.report_status, status)}
                  />
                </View>
              </GroupedRow>
              <GroupedRow>
                <View style={{ gap: 2 }}>
                  <Text style={styles.kvLabel}>Location</Text>
                  <Text style={styles.locationTitle}>{status.location_name ?? 'Campus Location'}</Text>
                  {status.location_description ? (
                    <Text style={styles.muted}>{status.location_description}</Text>
                  ) : null}
                </View>
              </GroupedRow>
              <GroupedRow>
                <View style={{ gap: 4 }}>
                  <Text style={styles.kvLabel}>Issue</Text>
                  <Text style={styles.bodyText}>{status.description}</Text>
                </View>
              </GroupedRow>
            </GroupedSection>

            <SectionHeader title="Timeline" />
            <LifecycleTimeline status={status.report_status} timeline={status} />

            {status.complaint_image ? (
              <>
                <SectionHeader title="Original Complaint" />
                <ZoomableImage uri={status.complaint_image} height={170} caption="Tap photo to expand" />
              </>
            ) : null}

            {error ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {status.report_status === 'assigned' ? (
              <View style={styles.actionWrap}>
                <PrimaryButton label="Start Cleaning" onPress={startTask} loading={busy} />
              </View>
            ) : null}

            {status.report_status === 'in_progress' ? (
              <>
                <SectionHeader title="Cleaned Area Photo" />
                <PhotoPicker photo={photo} onChange={setPhoto} disabled={busy} />

                <SectionHeader title="Optional Notes" />
                <View style={styles.textAreaWrap}>
                  <TextInput
                    style={styles.textArea}
                    placeholder="Add optional notes about the completed cleaning…"
                    placeholderTextColor={palette.textTertiary}
                    value={note}
                    onChangeText={setNote}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    editable={!busy}
                  />
                </View>

                <View style={styles.actionWrap}>
                  <PrimaryButton
                    label={status.rejection_remarks ? 'Resubmit Completed Work' : 'Submit Completed Work'}
                    onPress={submit}
                    loading={busy}
                    disabled={!photo || busy}
                  />
                </View>
              </>
            ) : null}

            {status.report_status === 'work_submitted' ? (
              <>
                <SectionHeader title="Submitted Work" />
                {status.submission?.image_url ? (
                  <ZoomableImage
                    uri={status.submission.image_url}
                    caption={
                      status.submission.description ??
                      `Submitted ${formatRelativeTime(status.submission.submitted_at)}`
                    }
                  />
                ) : null}
                <GroupedSection style={{ marginTop: 14 }}>
                  <GroupedRow>
                    <View style={{ gap: 4 }}>
                      <Text style={styles.submittedTitle}>Awaiting Contractor Review</Text>
                      <Text style={styles.muted}>
                        Pull down to refresh and check whether your work has been approved or needs revision.
                      </Text>
                    </View>
                  </GroupedRow>
                </GroupedSection>
              </>
            ) : null}

            {status.report_status === 'completed' ? (
              <>
                <SectionHeader title="Approved Work" />
                {status.submission?.image_url ? (
                  <ZoomableImage
                    uri={status.submission.image_url}
                    caption="Approved by contractor"
                  />
                ) : null}
                <GroupedSection style={{ marginTop: 14 }}>
                  <GroupedRow>
                    <View style={{ gap: 4 }}>
                      <Text style={styles.submittedTitle}>Task Completed</Text>
                      <Text style={styles.muted}>
                        The contractor approved your work. You are now available for new assignments.
                      </Text>
                    </View>
                  </GroupedRow>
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
  muted: { fontSize: 13, color: palette.textSecondary, lineHeight: 19 },
  bodyText: { fontSize: 15, color: palette.text, lineHeight: 21 },
  textAreaWrap: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: 12
  },
  textArea: { fontSize: 15, color: palette.text, minHeight: 74, lineHeight: 20 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 4
  },
  errorText: { flex: 1, fontSize: 13, color: palette.danger, lineHeight: 18 },
  actionWrap: { marginTop: 20 },
  submittedTitle: { fontSize: 15, fontWeight: '600', color: palette.text }
});
