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
import type { ExportPreset, ExportPreview } from '@/types';
import {
  GroupedRow,
  GroupedSection,
  PrimaryButton,
  Screen,
  SecondaryButton,
  SectionHeader,
  Spinner,
  palette,
  useHeaderInset
} from '@/components/ui';

const PRESETS: { value: ExportPreset; label: string }[] = [
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'last_week', label: 'Last week' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_month', label: 'This month' },
  { value: 'custom', label: 'Custom range' }
];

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
    if (preset === 'custom' && (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate))) {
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
      Alert.alert('Preview Error', e instanceof ApiError ? e.message : 'Could not load export preview.');
    } finally {
      setLoading(false);
    }
  }, [token, preset, startDate, endDate]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  async function handleExport(format: 'csv' | 'pdf') {
    if (preset === 'custom' && (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate))) {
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
      Alert.alert('Export Failed', e instanceof ApiError ? e.message : `Could not export ${format.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  }

  return (
    <Screen
      title="Reports & Export"
      left={
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={palette.accent} />
        </Pressable>
      }
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: headerInset, paddingBottom: 48 + insets.bottom }
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <SectionHeader title="Reporting Period (Asia/Kolkata)" />
        <View style={styles.presetGrid}>
          {PRESETS.map((p) => {
            const active = preset === p.value;
            return (
              <Pressable
                key={p.value}
                onPress={() => setPreset(p.value)}
                style={[styles.presetChip, active && styles.presetChipActive]}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {preset === 'custom' ? (
          <View style={styles.customRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Start (YYYY-MM-DD)"
              placeholderTextColor={palette.textTertiary}
              value={startDate}
              onChangeText={setStartDate}
              autoCapitalize="none"
            />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="End (YYYY-MM-DD)"
              placeholderTextColor={palette.textTertiary}
              value={endDate}
              onChangeText={setEndDate}
              autoCapitalize="none"
            />
          </View>
        ) : null}

        <SectionHeader title="Summary" />
        {loading ? (
          <Spinner label="Loading period summary…" />
        ) : preview ? (
          <>
            <GroupedSection>
              <GroupedRow>
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Date Range</Text>
                  <Text style={styles.kvVal}>
                    {preview.period.startDate} → {preview.period.endDate}
                  </Text>
                </View>
              </GroupedRow>
              <GroupedRow>
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Total Reports</Text>
                  <Text style={styles.kvVal}>{preview.total}</Text>
                </View>
              </GroupedRow>
              {preview.analytics ? (
                <>
                  <GroupedRow>
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Verified / Billed</Text>
                      <Text style={styles.kvVal}>
                        {preview.analytics.completed} ({preview.analytics.completionRatePct}%)
                      </Text>
                    </View>
                  </GroupedRow>
                  <GroupedRow>
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Work Rework</Text>
                      <Text style={styles.kvVal}>{preview.analytics.totalWorkRejections}</Text>
                    </View>
                  </GroupedRow>
                  {preview.analytics.totalWeightMaxKg > 0 ? (
                    <GroupedRow>
                      <View style={styles.kvRow}>
                        <Text style={styles.kvLabel}>Est. Waste Weight</Text>
                        <Text style={styles.kvVal}>
                          {preview.analytics.totalWeightMinKg}–{preview.analytics.totalWeightMaxKg} kg
                        </Text>
                      </View>
                    </GroupedRow>
                  ) : null}
                </>
              ) : null}
              {Object.keys(preview.byStatus).length > 0 ? (
                <GroupedRow>
                  <Text style={styles.breakdownText}>
                    {Object.entries(preview.byStatus)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')}
                  </Text>
                </GroupedRow>
              ) : null}
            </GroupedSection>

            {preview.analytics?.locationStats?.length ? (
              <>
                <SectionHeader title="Top Locations" />
                <GroupedSection>
                  {preview.analytics.locationStats.slice(0, 5).map((loc) => (
                    <GroupedRow key={loc.locationName}>
                      <View style={styles.kvRow}>
                        <Text style={[styles.kvLabel, { flex: 1 }]} numberOfLines={1}>
                          {loc.locationName}
                        </Text>
                        <Text style={styles.kvVal}>
                          {loc.total} ({loc.completed} verified)
                        </Text>
                      </View>
                    </GroupedRow>
                  ))}
                </GroupedSection>
              </>
            ) : null}
          </>
        ) : null}

        <View style={styles.actions}>
          <PrimaryButton
            label="Export PDF Report"
            onPress={() => handleExport('pdf')}
            loading={exporting === 'pdf'}
            disabled={exporting !== null}
          />
          <SecondaryButton
            label="Export CSV Spreadsheet"
            onPress={() => handleExport('csv')}
            loading={exporting === 'csv'}
            disabled={exporting !== null}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 4, paddingVertical: 2 },
  content: { paddingHorizontal: 16 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border
  },
  presetChipActive: {
    backgroundColor: palette.accentSoft,
    borderColor: palette.accent
  },
  presetText: { fontSize: 13, fontWeight: '500', color: palette.textSecondary },
  presetTextActive: { color: palette.accent, fontWeight: '600' },
  customRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10
  },
  errorText: { flex: 1, fontSize: 13, color: palette.danger },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kvLabel: { fontSize: 14, color: palette.textSecondary },
  kvVal: { fontSize: 14, fontWeight: '600', color: palette.text },
  breakdownText: { fontSize: 13, color: palette.textSecondary, lineHeight: 19 },
  actions: { marginTop: 20, gap: 10 }
});
