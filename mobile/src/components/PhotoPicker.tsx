import React from 'react';
import { Alert, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { palette } from '@/components/ui';

export interface PickedPhoto {
  uri: string;
  mimeType: string;
}

export function PhotoPicker({
  photo,
  onChange,
  disabled
}: {
  photo: PickedPhoto | null;
  onChange: (photo: PickedPhoto | null) => void;
  disabled?: boolean;
}) {
  async function pick(source: 'camera' | 'library') {
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          source === 'camera' ? 'Camera Permission Required' : 'Photo Library Permission Required',
          source === 'camera'
            ? 'Allow camera access in Settings so you can take a photo.'
            : 'Allow photo library access in Settings so you can select an image.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() }
          ]
        );
        return;
      }

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        quality: 0.7,
        exif: false
      };

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        onChange({
          uri: asset.uri,
          mimeType: asset.mimeType ?? 'image/jpeg'
        });
      }
    } catch {
      Alert.alert(
        source === 'camera' ? 'Camera Unavailable' : 'Gallery Unavailable',
        source === 'camera'
          ? 'Could not open the camera on this device. Try choosing a photo from your library.'
          : 'Could not open your photo library.'
      );
    }
  }

  if (photo) {
    return (
      <View style={styles.previewContainer}>
        <Image source={{ uri: photo.uri }} style={styles.previewImage} resizeMode="cover" />
        <View style={styles.previewActions}>
          <Pressable
            disabled={disabled}
            onPress={() => pick('camera')}
            style={({ pressed }) => [styles.previewActionBtn, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="camera-outline" size={16} color={palette.accent} />
            <Text style={styles.previewActionText}>Retake</Text>
          </Pressable>
          <View style={styles.previewDivider} />
          <Pressable
            disabled={disabled}
            onPress={() => pick('library')}
            style={({ pressed }) => [styles.previewActionBtn, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="images-outline" size={16} color={palette.accent} />
            <Text style={styles.previewActionText}>Library</Text>
          </Pressable>
          <View style={styles.previewDivider} />
          <Pressable
            disabled={disabled}
            onPress={() => onChange(null)}
            style={({ pressed }) => [styles.previewActionBtn, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="trash-outline" size={16} color={palette.danger} />
            <Text style={[styles.previewActionText, { color: palette.danger }]}>Remove</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.pickerRow}>
      <Pressable
        disabled={disabled}
        onPress={() => pick('camera')}
        style={({ pressed }) => [styles.pickerTile, pressed && { backgroundColor: palette.surfaceSubtle }]}
      >
        <Ionicons name="camera-outline" size={22} color={palette.accent} />
        <Text style={styles.pickerTitle}>Take Photo</Text>
        <Text style={styles.pickerHint}>Use camera</Text>
      </Pressable>
      <Pressable
        disabled={disabled}
        onPress={() => pick('library')}
        style={({ pressed }) => [styles.pickerTile, pressed && { backgroundColor: palette.surfaceSubtle }]}
      >
        <Ionicons name="images-outline" size={22} color={palette.accent} />
        <Text style={styles.pickerTitle}>Photo Library</Text>
        <Text style={styles.pickerHint}>Choose existing</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pickerRow: { flexDirection: 'row', gap: 10 },
  pickerTile: {
    flex: 1,
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    borderRadius: 12,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 4
  },
  pickerTitle: { fontSize: 14, fontWeight: '600', color: palette.text, marginTop: 2 },
  pickerHint: { fontSize: 12, color: palette.textSecondary },
  previewContainer: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    overflow: 'hidden'
  },
  previewImage: {
    width: '100%',
    height: 220,
    backgroundColor: palette.border
  },
  previewActions: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border
  },
  previewActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12
  },
  previewActionText: { fontSize: 13, fontWeight: '600', color: palette.accent },
  previewDivider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
    backgroundColor: palette.border
  }
});
