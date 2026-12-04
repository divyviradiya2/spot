import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError } from '@/services/api';
import type { ExportPreset, ExportPreview, ReportStatus } from '@/types';
import {
  EmptyState,
  GroupedRow,
  GroupedSection,
  PrimaryButton,
  Screen,
  SecondaryButton,
  SectionHeader,
  Spinner,
  StatusIndicator,
  palette,
  useHeaderInset
} from '@/components/ui';

const PRESETS: { value: ExportPreset; label: string }[] = [
  { value: 'last_7_days', label: '7 Days' },
  { value: 'last_30_days', label: '30 Days' },
  { value: 'last_week', label: 'Last Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom' }
];

const STATUS_ORDER: ReportStatus[] = [
  'pending',
  'approved',
  'assigned',
  'in_progress',
  'work_submitted',
  'completed',
  'rejected'
];

function formatDuration(mins: number | null | undefined): string {
  if (mins == null || !Number.isFinite(mins)) return '—';
  if (mins < 60) return `${Math.round(mins)}m`;
  const hrs = Math.floor(mins / 60);
  const rem = Math.round(mins % 60);
  if (hrs < 24) return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
}

export default function ContractorExportsScreen() {
  const { auth } = useAuth();
  const insets = useSafeAreaInsets();
  const headerInset = useHeaderInset();
  const token = auth?.token ?? '';

  const [preset, setPreset] = useState<ExportPreset>('last_7_days');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [preview, setPreview] = useState<ExportPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const loadPreview = useCallback(async () => {
    if (
      preset === 'custom' &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate))
    ) {
      return;
    }
    setLoading(true);
    try {
      const res = await api.exportPreview(token, {
        preset,
        startDate: preset === 'custom' ? startDate : undefined,
        endDate: preset === 'custom' ? endDate : undefined
      });
      setPreview(res);
    } catch (e) {
      Alert.alert('Preview Error', e instanceof ApiError ? e.message : 'Could not load report summary.');
    } finally {
      setLoading(false);
    }
  }, [token, preset, startDate, endDate]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  async function handleExport(format: 'csv' | 'pdf') {
    if (
      preset === 'custom' &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate))
    ) {
      Alert.alert('Invalid Dates', 'Enter valid YYYY-MM-DD start and end dates.');
      return;
    }
    setExporting(format);
    try {
      await api.downloadAndShareExport(token, format, {
        preset,
        startDate: preset === 'custom' ? startDate : undefined,
        endDate: preset === 'custom' ? endDate : undefined
      });
    } catch (e) {
      Alert.alert(
        'Export Failed',
        e instanceof ApiError ? e.message : `Could not export ${format.toUpperCase()}.`
      );
    } finally {
      setExporting(null);
    }
  }

  const analytics = preview?.analytics;
  const activeStatuses = STATUS_ORDER.filter((s) => (preview?.byStatus?.[s] ?? 0) > 0);
  const total = preview?.total ?? 0;
  const completedPct = total > 0 && analytics ? Math.round((analytics.completed / total) * 100) : 0;
  const activePct = total > 0 && analytics ? Math.round((analytics.active / total) * 100) : 0;
  const rejectedPct = Math.max(0, 100 - completedPct - activePct);
  const maxLocTotal = analytics?.locationStats?.[0]?.total ?? 1;

  return (
    <Screen
      title="Reports & Export"
      subtitle={preview ? `${preview.period.startDate} to ${preview.period.endDate}` : 'Asia/Kolkata'}
      left={
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={palette.accent} />
        </Pressable>
      }
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerInset, paddingBottom: 112 + insets.bottom }
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          {PRESETS.map((p) => {
            const active = preset === p.value;
            return (
              <Pressable
                key={p.value}
                onPress={() => setPreset(p.value)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {preset === 'custom' ? (
          <View style={styles.customCard}>
            <View style={styles.customField}>
              <Text style={styles.customLabel}>From</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={palette.textTertiary}
                value={startDate}
                onChangeText={setStartDate}
                autoCapitalize="none"
              />
            </View>
            <View style={styles.customField}>
              <Text style={styles.customLabel}>To</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={palette.textTertiary}
                value={endDate}
                onChangeText={setEndDate}
                autoCapitalize="none"
              />
            </View>
          </View>
        ) : null}

        {loading && !preview ? (
          <Spinner label="Loading summary…" />
        ) : !preview ? (
          <EmptyState
            icon="document-text-outline"
            title="Select a Period"
            body="Choose a reporting period above to preview and export reports."
          />
        ) : (
          <>
            {/* Overview Hero Card */}
            <View style={styles.heroCard}>
              <View style={styles.heroStatsRow}>
                <View style={styles.heroStat}>
                  <Text style={styles.heroNum}>{total}</Text>
                  <Text style={styles.heroLabel}>Total</Text>
                </View>
                <View style={styles.heroDivider} />
                <View style={styles.heroStat}>
                  <Text style={[styles.heroNum, { color: palette.success }]}>
                    {analytics?.completed ?? 0}
                  </Text>
                  <Text style={styles.heroLabel}>Verified ({completedPct}%)</Text>
                </View>
                <View style={styles.heroDivider} />
                <View style={styles.heroStat}>
                  <Text style={styles.heroNum}>
                    {formatDuration(analytics?.avgResolutionMinutes)}
                  </Text>
                  <Text style={styles.heroLabel}>Avg Resolve</Text>
                </View>
              </View>

              {total > 0 && analytics ? (
                <>
                  <View style={styles.progressTrack}>
                    {completedPct > 0 ? (
                      <View
                        style={[
                          styles.progressSeg,
                          { width: `${completedPct}%`, backgroundColor: palette.success }
                        ]}
                      />
                    ) : null}
                    {activePct > 0 ? (
                      <View
                        style={[
                          styles.progressSeg,
                          { width: `${activePct}%`, backgroundColor: palette.accent }
                        ]}
                      />
                    ) : null}
                    {rejectedPct > 0 ? (
                      <View
                        style={[
                          styles.progressSeg,
                          { width: `${rejectedPct}%`, backgroundColor: palette.danger }
                        ]}
                      />
                    ) : null}
                  </View>
                  <View style={styles.legendRow}>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: palette.success }]} />
                      <Text style={styles.legendText}>Verified {analytics.completed}</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: palette.accent }]} />
                      <Text style={styles.legendText}>Active {analytics.active}</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: palette.danger }]} />
                      <Text style={styles.legendText}>Rejected {analytics.rejected}</Text>
                    </View>
                  </View>
                </>
              ) : null}
            </View>

            {/* Operations & Quality Highlights */}
            {analytics ? (
              <View style={styles.miniGrid}>
                <View style={styles.miniCard}>
                  <Text style={styles.miniLabel}>Avg Approval</Text>
                  <Text style={styles.miniVal}>{formatDuration(analytics.avgApprovalMinutes)}</Text>
                </View>
                <View style={styles.miniCard}>
                  <Text style={styles.miniLabel}>Work Rework</Text>
                  <Text style={styles.miniVal}>{analytics.totalWorkRejections}</Text>
                </View>
                <View style={styles.miniCard}>
                  <Text style={styles.miniLabel}>Est. Waste</Text>
                  <Text style={styles.miniVal}>
                    {analytics.totalWeightMaxKg > 0
                      ? `${analytics.totalWeightMinKg}–${analytics.totalWeightMaxKg} kg`
                      : '—'}
                  </Text>
                </View>
              </View>
            ) : null}

            {/* Location Hotspots */}
            {analytics?.locationStats?.length ? (
              <>
                <SectionHeader title="Most Reported Locations" />
                <GroupedSection>
                  {analytics.locationStats.map((loc) => {
                    const barWidth = Math.max(8, Math.round((loc.total / maxLocTotal) * 100));
                    return (
                      <GroupedRow key={loc.locationName}>
                        <View style={styles.locBlock}>
                          <View style={styles.locTop}>
                            <Text style={styles.rowTitle} numberOfLines={1}>
                              {loc.locationName}
                            </Text>
                            <Text style={styles.locCount}>
                              {loc.total} {loc.total === 1 ? 'report' : 'reports'}
                            </Text>
                          </View>
                          <View style={styles.locBarTrack}>
                            <View style={[styles.locBarFill, { width: `${barWidth}%` }]} />
                          </View>
                          <View style={styles.locMetaRow}>
                            <Text style={styles.locMetaItem}>Verified {loc.completed}</Text>
                            <Text style={styles.locMetaItem}>Active {loc.active}</Text>
                            <Text style={styles.locMetaItem}>Rejected {loc.rejected}</Text>
                            <Text style={[styles.locMetaItem, { marginLeft: 'auto', fontWeight: '600' }]}>
                              {loc.completionRatePct}% done
                            </Text>
                          </View>
                        </View>
                      </GroupedRow>
                    );
                  })}
                </GroupedSection>
              </>
            ) : null}

            {/* Worker Billing Summary */}
            {analytics?.workerStats?.length ? (
              <>
                <SectionHeader title="Worker Billing" />
                <GroupedSection>
                  {analytics.workerStats.map((w) => {
                    const metaParts = [
                      `${w.assigned} assigned`,
                      w.avgCleaningMinutes != null ? `Avg ${formatDuration(w.avgCleaningMinutes)}` : null,
                      w.workRejections > 0 ? `${w.workRejections} rework` : null,
                      w.weightMaxKg > 0 ? `${w.weightMinKg}–${w.weightMaxKg} kg` : null
                    ].filter(Boolean);
                    return (
                      <GroupedRow key={w.workerName}>
                        <View style={styles.workerRow}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={styles.rowTitle} numberOfLines={1}>
                              {w.workerName}
                            </Text>
                            <Text style={styles.rowSub}>{metaParts.join(' · ')}</Text>
                          </View>
                          <View style={styles.workerVerifiedBadge}>
                            <Text style={styles.workerVerifiedNum}>{w.completed}</Text>
                            <Text style={styles.workerVerifiedLabel}>verified</Text>
                          </View>
                        </View>
                      </GroupedRow>
                    );
                  })}
                </GroupedSection>
              </>
            ) : null}

            {/* Status Breakdown */}
            {activeStatuses.length > 0 ? (
              <>
                <SectionHeader title="By Status" />
                <GroupedSection>
                  {activeStatuses.map((s) => (
                    <GroupedRow key={s}>
                      <View style={styles.kvRow}>
                        <StatusIndicator status={s} compact />
                        <Text style={styles.kvCount}>{preview.byStatus[s]}</Text>
                      </View>
                    </GroupedRow>
                  ))}
                </GroupedSection>
              </>
            ) : null}

            {/* Trash Categories */}
            {analytics?.topCategories?.length ? (
              <>
                <SectionHeader title="Trash Categories" />
                <GroupedSection>
                  {analytics.topCategories.map((c) => (
                    <GroupedRow key={c.category}>
                      <View style={styles.kvRow}>
                        <Text style={styles.rowTitle}>{c.category}</Text>
                        <Text style={styles.kvCount}>{c.count}</Text>
                      </View>
                    </GroupedRow>
                  ))}
                </GroupedSection>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <View
        pointerEvents="box-none"
        style={[styles.floatingBar, { bottom: Math.max(insets.bottom, 12) + 8 }]}
      >
        <View style={styles.floatingRow}>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label="Export CSV"
              onPress={() => handleExport('csv')}
              loading={exporting === 'csv'}
              disabled={exporting !== null}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label="Export PDF"
              onPress={() => handleExport('pdf')}
              loading={exporting === 'pdf'}
              disabled={exporting !== null}
            />
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 4, paddingVertical: 2 },
  content: { paddingHorizontal: 16 },
  filterStrip: { gap: 8, paddingBottom: 14 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border
  },
  chipActive: {
    backgroundColor: palette.accentSoft,
    borderColor: palette.accent
  },
  chipText: { fontSize: 13, fontWeight: '500', color: palette.textSecondary },
  chipTextActive: { color: palette.accent, fontWeight: '600' },
  customCard: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  customField: { flex: 1, gap: 4 },
  customLabel: { fontSize: 12, fontWeight: '600', color: palette.textSecondary, paddingLeft: 2 },
  input: {
    backgroundColor: palette.surface,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.text
  },
  heroCard: {
    backgroundColor: palette.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    padding: 16,
    gap: 14
  },
  heroStatsRow: { flexDirection: 'row', alignItems: 'center' },
  heroStat: { flex: 1, alignItems: 'center', gap: 2 },
  heroDivider: { width: StyleSheet.hairlineWidth, height: 30, backgroundColor: palette.border },
  heroNum: { fontSize: 22, fontWeight: '700', color: palette.text, letterSpacing: -0.4 },
  heroLabel: { fontSize: 12, fontWeight: '500', color: palette.textSecondary },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: palette.canvas,
    flexDirection: 'row',
    overflow: 'hidden'
  },
  progressSeg: { height: '100%' },
  legendRow: { flexDirection: 'row', justifyContent: 'space-around' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { fontSize: 12, fontWeight: '500', color: palette.textSecondary },
  miniGrid: { flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 4 },
  miniCard: {
    flex: 1,
    backgroundColor: palette.surface,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2
  },
  miniLabel: { fontSize: 11, fontWeight: '500', color: palette.textSecondary },
  miniVal: { fontSize: 14, fontWeight: '700', color: palette.text },
  locBlock: { flex: 1, gap: 7 },
  locTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  locCount: { fontSize: 13, fontWeight: '600', color: palette.text },
  locBarTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: palette.canvas,
    overflow: 'hidden'
  },
  locBarFill: { height: '100%', backgroundColor: palette.accent, borderRadius: 3 },
  locMetaRow: { flexDirection: 'row', gap: 12 },
  locMetaItem: { fontSize: 12, color: palette.textSecondary },
  workerRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  workerVerifiedBadge: { alignItems: 'flex-end' },
  workerVerifiedNum: { fontSize: 18, fontWeight: '700', color: palette.success, lineHeight: 20 },
  workerVerifiedLabel: { fontSize: 11, color: palette.textSecondary },
  kvRow: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  kvCount: { fontSize: 14, fontWeight: '600', color: palette.text },
  rowTitle: { fontSize: 15, fontWeight: '600', color: palette.text, flex: 1 },
  rowSub: { fontSize: 12, color: palette.textSecondary },
  floatingBar: { position: 'absolute', left: 16, right: 16, zIndex: 20 },
  floatingRow: { flexDirection: 'row', gap: 10 }
});
