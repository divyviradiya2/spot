import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError } from '@/services/api';
import type { ReportDetail, ReportStatus } from '@/types';
import {
  ErrorView,
  GroupedRow,
  GroupedSection,
  Screen,
  SectionHeader,
  Spinner,
  StatusIndicator,
  ZoomableImage,
  formatRelativeTime,
  palette
} from '@/components/ui';

const STEPS: { key: string; label: string }[] = [
  { key: 'reported', label: 'Reported' },
  { key: 'approved', label: 'Approved' },
  { key: 'assigned', label: 'Cleaning' },
  { key: 'completed', label: 'Completed' }
];

function getStepIndex(status: ReportStatus): number {
  if (status === 'pending') return 0;
  if (status === 'approved') return 1;
  if (status === 'assigned' || status === 'in_progress' || status === 'work_submitted') return 2;
  if (status === 'completed') return 3;
  return -1;
}

export default function StudentReportDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { auth } = useAuth();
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

  const stepIndex = data ? getStepIndex(data.status) : 0;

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
            <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={palette.textSecondary} />
          }
          contentContainerStyle={styles.content}
        >
          <GroupedSection>
            <GroupedRow>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Status</Text>
                <StatusIndicator status={data.status} />
              </View>
            </GroupedRow>
            <GroupedRow>
              <View style={{ gap: 2 }}>
                <Text style={styles.kvLabel}>Location</Text>
                <Text style={styles.locationTitle}>{data.location_name ?? 'Campus Location'}</Text>
                {data.location_description ? (
                  <Text style={styles.muted}>{data.location_description}</Text>
                ) : null}
              </View>
            </GroupedRow>
            <GroupedRow>
              <View style={{ gap: 4 }}>
                <Text style={styles.kvLabel}>Description</Text>
                <Text style={styles.bodyText}>{data.description}</Text>
                <Text style={styles.timeText}>Reported {formatRelativeTime(data.created_at)}</Text>
              </View>
            </GroupedRow>
          </GroupedSection>

          {data.status !== 'rejected' ? (
            <>
              <SectionHeader title="Progress" />
              <GroupedSection>
                <GroupedRow>
                  <View style={styles.progressRow}>
                    {STEPS.map((s, idx) => {
                      const reached = idx <= stepIndex;
                      return (
                        <View key={s.key} style={styles.progressStep}>
                          <View
                            style={[
                              styles.progressDot,
                              reached && { backgroundColor: palette.accent }
                            ]}
                          />
                          <Text
                            style={[
                              styles.progressLabel,
                              reached && { color: palette.text, fontWeight: '600' }
                            ]}
                          >
                            {s.label}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </GroupedRow>
              </GroupedSection>
            </>
          ) : null}

          <SectionHeader title="Reported Photo" />
          <ZoomableImage uri={data.image_url} caption="Tap photo to expand" />

          {data.status === 'completed' && data.last_image_url ? (
            <>
              <SectionHeader title="Cleaned Result" />
              <ZoomableImage
                uri={data.last_image_url}
                caption={
                  data.last_submission_description
                    ? data.last_submission_description
                    : 'Verified and approved by contractor'
                }
              />
            </>
          ) : null}

          {data.reviews && data.reviews.length > 0 ? (
            <>
              <SectionHeader title="Activity" />
              <GroupedSection>
                {data.reviews.map((rev) => (
                  <GroupedRow key={rev.id}>
                    <View style={{ gap: 3 }}>
                      <View style={styles.kvRow}>
                        <Text style={styles.reviewTitle}>
                          {rev.review_type === 'report' ? 'Report' : 'Cleaning'} {rev.decision}
                        </Text>
                        <Text style={styles.timeText}>{formatRelativeTime(rev.created_at)}</Text>
                      </View>
                      {rev.remarks ? <Text style={styles.reviewRemarks}>{rev.remarks}</Text> : null}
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
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 40 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kvLabel: { fontSize: 12, fontWeight: '500', color: palette.textSecondary },
  locationTitle: { fontSize: 16, fontWeight: '600', color: palette.text, marginTop: 2 },
  muted: { fontSize: 13, color: palette.textSecondary },
  bodyText: { fontSize: 15, color: palette.text, lineHeight: 21 },
  timeText: { fontSize: 12, color: palette.textTertiary, marginTop: 2 },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4
  },
  progressStep: { alignItems: 'center', gap: 6, flex: 1 },
  progressDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: palette.borderStrong
  },
  progressLabel: { fontSize: 12, color: palette.textTertiary },
  reviewTitle: { fontSize: 14, fontWeight: '600', color: palette.text, textTransform: 'capitalize' },
  reviewRemarks: { fontSize: 13, color: palette.textSecondary, lineHeight: 18 }
});
