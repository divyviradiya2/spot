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
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'last_week', label: 'Last week' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_month', label: 'This month' },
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

function formatWasteMix(wasteTypes?: Record<string, number>): string {
  if (!wasteTypes || Object.keys(wasteTypes).length === 0) return 'None in period';
  const labels: Record<string, string> = {
    dry: 'Dry',
    wet: 'Wet',
    mixed: 'Mixed',
    unknown: 'Unspecified'
  };
  return Object.entries(wasteTypes)
    .map(([k, v]) => `${labels[k] ?? k}: ${v}`)
    .join(' · ');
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

  return (
    <Screen
      title="Reports & Export"
      subtitle={preview ? `${preview.period.startDate} – ${preview.period.endDate}` : 'Asia/Kolkata'}
      left={
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={palette.accent} />
        </Pressable>
      }
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerInset, paddingBottom: 108 + insets.bottom }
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
          <Spinner label="Loading period summary…" />
        ) : !preview ? (
          <EmptyState
            icon="document-text-outline"
            title="Select a Period"
            body="Choose a reporting period above to preview and export reports."
          />
        ) : (
          <>
            {/* 2x2 KPI Grid (matches PDF) */}
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Total Reports</Text>
                <Text style={styles.kpiValue}>{preview.total}</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Verified / Billed</Text>
                <Text style={styles.kpiValue}>
                  {analytics ? `${analytics.completed} (${analytics.completionRatePct}%)` : '—'}
                </Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Avg Resolution</Text>
                <Text style={styles.kpiValue}>
                  {formatDuration(analytics?.avgResolutionMinutes)}
                </Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Est. Waste</Text>
                <Text style={styles.kpiValue}>
                  {analytics && analytics.totalWeightMaxKg > 0
                    ? `${analytics.totalWeightMinKg}–${analytics.totalWeightMaxKg} kg`
                    : '—'}
                </Text>
              </View>
            </View>

            {/* Performance, SLA & Quality Summary (matches PDF) */}
            {analytics ? (
              <>
                <SectionHeader title="Performance, SLA & Quality" />
                <GroupedSection>
                  <GroupedRow>
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Active Pipeline</Text>
                      <Text style={styles.kvCount}>{analytics.active}</Text>
                    </View>
                  </GroupedRow>
                  <GroupedRow>
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Rejected Reports</Text>
                      <Text style={styles.kvCount}>{analytics.rejected}</Text>
                    </View>
                  </GroupedRow>
                  <GroupedRow>
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Avg Approval Time</Text>
                      <Text style={styles.kvCount}>{formatDuration(analytics.avgApprovalMinutes)}</Text>
                    </View>
                  </GroupedRow>
                  <GroupedRow>
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Work Rework / Rejections</Text>
                      <Text style={styles.kvCount}>{analytics.totalWorkRejections}</Text>
                    </View>
                  </GroupedRow>
                  <GroupedRow>
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>AI Coverage</Text>
                      <Text style={styles.kvCount}>
                        {analytics.aiAnalyzedCount} auto · {analytics.manualReviewCount} manual
                      </Text>
                    </View>
                  </GroupedRow>
                  <GroupedRow>
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Waste Mix</Text>
                      <Text style={styles.kvCount}>{formatWasteMix(analytics.wasteTypes)}</Text>
                    </View>
                  </GroupedRow>
                </GroupedSection>
              </>
            ) : null}

            {/* Status Breakdown */}
            {activeStatuses.length > 0 ? (
              <>
                <SectionHeader title="Status Breakdown" />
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

            {/* Location Hotspots (matches PDF) */}
            {analytics?.locationStats?.length ? (
              <>
                <SectionHeader title="Location Hotspots" />
                <GroupedSection>
                  {analytics.locationStats.map((loc) => (
                    <GroupedRow key={loc.locationName}>
                      <View style={styles.kvRow}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.rowTitle} numberOfLines={1}>
                            {loc.locationName}
                          </Text>
                          <Text style={styles.rowSub}>
                            {loc.completed} verified · {loc.active} active · {loc.rejected} rejected · {loc.completionRatePct}%
                          </Text>
                        </View>
                        <Text style={styles.kvCount}>{loc.total}</Text>
                      </View>
                    </GroupedRow>
                  ))}
                </GroupedSection>
              </>
            ) : null}

            {/* Worker Performance & Billing Summary (matches PDF) */}
            {analytics?.workerStats?.length ? (
              <>
                <SectionHeader title="Worker Performance & Billing" />
                <GroupedSection>
                  {analytics.workerStats.map((w) => (
                    <GroupedRow key={w.workerName}>
                      <View style={styles.kvRow}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.rowTitle} numberOfLines={1}>
                            {w.workerName}
                          </Text>
                          <Text style={styles.rowSub}>
                            {w.assigned} assigned · {w.workRejections} rework · Avg {formatDuration(w.avgCleaningMinutes)}
                            {w.weightMaxKg > 0 ? ` · ${w.weightMinKg}–${w.weightMaxKg} kg` : ''}
                          </Text>
                        </View>
                        <Text style={styles.kvCount}>{w.completed} verified</Text>
                      </View>
                    </GroupedRow>
                  ))}
                </GroupedSection>
              </>
            ) : null}

            {/* Trash Categories Breakdown (matches PDF) */}
            {analytics?.topCategories?.length ? (
              <>
                <SectionHeader title="Trash Categories" />
                <GroupedSection>
                  {analytics.topCategories.map((c) => (
                    <GroupedRow key={c.category}>
                      <View style={styles.kvRow}>
                        <Text style={styles.kvLabel}>{c.category}</Text>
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
  customCard: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14
  },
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
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 6
  },
  kpiCard: {
    width: '48.4%',
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4
  },
  kpiLabel: { fontSize: 12, fontWeight: '500', color: palette.textSecondary },
  kpiValue: { fontSize: 18, fontWeight: '700', color: palette.text, letterSpacing: -0.3 },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  kvLabel: { fontSize: 14, color: palette.textSecondary },
  kvCount: { fontSize: 14, fontWeight: '600', color: palette.text, flexShrink: 1, textAlign: 'right' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: palette.text },
  rowSub: { fontSize: 12, color: palette.textSecondary },
  floatingBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 20
  },
  floatingRow: {
    flexDirection: 'row',
    gap: 10
  }
});
