import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError } from '@/services/api';
import type { ReportDetail } from '@/types';
import {
  ErrorView,
  GroupedRow,
  GroupedSection,
  LifecycleProgressBar,
  LifecycleTimeline,
  Screen,
  SectionHeader,
  Spinner,
  StatusIndicator,
  ZoomableImage,
  formatTimestamp,
  getLatestMilestoneTimestamp,
  palette,
  useHeaderInset
} from '@/components/ui';

export default function StudentReportDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { auth } = useAuth();
  const insets = useSafeAreaInsets();
  const headerInset = useHeaderInset();
  const token = auth?.token ?? '';

  const [data, setData] = useState<ReportDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.reportDetail(token, id as string);
        setData(res.report);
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

  const hasVerifiedResult = Boolean(data?.status === 'completed' && data?.last_image_url);

  return (
    <Screen
      title="Report Details"
      left={
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={palette.accent} />
        </Pressable>
      }
    >
      {error && !data ? (
        <ErrorView message={error} onRetry={() => load(false)} />
      ) : !data ? (
        <Spinner label="Loading report…" />
      ) : (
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
          {/* Overview Card */}
          <GroupedSection>
            <GroupedRow>
              <View style={styles.overviewTop}>
                <Text style={styles.locationTitle}>{data.location_name ?? 'Campus Location'}</Text>
                {data.location_description ? (
                  <Text style={styles.locationSub}>{data.location_description}</Text>
                ) : null}
                <View style={styles.statusBlock}>
                  <StatusIndicator
                    status={data.status}
                    timestamp={getLatestMilestoneTimestamp(data.status, data)}
                  />
                  <LifecycleProgressBar status={data.status} />
                </View>
              </View>
            </GroupedRow>

            <GroupedRow>
              <View style={{ gap: 4 }}>
                <Text style={styles.fieldLabel}>Issue Description</Text>
                <Text style={styles.bodyText}>{data.description}</Text>
              </View>
            </GroupedRow>

            {data.worker_name ? (
              <GroupedRow>
                <View style={styles.kvRow}>
                  <Text style={styles.fieldLabel}>Assigned Worker</Text>
                  <Text style={styles.kvValue}>{data.worker_name}</Text>
                </View>
              </GroupedRow>
            ) : null}
          </GroupedSection>

          {/* Photos */}
          <SectionHeader title={hasVerifiedResult ? 'Before & After' : 'Photo'} />
          <GroupedSection>
            {hasVerifiedResult ? (
              <GroupedRow>
                <View style={styles.beforeAfterGrid}>
                  <View style={styles.mediaCol}>
                    <Text style={styles.mediaLabel}>Before · Reported</Text>
                    <ZoomableImage uri={data.image_url} maxWidth={140} maxHeight={110} />
                  </View>
                  <View style={styles.mediaCol}>
                    <Text style={styles.mediaLabel}>After · Verified</Text>
                    <ZoomableImage uri={data.last_image_url} maxWidth={140} maxHeight={110} />
                  </View>
                </View>
                {data.last_submission_description ? (
                  <Text style={styles.completionNote}>
                    Worker note: {data.last_submission_description}
                  </Text>
                ) : null}
              </GroupedRow>
            ) : (
              <GroupedRow>
                <View style={styles.singlePhotoRow}>
                  <ZoomableImage uri={data.image_url} maxWidth={120} maxHeight={96} />
                  <View style={styles.photoMeta}>
                    <Text style={styles.photoTitle}>Reported Photo</Text>
                    <Text style={styles.photoHint}>Tap thumbnail to inspect and zoom</Text>
                  </View>
                </View>
              </GroupedRow>
            )}
          </GroupedSection>

          {/* 6-Stage Timeline */}
          <SectionHeader title="Progress Timeline" />
          <LifecycleTimeline status={data.status} timeline={data} workerName={data.worker_name} />

          {/* Review Notes */}
          {data.reviews && data.reviews.length > 0 ? (
            <>
              <SectionHeader title="Review Notes" />
              <GroupedSection>
                {data.reviews.map((rev) => (
                  <GroupedRow key={rev.id}>
                    <View style={{ gap: 3 }}>
                      <View style={styles.kvRow}>
                        <Text style={styles.reviewTitle}>
                          {rev.review_type === 'report' ? 'Report' : 'Cleaning'} {rev.decision}
                        </Text>
                        <Text style={styles.timeText}>{formatTimestamp(rev.created_at)}</Text>
                      </View>
                      {rev.remarks ? (
                        <Text style={styles.reviewRemarks}>{rev.remarks}</Text>
                      ) : (
                        <Text style={styles.noRemarks}>No remarks added</Text>
                      )}
                    </View>
                  </GroupedRow>
                ))}
              </GroupedSection>
            </>
          ) : null}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 4, paddingVertical: 2 },
  content: { paddingHorizontal: 16 },
  overviewTop: { gap: 4 },
  locationTitle: { fontSize: 18, fontWeight: '700', color: palette.text, letterSpacing: -0.3 },
  locationSub: { fontSize: 13, color: palette.textSecondary },
  statusBlock: { marginTop: 8, gap: 2 },
  fieldLabel: { fontSize: 12, fontWeight: '500', color: palette.textSecondary },
  bodyText: { fontSize: 15, color: palette.text, lineHeight: 21 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  kvValue: { fontSize: 14, fontWeight: '500', color: palette.text },

  singlePhotoRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photoMeta: { flex: 1, gap: 2 },
  photoTitle: { fontSize: 15, fontWeight: '600', color: palette.text },
  photoHint: { fontSize: 12.5, color: palette.textSecondary },

  beforeAfterGrid: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  mediaCol: { flex: 1, gap: 6 },
  mediaLabel: { fontSize: 12, fontWeight: '600', color: palette.textSecondary },
  completionNote: { fontSize: 13, color: palette.textSecondary, marginTop: 10, lineHeight: 18 },

  timeText: { fontSize: 12, color: palette.textTertiary },
  reviewTitle: { fontSize: 14, fontWeight: '600', color: palette.text, textTransform: 'capitalize' },
  reviewRemarks: { fontSize: 13, color: palette.text, lineHeight: 18 },
  noRemarks: { fontSize: 13, color: palette.textTertiary }
});
