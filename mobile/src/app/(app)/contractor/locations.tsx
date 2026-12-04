import { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError } from '@/services/api';
import { captureCurrentGps } from '@/services/location';
import type { Location } from '@/types';
import {
  EmptyState,
  ErrorView,
  GroupedRow,
  GroupedSection,
  PrimaryButton,
  Screen,
  Spinner,
  palette,
  useHeaderInset
} from '@/components/ui';

const RADIUS_PRESETS = [25, 50, 100, 200];

export default function ContractorLocationsScreen() {
  const { auth } = useAuth();
  const insets = useSafeAreaInsets();
  const headerInset = useHeaderInset();
  const token = auth?.token ?? '';

  const [locations, setLocations] = useState<Location[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Location | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [latText, setLatText] = useState('');
  const [lngText, setLngText] = useState('');
  const [radiusText, setRadiusText] = useState('50');
  const [gpsBusy, setGpsBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        setError(null);
        const res = await api.contractorLocations(token);
        setLocations(res.locations);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not load locations.');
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

  function openCreate() {
    setEditing(null);
    setName('');
    setDescription('');
    setLatText('');
    setLngText('');
    setRadiusText('50');
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(loc: Location) {
    setEditing(loc);
    setName(loc.name);
    setDescription(loc.description ?? '');
    setLatText(loc.latitude != null ? String(loc.latitude) : '');
    setLngText(loc.longitude != null ? String(loc.longitude) : '');
    setRadiusText(String(loc.allowed_radius_m ?? 50));
    setFormError(null);
    setModalOpen(true);
  }

  async function fillCurrentGps() {
    setGpsBusy(true);
    setFormError(null);
    const res = await captureCurrentGps();
    if (res.ok) {
      setLatText(res.gps.latitude.toFixed(6));
      setLngText(res.gps.longitude.toFixed(6));
    } else {
      setFormError(res.message);
    }
    setGpsBusy(false);
  }

  async function saveLocation() {
    const trimmedName = name.trim();
    const lat = Number(latText.trim());
    const lng = Number(lngText.trim());
    const radius = Number(radiusText.trim());

    if (trimmedName.length < 2) {
      setFormError('Location name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setFormError('Enter a valid latitude (-90 to 90).');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setFormError('Enter a valid longitude (-180 to 180).');
      return;
    }
    if (!Number.isInteger(radius) || radius < 5 || radius > 5000) {
      setFormError('Allowed radius must be a whole number between 5m and 5000m.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: trimmedName,
        description: description.trim() || null,
        latitude: lat,
        longitude: lng,
        allowedRadiusM: radius
      };
      if (editing) {
        await api.updateLocation(token, editing.id, payload);
      } else {
        await api.createLocation(token, payload);
      }
      setModalOpen(false);
      await load(false);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : 'Could not save location.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      title="Campus Locations"
      left={
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={palette.accent} />
        </Pressable>
      }
      right={
        <Pressable onPress={openCreate} hitSlop={8} style={styles.addBtn}>
          <Ionicons name="add" size={22} color={palette.accent} />
        </Pressable>
      }
    >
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
        {error && !locations ? (
          <ErrorView message={error} onRetry={() => load(false)} />
        ) : !locations ? (
          <Spinner label="Loading locations…" />
        ) : locations.length === 0 ? (
          <EmptyState
            icon="location-outline"
            title="No locations yet"
            body="Tap + to add your first campus location with GPS coordinates."
          />
        ) : (
          <GroupedSection>
            {locations.map((loc) => {
              const hasCoords = loc.latitude != null && loc.longitude != null;
              return (
                <GroupedRow
                  key={loc.id}
                  onPress={() => openEdit(loc)}
                  chevron
                >
                  <View style={styles.locRow}>
                    <Text style={styles.locTitle}>{loc.name}</Text>
                    {loc.description ? (
                      <Text style={styles.locDesc} numberOfLines={1}>
                        {loc.description}
                      </Text>
                    ) : null}
                    <Text style={[styles.locMeta, !hasCoords && { color: palette.warn }]}>
                      {hasCoords
                        ? `${Number(loc.latitude).toFixed(5)}, ${Number(loc.longitude).toFixed(5)} · Radius ${loc.allowed_radius_m ?? 50}m`
                        : `Coordinates not set · Radius ${loc.allowed_radius_m ?? 50}m`}
                    </Text>
                  </View>
                </GroupedRow>
              );
            })}
          </GroupedSection>
        )}
      </ScrollView>

      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.sheetBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={{ flex: 1 }} onPress={() => setModalOpen(false)} />
          <View style={[styles.sheetCard, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {editing ? 'Edit Location' : 'Add Location'}
              </Text>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={palette.textSecondary} />
              </Pressable>
            </View>

            <TextInput
              style={styles.input}
              placeholder="Location name (e.g., Main Library)"
              placeholderTextColor={palette.textTertiary}
              value={name}
              onChangeText={setName}
              editable={!saving}
            />

            <TextInput
              style={styles.input}
              placeholder="Optional description (floor, wing)"
              placeholderTextColor={palette.textTertiary}
              value={description}
              onChangeText={setDescription}
              editable={!saving}
            />

            <View style={styles.gpsActionRow}>
              <Text style={styles.fieldLabel}>Coordinates</Text>
              <Pressable onPress={fillCurrentGps} disabled={gpsBusy || saving} hitSlop={8}>
                <Text style={styles.useGpsText}>
                  {gpsBusy ? 'Reading GPS…' : 'Use Current GPS'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.coordRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Latitude"
                placeholderTextColor={palette.textTertiary}
                value={latText}
                onChangeText={setLatText}
                keyboardType="numbers-and-punctuation"
                editable={!saving}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Longitude"
                placeholderTextColor={palette.textTertiary}
                value={lngText}
                onChangeText={setLngText}
                keyboardType="numbers-and-punctuation"
                editable={!saving}
              />
            </View>

            <View style={styles.radiusBlock}>
              <Text style={styles.fieldLabel}>Allowed Radius (meters)</Text>
              <View style={styles.presetRow}>
                {RADIUS_PRESETS.map((r) => {
                  const active = radiusText.trim() === String(r);
                  return (
                    <Pressable
                      key={r}
                      onPress={() => setRadiusText(String(r))}
                      style={[styles.presetChip, active && styles.presetChipActive]}
                    >
                      <Text style={[styles.presetText, active && styles.presetTextActive]}>
                        {r}m
                      </Text>
                    </Pressable>
                  );
                })}
                <TextInput
                  style={[styles.input, { width: 76, paddingVertical: 6, textAlign: 'center' }]}
                  value={radiusText}
                  onChangeText={setRadiusText}
                  keyboardType="number-pad"
                  editable={!saving}
                />
              </View>
            </View>

            {formError ? <Text style={styles.formError}>{formError}</Text> : null}

            <PrimaryButton
              label={editing ? 'Save Changes' : 'Create Location'}
              onPress={saveLocation}
              loading={saving}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 4, paddingVertical: 2 },
  addBtn: { padding: 4 },
  content: { paddingHorizontal: 16 },
  locRow: { gap: 3 },
  locTitle: { fontSize: 15, fontWeight: '600', color: palette.text },
  locDesc: { fontSize: 13, color: palette.textSecondary },
  locMeta: { fontSize: 12, color: palette.textTertiary, marginTop: 2 },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.16)',
    justifyContent: 'flex-end'
  },
  sheetCard: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 10
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4
  },
  sheetTitle: { fontSize: 17, fontWeight: '600', color: palette.text },
  input: {
    backgroundColor: palette.canvas,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: palette.text
  },
  gpsActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2
  },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: palette.textSecondary },
  useGpsText: { fontSize: 13, fontWeight: '600', color: palette.accent },
  coordRow: { flexDirection: 'row', gap: 10 },
  radiusBlock: { gap: 6, marginTop: 2 },
  presetRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: palette.canvas,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border
  },
  presetChipActive: {
    backgroundColor: palette.accentSoft,
    borderColor: palette.accent
  },
  presetText: { fontSize: 13, fontWeight: '500', color: palette.textSecondary },
  presetTextActive: { color: palette.accent, fontWeight: '600' },
  formError: { fontSize: 13, color: palette.danger }
});
