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
import { captureCurrentGps, haversineDistanceMeters } from '@/services/location';
import type { GpsCapture, WorkerTaskStatus } from '@/types';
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
  SectionHeader,
  Spinner,
  StatusIndicator,
  ZoomableImage,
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
  const [gps, setGps] = useState<GpsCapture | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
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

  const refreshGps = useCallback(async () => {
    setGpsLoading(true);
    setGpsError(null);
    const res = await captureCurrentGps();
    if (res.ok) {
      setGps(res.gps);
    } else {
      setGps(null);
      setGpsError(res.message);
    }
    setGpsLoading(false);
  }, []);

  function handlePhotoChange(nextPhoto: PickedPhoto | null) {
    setPhoto(nextPhoto);
    if (nextPhoto) {
      void refreshGps();
    } else {
      setGps(null);
      setGpsError(null);
    }
  }

  async function submit() {
    if (!photo) return;
    if (status?.reported_latitude != null && status?.reported_longitude != null && !gps) {
      setError('GPS location is required to verify you are within 10m of the cleaning spot.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const imageUrl = await api.uploadImage(token, photo.uri, photo.mimeType);
      await api.submitWork(token, id as string, {
        imageUrl,
        description: note.trim() || undefined,
        gps: gps ?? undefined
      });
      setPhoto(null);
      setGps(null);
      setGpsError(null);
      setNote('');
      setSubmitModalOpen(false);
      await load(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not submit work.');
    } finally {
      setBusy(false);
    }
  }

  const isWorkRejected = Boolean(
    status && status.report_status === 'in_progress' && status.latest_submission_status === 'rejected'
  );
  const hasFloatingAction = Boolean(
    status && (status.report_status === 'assigned' || status.report_status === 'in_progress')
  );

  return (
    <Screen
      title="Task Details"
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
                paddingBottom: (hasFloatingAction ? 96 : 48) + insets.bottom
              }
            ]}
          >
            {/* Overview Card */}
            <GroupedSection>
              <GroupedRow>
                <View style={styles.overviewRow}>
                  {status.complaint_image ? (
                    <ZoomableImage uri={status.complaint_image} maxWidth={86} maxHeight={86} />
                  ) : null}
                  <View style={styles.overviewInfo}>
                    <Text style={styles.locationTitle} numberOfLines={2}>
                      {status.location_name ?? 'Campus Location'}
                    </Text>
                    {status.location_description ? (
                      <Text style={styles.locationSub} numberOfLines={1}>
                        {status.location_description}
                      </Text>
                    ) : null}
                    <View style={styles.statusBlock}>
                      <StatusIndicator
                        status={status.report_status}
                        latestSubmissionStatus={status.latest_submission_status}
                        compact
                        timestamp={getLatestMilestoneTimestamp(status.report_status, status)}
                      />
                      <LifecycleProgressBar
                        status={status.report_status}
                        latestSubmissionStatus={status.latest_submission_status}
                      />
                    </View>
                  </View>
                </View>
              </GroupedRow>

              <GroupedRow>
                <View style={{ gap: 8 }}>
                  <View style={{ gap: 4 }}>
                    <Text style={styles.fieldLabel}>Issue Description</Text>
                    <Text style={styles.bodyText}>{status.description}</Text>
                  </View>
                  <DirectionsButton
                    latitude={status.reported_latitude}
                    longitude={status.reported_longitude}
                    label={status.location_name}
                  />
                </View>
              </GroupedRow>
            </GroupedSection>

            <View style={{ marginTop: 12 }}>
              <AiAnalysisSection data={status} compact />
            </View>

            {/* Submitted / Verified Cleaning Photo */}
            {(status.report_status === 'work_submitted' || status.report_status === 'completed') &&
            status.submission?.image_url ? (
              <>
                <SectionHeader
                  title={
                    status.report_status === 'completed'
                      ? 'Verified Cleaning Result'
                      : 'Submitted Cleaning'
                  }
                />
                <GroupedSection>
                  <GroupedRow>
                    <View style={styles.overviewRow}>
                      <ZoomableImage uri={status.submission.image_url} maxWidth={96} maxHeight={96} />
                      <View style={styles.overviewInfo}>
                        <Text
                          style={
                            status.report_status === 'completed'
                              ? styles.resultTitle
                              : styles.submittedTitle
                          }
                        >
                          {status.report_status === 'completed'
                            ? 'Area Cleaned & Verified'
                            : 'Awaiting Verification'}
                        </Text>
                        {status.submission.description ? (
                          <Text style={styles.bodyText}>{status.submission.description}</Text>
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
            <LifecycleTimeline status={status.report_status} timeline={status} />
          </ScrollView>

          {/* Floating Fixed Action Bar */}
          {hasFloatingAction ? (
            <View
              pointerEvents="box-none"
              style={[styles.floatingBarWrap, { bottom: Math.max(insets.bottom, 12) + 8 }]}
            >
              {status.report_status === 'assigned' ? (
                <PrimaryButton label="Start Cleaning" onPress={startTask} loading={busy} />
              ) : (
                <PrimaryButton
                  label={isWorkRejected ? 'Resubmit Cleaning Photo' : 'Submit Cleaning Photo'}
                  onPress={() => setSubmitModalOpen(true)}
                  loading={busy}
                />
              )}
            </View>
          ) : null}

          {/* Non-destructive Submit / Resubmit Bottom Sheet */}
          <Modal
            visible={submitModalOpen}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={() => setSubmitModalOpen(false)}
          >
            <KeyboardAvoidingView
              style={styles.sheetBackdrop}
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
              <Pressable style={{ flex: 1 }} onPress={() => setSubmitModalOpen(false)} />
              <View style={[styles.sheetCard, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>
                    {isWorkRejected ? 'Resubmit Cleaning Photo' : 'Submit Cleaning Photo'}
                  </Text>
                  <Pressable onPress={() => setSubmitModalOpen(false)} hitSlop={10}>
                    <Ionicons name="close" size={22} color={palette.textSecondary} />
                  </Pressable>
                </View>

                <PhotoPicker photo={photo} onChange={handlePhotoChange} disabled={busy} />

                {photo ? (
                  <View style={styles.gpsBox}>
                    <View style={styles.gpsHeader}>
                      <Ionicons
                        name="navigate-circle-outline"
                        size={15}
                        color={gpsError ? palette.danger : palette.accent}
                      />
                      <Text style={styles.gpsTitle}>
                        {gpsLoading
                          ? 'Capturing GPS (10m check)…'
                          : gpsError
                            ? 'GPS Required'
                            : gps
                              ? `GPS Captured (±${Math.round(gps.accuracyM)}m)`
                              : 'Waiting for GPS'}
                      </Text>
                      {!gpsLoading ? (
                        <Pressable onPress={refreshGps} hitSlop={8}>
                          <Text style={styles.gpsRetry}>Retry GPS</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {gpsError ? <Text style={styles.gpsError}>{gpsError}</Text> : null}
                    {!gpsError &&
                    gps &&
                    status.reported_latitude != null &&
                    status.reported_longitude != null ? (
                      (() => {
                        const dist = haversineDistanceMeters(
                          gps.latitude,
                          gps.longitude,
                          Number(status.reported_latitude),
                          Number(status.reported_longitude)
                        );
                        return (
                          <Text
                            style={[
                              styles.gpsHint,
                              dist > 10 && { color: palette.warn }
                            ]}
                          >
                            {dist <= 10
                              ? `Within 10m verification radius (${Math.round(dist)}m)`
                              : `Outside 10m radius (${Math.round(dist)}m away). Move closer and retry GPS.`}
                          </Text>
                        );
                      })()
                    ) : null}
                  </View>
                ) : null}

                <TextInput
                  style={styles.sheetInput}
                  placeholder="Optional note about the completed cleaning…"
                  placeholderTextColor={palette.textTertiary}
                  value={note}
                  onChangeText={setNote}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  editable={!busy}
                />

                {error ? (
                  <View style={styles.errorBanner}>
                    <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : null}

                <View style={{ marginTop: 14 }}>
                  <PrimaryButton
                    label={isWorkRejected ? 'Resubmit Work' : 'Submit Work'}
                    onPress={submit}
                    loading={busy}
                    disabled={!photo || busy}
                  />
                </View>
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
  rejectedLabel: { fontSize: 12, fontWeight: '600', color: palette.danger },
  bodyText: { fontSize: 15, color: palette.text, lineHeight: 21 },
  submittedTitle: { fontSize: 15, fontWeight: '600', color: palette.accent },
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
    paddingTop: 16,
    gap: 12
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  sheetTitle: { fontSize: 17, fontWeight: '600', color: palette.text },
  gpsBox: {
    backgroundColor: palette.canvas,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: 10,
    gap: 4
  },
  gpsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gpsTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: palette.text },
  gpsRetry: { fontSize: 13, fontWeight: '600', color: palette.accent },
  gpsHint: { fontSize: 12, color: palette.textSecondary, paddingLeft: 21 },
  gpsError: { fontSize: 12, color: palette.danger, paddingLeft: 21 },
  sheetInput: {
    backgroundColor: palette.canvas,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: 12,
    fontSize: 15,
    color: palette.text,
    minHeight: 80,
    lineHeight: 21
  }
});
