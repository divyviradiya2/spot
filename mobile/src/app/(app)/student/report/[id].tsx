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
          <GroupedSection>
            <GroupedRow>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Status</Text>
                <StatusIndicator
                  status={data.status}
                  timestamp={getLatestMilestoneTimestamp(data.status, data)}
                />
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
              </View>
            </GroupedRow>
          </GroupedSection>

          <SectionHeader title="Timeline" />
          <LifecycleTimeline status={data.status} timeline={data} workerName={data.worker_name} />

          <SectionHeader title="Reported Photo" />
          <ZoomableImage uri={data.image_url} caption="Tap photo to expand" />

          {data.status === 'completed' && data.last_image_url ? (
            <>
              <SectionHeader title="Verified Cleaning Result" />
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
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  kvLabel: { fontSize: 12, fontWeight: '500', color: palette.textSecondary },
  locationTitle: { fontSize: 16, fontWeight: '600', color: palette.text, marginTop: 2 },
  muted: { fontSize: 13, color: palette.textSecondary },
  bodyText: { fontSize: 15, color: palette.text, lineHeight: 21 },
  timeText: { fontSize: 12, color: palette.textTertiary },
  reviewTitle: { fontSize: 14, fontWeight: '600', color: palette.text, textTransform: 'capitalize' },
  reviewRemarks: { fontSize: 13, color: palette.textSecondary, lineHeight: 18 }
});
