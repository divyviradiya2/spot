import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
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
import { captureCurrentGps, haversineDistanceMeters } from '@/services/location';
import type { GpsCapture, Location } from '@/types';
import {
  ErrorView,
  GroupedRow,
  GroupedSection,
  PrimaryButton,
  Screen,
  SectionHeader,
  Spinner,
  palette,
  useHeaderInset
} from '@/components/ui';
import { PhotoPicker, type PickedPhoto } from '@/components/PhotoPicker';

interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export default function NewReportScreen() {
  const { auth } = useAuth();
  const insets = useSafeAreaInsets();
  const headerInset = useHeaderInset();
  const token = auth?.token ?? '';

  const [locations, setLocations] = useState<Location[] | null>(null);
  const [locationId, setLocationId] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [containerHeight, setContainerHeight] = useState(600);
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [gps, setGps] = useState<GpsCapture | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const containerRef = useRef<ComponentRef<typeof View>>(null);
  const triggerRef = useRef<ComponentRef<typeof View>>(null);

  const loadLocations = useCallback(() => {
    setLoadError(null);
    api
      .getLocations(token)
      .then((r) => setLocations(r.locations))
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : 'Could not load locations.'));
  }, [token]);

  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  const selectedLocation = locations?.find((l) => l.id === locationId) ?? null;
  const trimmedDesc = description.trim();

  const distanceM =
    gps && selectedLocation?.latitude != null && selectedLocation?.longitude != null
      ? haversineDistanceMeters(
          gps.latitude,
          gps.longitude,
          Number(selectedLocation.latitude),
          Number(selectedLocation.longitude)
        )
      : null;
  const allowedRadiusM = selectedLocation?.allowed_radius_m ?? 50;
  const canSubmit = Boolean(
    photo && locationId && trimmedDesc.length >= 5 && gps && !gpsLoading && !submitting
  );

  const refreshGps = useCallback(async () => {
    setGpsLoading(true);
    setGpsError(null);
    const res = await captureCurrentGps();
    if (res.ok) {
      setGps(res.gps);
    } else {
      setGps(null);
      setGpsError(res.message);
    }
    setGpsLoading(false);
  }, []);

  function handlePhotoChange(nextPhoto: PickedPhoto | null) {
    setPhoto(nextPhoto);
    if (nextPhoto) {
      void refreshGps();
    } else {
      setGps(null);
      setGpsError(null);
    }
  }

  function openDropdown() {
    if (submitting || !locations?.length) return;
    if (!triggerRef.current || !containerRef.current) return;
    triggerRef.current.measureLayout(
      containerRef.current,
      (x, y, width, height) => {
        setAnchor({ x, y, width, height });
        setDropdownOpen(true);
      },
      () => {}
    );
  }

  async function onSubmit() {
    if (!photo || !locationId || trimmedDesc.length < 5 || !gps) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const imageUrl = await api.uploadImage(token, photo.uri, photo.mimeType);
      await api.createReport(token, {
        locationId,
        description: trimmedDesc,
        imageUrl,
        gps
      });
      router.replace('/(app)/student/home');
    } catch (e) {
      setSubmitError(e instanceof ApiError ? e.message : 'Could not submit the report. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <View
      ref={containerRef}
      style={{ flex: 1 }}
      onLayout={(e) => setContainerHeight(e.nativeEvent.layout.height)}
    >
      <Screen
        title="New Report"
        edges={['top', 'left', 'right']}
        left={
          <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={palette.accent} />
          </Pressable>
        }
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingTop: headerInset, paddingBottom: 96 + insets.bottom }
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {loadError ? (
              <ErrorView message={loadError} onRetry={loadLocations} />
            ) : !locations ? (
              <Spinner label="Loading campus locations…" />
            ) : (
              <>
                <SectionHeader title="Location" />
                {locations.length === 0 ? (
                  <GroupedSection>
                    <GroupedRow>
                      <Text style={styles.emptyHint}>No campus locations configured yet.</Text>
                    </GroupedRow>
                  </GroupedSection>
                ) : (
                  <View ref={triggerRef} collapsable={false}>
                    <GroupedSection>
                      <GroupedRow onPress={openDropdown}>
                        <View style={styles.locRow}>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.triggerTitle,
                                !selectedLocation && { color: palette.textTertiary, fontWeight: '400' }
                              ]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {selectedLocation ? selectedLocation.name : 'Select a campus location'}
                            </Text>
                            {selectedLocation?.description ? (
                              <Text style={styles.locDesc} numberOfLines={1} ellipsizeMode="tail">
                                {selectedLocation.description}
                              </Text>
                            ) : null}
                          </View>
                          <Ionicons
                            name={dropdownOpen ? 'chevron-up' : 'chevron-down'}
                            size={18}
                            color={palette.textSecondary}
                          />
                        </View>
                      </GroupedRow>
                    </GroupedSection>
                  </View>
                )}

                <SectionHeader title="Photo of Issue" />
                <PhotoPicker photo={photo} onChange={handlePhotoChange} disabled={submitting} />

                {photo ? (
                  <View style={styles.gpsCard}>
                    <View style={styles.gpsHeader}>
                      <Ionicons
                        name={gpsError ? 'location-outline' : 'navigate-circle-outline'}
                        size={16}
                        color={
                          gpsError
                            ? palette.danger
                            : distanceM !== null && distanceM > allowedRadiusM
                              ? palette.warn
                              : palette.accent
                        }
                      />
                      <Text style={styles.gpsTitle}>
                        {gpsLoading
                          ? 'Capturing GPS location…'
                          : gpsError
                            ? 'GPS Verification Needed'
                            : gps
                              ? `GPS Captured (±${Math.round(gps.accuracyM)}m)`
                              : 'Waiting for GPS'}
                      </Text>
                      {!gpsLoading ? (
                        <Pressable onPress={refreshGps} hitSlop={8}>
                          <Text style={styles.gpsRetry}>Retry GPS</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {gpsError ? <Text style={styles.gpsSubError}>{gpsError}</Text> : null}
                    {!gpsError && gps && distanceM !== null ? (
                      <Text
                        style={[
                          styles.gpsSub,
                          distanceM > allowedRadiusM && { color: palette.warn }
                        ]}
                      >
                        {distanceM <= allowedRadiusM
                          ? `Within permitted area (${Math.round(distanceM)}m / ${allowedRadiusM}m)`
                          : `Outside permitted area (${Math.round(distanceM)}m away, limit ${allowedRadiusM}m)`}
                      </Text>
                    ) : null}
                    {!gpsError && gps && selectedLocation && selectedLocation.latitude == null ? (
                      <Text style={[styles.gpsSub, { color: palette.warn }]}>
                        This location has no coordinates configured yet.
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                <SectionHeader
                  title="Description"
                  right={
                    trimmedDesc.length > 0 && trimmedDesc.length < 5 ? (
                      <Text style={styles.charHint}>At least 5 characters</Text>
                    ) : null
                  }
                />
                <View style={styles.textAreaWrap}>
                  <TextInput
                    style={styles.textArea}
                    placeholder="Describe what needs cleaning (e.g., coffee spill near east study tables)…"
                    placeholderTextColor={palette.textTertiary}
                    value={description}
                    onChangeText={setDescription}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    editable={!submitting}
                  />
                </View>

                {submitError ? (
                  <View style={styles.errorBanner}>
                    <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                    <Text style={styles.errorText}>{submitError}</Text>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>

        {!loadError && locations ? (
          <View
            pointerEvents="box-none"
            style={[styles.floatingBarWrap, { bottom: Math.max(insets.bottom, 12) + 8 }]}
          >
            <View style={canSubmit ? styles.floatingShadow : styles.floatingFlat}>
              <PrimaryButton
                label="Submit Report"
                onPress={onSubmit}
                loading={submitting}
                disabled={!canSubmit}
              />
            </View>
          </View>
        ) : null}
      </Screen>

      {dropdownOpen && anchor ? (
          <Pressable style={styles.overlayBackdrop} onPress={() => setDropdownOpen(false)}>
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[
                styles.menuCard,
                {
                  top: anchor.y,
                  left: anchor.x,
                  width: anchor.width,
                  maxHeight: Math.min(340, Math.max(180, containerHeight - anchor.y - insets.bottom - 16))
                }
              ]}
            >
              <ScrollView bounces={false} showsVerticalScrollIndicator>
                {(locations ?? []).map((loc, idx) => {
                  const selected = locationId === loc.id;
                  return (
                    <View key={loc.id}>
                      {idx > 0 ? <View style={styles.menuDivider} /> : null}
                      <Pressable
                        onPress={() => {
                          setLocationId(loc.id);
                          setDropdownOpen(false);
                        }}
                        style={({ pressed }) => [
                          styles.menuItem,
                          selected && { backgroundColor: palette.accentSoft },
                          pressed && !selected && { backgroundColor: palette.surfaceSubtle }
                        ]}
                      >
                        <View style={styles.locRow}>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[styles.locName, selected && { color: palette.accent }]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {loc.name}
                            </Text>
                            {loc.description ? (
                              <Text style={styles.locDesc} numberOfLines={1} ellipsizeMode="tail">
                                {loc.description}
                              </Text>
                            ) : null}
                          </View>
                          {selected ? (
                            <Ionicons name="checkmark" size={18} color={palette.accent} />
                          ) : null}
                        </View>
                      </Pressable>
                    </View>
                  );
                })}
              </ScrollView>
            </Pressable>
          </Pressable>
        ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 4, paddingVertical: 2 },
  content: { paddingHorizontal: 16, paddingBottom: 36, flexGrow: 1 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  triggerTitle: { fontSize: 15, fontWeight: '600', color: palette.text },
  locName: { fontSize: 15, fontWeight: '600', color: palette.text },
  locDesc: { fontSize: 12.5, color: palette.textSecondary, marginTop: 2 },
  emptyHint: { fontSize: 14, color: palette.textSecondary },
  overlayBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.12)',
    zIndex: 50
  },
  menuCard: {
    position: 'absolute',
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8
  },
  menuItem: {
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 14
  },
  charHint: { fontSize: 12, color: palette.warn },
  gpsCard: {
    marginTop: 10,
    backgroundColor: palette.surface,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4
  },
  gpsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gpsTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: palette.text },
  gpsRetry: { fontSize: 13, fontWeight: '600', color: palette.accent },
  gpsSub: { fontSize: 12, color: palette.textSecondary, paddingLeft: 22 },
  gpsSubError: { fontSize: 12, color: palette.danger, paddingLeft: 22 },
  textAreaWrap: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: 12
  },
  textArea: {
    fontSize: 15,
    color: palette.text,
    minHeight: 96,
    lineHeight: 21
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 4
  },
  errorText: { flex: 1, fontSize: 13, color: palette.danger, lineHeight: 18 },
  floatingBarWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 20
  },
  floatingFlat: {
    borderRadius: 10
  },
  floatingShadow: {
    borderRadius: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4
  }
});
