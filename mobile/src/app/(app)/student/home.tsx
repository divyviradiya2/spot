import { useCallback, useMemo, useState } from 'react';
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
import type { Report } from '@/types';
import {
  EmptyState,
  ErrorView,
  GroupedRow,
  GroupedSection,
  LifecycleProgressBar,
  PrimaryButton,
  Screen,
  SegmentedControl,
  Spinner,
  StatusIndicator,
  formatRelativeTime,
  getLatestMilestoneTimestamp,
  palette
} from '@/components/ui';

type FilterTab = 'all' | 'active' | 'closed';

export default function StudentHome() {
  const { auth, signOut } = useAuth();
  const token = auth?.token ?? '';

  const [reports, setReports] = useState<Report[] | null>(null);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.myReports(token);
        setReports(res.reports);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load your reports.');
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

  const filteredReports = useMemo(() => {
    if (!reports) return [];
    if (filter === 'active') {
      return reports.filter((r) => r.status !== 'completed' && r.status !== 'rejected');
    }
    if (filter === 'closed') {
      return reports.filter((r) => r.status === 'completed' || r.status === 'rejected');
    }
    return reports;
  }, [reports, filter]);

  return (
    <Screen
      title="My Reports"
      subtitle={auth?.user.name}
      right={
        <Pressable onPress={signOut} hitSlop={8} style={styles.signOutBtn}>
          <Ionicons name="log-out-outline" size={18} color={palette.textSecondary} />
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      }
    >
      {reports && reports.length > 0 ? (
        <View style={styles.filterBar}>
          <SegmentedControl
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'closed', label: 'Closed' }
            ]}
          />
        </View>
      ) : null}

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={palette.textSecondary} />
        }
        contentContainerStyle={styles.scrollContent}
      >
        {error && !reports ? (
          <ErrorView message={error} onRetry={() => load(false)} />
        ) : !reports ? (
          <Spinner label="Loading reports…" />
        ) : filteredReports.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title={reports.length === 0 ? 'No reports yet' : 'No matching reports'}
            body={
              reports.length === 0
                ? 'Report an area on campus that needs cleaning.'
                : 'Try switching the filter above.'
            }
          />
        ) : (
          <GroupedSection>
            {filteredReports.map((r) => {
              const thumb = resolveImageUrl(r.last_image_url ?? r.image_url);
              return (
                <GroupedRow
                  key={r.id}
                  chevron
                  onPress={() => router.push(`/(app)/student/report/${r.id}`)}
                >
                  <View style={styles.rowInner}>
                    {thumb ? (
                      <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
                    ) : null}
                    <View style={styles.rowBody}>
                      <View style={styles.rowTop}>
                        <Text style={styles.location} numberOfLines={1}>
                          {r.location_name ?? 'Campus Location'}
                        </Text>
                        <Text style={styles.time}>{formatRelativeTime(r.created_at)}</Text>
                      </View>
                      <Text style={styles.desc} numberOfLines={2}>
                        {r.description}
                      </Text>
                      <View style={{ marginTop: 4 }}>
                        <StatusIndicator
                          status={r.status}
                          compact
                          timestamp={getLatestMilestoneTimestamp(r.status, r)}
                        />
                        <LifecycleProgressBar status={r.status} />
                      </View>
                    </View>
                  </View>
                </GroupedRow>
              );
            })}
          </GroupedSection>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label="New Cleaning Report"
          icon="add"
          onPress={() => router.push('/(app)/student/new')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  signOutBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  signOutText: { fontSize: 13, fontWeight: '500', color: palette.textSecondary },
  filterBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24
  },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 8,
    backgroundColor: palette.border
  },
  rowBody: { flex: 1, gap: 2 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  location: { fontSize: 15, fontWeight: '600', color: palette.text, flex: 1 },
  time: { fontSize: 12, color: palette.textTertiary },
  desc: { fontSize: 13, color: palette.textSecondary, lineHeight: 18 },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: palette.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border
  }
});
