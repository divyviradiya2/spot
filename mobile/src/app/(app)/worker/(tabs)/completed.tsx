import { useCallback, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError, resolveImageUrl } from '@/services/api';
import type { CompletedWorkerTask } from '@/types';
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

export default function WorkerCompleted() {
  const { auth, signOut } = useAuth();
  const token = auth?.token ?? '';

  const [reports, setReports] = useState<CompletedWorkerTask[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.completed(token);
        setReports(res.reports);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load completed tasks.');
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
      title="Completed"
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
          <Spinner label="Loading completed tasks…" />
        ) : reports.length === 0 ? (
          <EmptyState
            icon="checkmark-done-circle-outline"
            title="No completed tasks yet"
            body="Tasks approved by the contractor will appear here."
          />
        ) : (
          <GroupedSection>
            {reports.map((r) => {
              const thumb = resolveImageUrl(r.completed_image);
              return (
                <GroupedRow
                  key={r.id}
                  onPress={thumb ? () => setPreviewUri(thumb) : undefined}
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
                        {r.verified_at ? (
                          <Text style={styles.time}>{formatRelativeTime(r.verified_at)}</Text>
                        ) : null}
                      </View>
                      <Text style={styles.desc} numberOfLines={2}>
                        {r.completion_note ?? r.description}
                      </Text>
                      <View style={{ marginTop: 4 }}>
                        <StatusIndicator
                          status="completed"
                          compact
                          timestamp={r.verified_at}
                        />
                        <LifecycleProgressBar status="completed" />
                      </View>
                    </View>
                  </View>
                </GroupedRow>
              );
            })}
          </GroupedSection>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(previewUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewUri(null)}
      >
        <View style={styles.modalBackdrop}>
          <StatusBar barStyle="light-content" />
          <Pressable style={styles.modalClose} onPress={() => setPreviewUri(null)} hitSlop={12}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
          {previewUri ? (
            <Image source={{ uri: previewUri }} style={styles.modalImage} resizeMode="contain" />
          ) : null}
        </View>
      </Modal>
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center'
  },
  modalClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalImage: { width: '100%', height: '82%' }
});
