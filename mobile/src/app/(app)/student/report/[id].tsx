import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError } from '@/services/api';
import type { ReportDetail } from '@/types';
import {
  AiAnalysisSection,
  DirectionsButton,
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

  useEffect(() => {
    if (data?.ai_analysis_status !== 'processing') return;
    const t = setTimeout(() => {
      void load(false);
    }, 3500);
    return () => clearTimeout(t);
  }, [data?.ai_analysis_status, load]);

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
          <GroupedSection>
            <GroupedRow>
              <View style={styles.overviewRow}>
                {data.image_url ? (
                  <ZoomableImage uri={data.image_url} maxWidth={86} maxHeight={86} />
                ) : null}
                <View style={styles.overviewInfo}>
                  <Text style={styles.locationTitle} numberOfLines={2}>
                    {data.location_name ?? 'Campus Location'}
                  </Text>
                  {data.location_description ? (
                    <Text style={styles.locationSub} numberOfLines={1}>
                      {data.location_description}
                    </Text>
                  ) : null}
                  <View style={styles.statusBlock}>
                    <StatusIndicator
                      status={data.status}
                      latestSubmissionStatus={data.latest_submission_status}
                      compact
                      timestamp={getLatestMilestoneTimestamp(data.status, data)}
                    />
                    <LifecycleProgressBar
                      status={data.status}
                      latestSubmissionStatus={data.latest_submission_status}
                    />
                  </View>
                </View>
              </View>
            </GroupedRow>

            <GroupedRow>
              <View style={{ gap: 8 }}>
                <View style={{ gap: 4 }}>
                  <Text style={styles.fieldLabel}>Issue Description</Text>
                  <Text style={styles.bodyText}>{data.description}</Text>
                </View>
                <DirectionsButton
                  latitude={data.reported_latitude}
                  longitude={data.reported_longitude}
                  label={data.location_name}
                />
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

          <View style={{ marginTop: 12 }}>
            <AiAnalysisSection data={data} />
          </View>

          {hasVerifiedResult ? (
            <>
              <SectionHeader title="Verified Cleaning Result" />
              <GroupedSection>
                <GroupedRow>
                  <View style={styles.overviewRow}>
                    <ZoomableImage uri={data.last_image_url} maxWidth={96} maxHeight={96} />
                    <View style={styles.overviewInfo}>
                      <Text style={styles.resultTitle}>Area Cleaned & Verified</Text>
                      {data.last_submission_description ? (
                        <Text style={styles.bodyText}>{data.last_submission_description}</Text>
                      ) : null}
                    </View>
                  </View>
                </GroupedRow>
              </GroupedSection>
            </>
          ) : null}

          <SectionHeader title="Progress Timeline" />
          <LifecycleTimeline status={data.status} timeline={data} />
        </ScrollView>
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
  resultTitle: { fontSize: 15, fontWeight: '600', color: palette.success }
});
