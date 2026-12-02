import { useCallback, useEffect, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { api, ApiError } from '@/services/api';
import type { Location } from '@/types';
import {
  ErrorView,
  GroupedRow,
  GroupedSection,
  PrimaryButton,
  Screen,
  SectionHeader,
  Spinner,
  palette
} from '@/components/ui';
import { PhotoPicker, type PickedPhoto } from '@/components/PhotoPicker';

export default function NewReportScreen() {
  const { auth } = useAuth();
  const token = auth?.token ?? '';

  const [locations, setLocations] = useState<Location[] | null>(null);
  const [locationId, setLocationId] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
  const canSubmit = Boolean(photo && locationId && trimmedDesc.length >= 5 && !submitting);

  async function onSubmit() {
    if (!photo || !locationId || trimmedDesc.length < 5) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const imageUrl = await api.uploadImage(token, photo.uri, photo.mimeType);
      await api.createReport(token, {
        locationId,
        description: trimmedDesc,
        imageUrl
      });
      router.replace('/(app)/student/home');
    } catch (e) {
      setSubmitError(e instanceof ApiError ? e.message : 'Could not submit the report. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <Screen
      title="New Report"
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
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
                <>
                  <GroupedSection>
                    <GroupedRow
                      onPress={() => {
                        if (!submitting) setDropdownOpen((v) => !v);
                      }}
                    >
                      <View style={styles.locRow}>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.dropdownTriggerText,
                              !selectedLocation && { color: palette.textTertiary, fontWeight: '400' }
                            ]}
                            numberOfLines={1}
                          >
                            {selectedLocation ? selectedLocation.name : 'Select a campus location'}
                          </Text>
                          {selectedLocation?.description ? (
                            <Text style={styles.locDesc} numberOfLines={1}>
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

                  {dropdownOpen ? (
                    <View style={styles.dropdownMenuWrap}>
                      <GroupedSection>
                        <ScrollView nestedScrollEnabled style={styles.dropdownScroll}>
                          {locations.map((loc, idx) => {
                            const selected = locationId === loc.id;
                            return (
                              <View key={loc.id}>
                                {idx > 0 ? <View style={styles.dropdownDivider} /> : null}
                                <GroupedRow
                                  onPress={() => {
                                    setLocationId(loc.id);
                                    setDropdownOpen(false);
                                  }}
                                  style={selected ? { backgroundColor: palette.accentSoft } : undefined}
                                >
                                  <View style={styles.locRow}>
                                    <View style={{ flex: 1 }}>
                                      <Text style={[styles.locName, selected && { color: palette.accent }]}>
                                        {loc.name}
                                      </Text>
                                      {loc.description ? (
                                        <Text style={styles.locDesc}>{loc.description}</Text>
                                      ) : null}
                                    </View>
                                    {selected ? (
                                      <Ionicons name="checkmark" size={18} color={palette.accent} />
                                    ) : null}
                                  </View>
                                </GroupedRow>
                              </View>
                            );
                          })}
                        </ScrollView>
                      </GroupedSection>
                    </View>
                  ) : null}
                </>
              )}

              <SectionHeader title="Photo of Issue" />
              <PhotoPicker photo={photo} onChange={setPhoto} disabled={submitting} />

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

              <View style={styles.submitWrap}>
                <PrimaryButton
                  label="Submit Report"
                  onPress={onSubmit}
                  loading={submitting}
                  disabled={!canSubmit}
                />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: { paddingRight: 4, paddingVertical: 2 },
  content: { paddingHorizontal: 16, paddingBottom: 36, flexGrow: 1 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dropdownTriggerText: { fontSize: 15, fontWeight: '600', color: palette.text },
  dropdownMenuWrap: { marginTop: 6 },
  dropdownScroll: { maxHeight: 240 },
  dropdownDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 14
  },
  locName: { fontSize: 15, fontWeight: '600', color: palette.text },
  locDesc: { fontSize: 13, color: palette.textSecondary, marginTop: 1 },
  emptyHint: { fontSize: 14, color: palette.textSecondary },
  charHint: { fontSize: 12, color: palette.warn },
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
  submitWrap: { marginTop: 20 }
});
