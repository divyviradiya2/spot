import { useCallback, useState } from 'react';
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
import type { Task } from '@/types';
import {
  EmptyState,
  ErrorView,
  GroupedRow,
  GroupedSection,
  LifecycleProgressBar,
  Screen,
  Spinner,
  StatusIndicator,
  formatRelativeTime,
  palette
} from '@/components/ui';

export default function ContractorInbox() {
  const { auth, signOut } = useAuth();
  const token = auth?.token ?? '';

  const [reports, setReports] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.inbox(token);
        setReports(res.reports);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load incoming reports.');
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

  return (
    <Screen
      title="Inbox"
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
        {error && !reports ? (
          <ErrorView message={error} onRetry={() => load(false)} />
        ) : !reports ? (
          <Spinner label="Loading inbox…" />
        ) : reports.length === 0 ? (
          <EmptyState
            icon="file-tray-full-outline"
            title="Inbox clear"
            body="New student reports will appear here for review and assignment."
          />
        ) : (
          <GroupedSection>
            {reports.map((r) => {
              const thumb = resolveImageUrl(r.image_url);
              return (
                <GroupedRow
                  key={r.id}
                  chevron
                  onPress={() => router.push(`/(app)/contractor/inbox/${r.id}`)}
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
                      {r.student_name ? (
                        <Text style={styles.meta}>Reported by {r.student_name}</Text>
                      ) : null}
                      <View style={{ marginTop: 4 }}>
                        <StatusIndicator
                          status={r.status}
                          compact
                          timestamp={r.reported_at ?? r.created_at}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  signOutBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  signOutText: { fontSize: 13, fontWeight: '500', color: palette.textSecondary },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24 },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 52, height: 52, borderRadius: 8, backgroundColor: palette.border },
  rowBody: { flex: 1, gap: 2 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  location: { fontSize: 15, fontWeight: '600', color: palette.text, flex: 1 },
  time: { fontSize: 12, color: palette.textTertiary },
  desc: { fontSize: 13, color: palette.textSecondary, lineHeight: 18 },
  meta: { fontSize: 12, color: palette.textTertiary, marginTop: 2 }
});
