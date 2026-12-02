import React from 'react';
import { Alert, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { palette } from '@/components/ui';

export interface PickedPhoto {
  uri: string;
  mimeType: string;
  aspectRatio?: number;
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
  async function takePhoto() {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Camera Permission Required',
          'Allow camera access in Settings so you can take a photo.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() }
          ]
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        exif: false
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        const aspectRatio =
          asset.width && asset.height ? asset.width / asset.height : undefined;
        onChange({
          uri: asset.uri,
          mimeType: asset.mimeType ?? 'image/jpeg',
          aspectRatio
        });
      }
    } catch {
      Alert.alert('Camera Unavailable', 'Could not open the camera on this device.');
    }
  }

  if (photo) {
    return (
      <View style={styles.previewContainer}>
        <Image
          source={{ uri: photo.uri }}
          style={[styles.previewImage, { aspectRatio: photo.aspectRatio ?? 4 / 3 }]}
          resizeMode="contain"
        />
        <View style={styles.previewActions}>
          <Pressable
            disabled={disabled}
            onPress={takePhoto}
            style={({ pressed }) => [styles.previewActionBtn, pressed && { opacity: 0.7 }]}
          >
            <Ionicons name="camera-outline" size={16} color={palette.accent} />
            <Text style={styles.previewActionText}>Retake</Text>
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
    <Pressable
      disabled={disabled}
      onPress={takePhoto}
      style={({ pressed }) => [styles.pickerTile, pressed && { backgroundColor: palette.surfaceSubtle }]}
    >
      <Ionicons name="camera-outline" size={24} color={palette.accent} />
      <Text style={styles.pickerTitle}>Take Photo</Text>
      <Text style={styles.pickerHint}>Capture photo with camera</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pickerTile: {
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 4
  },
  pickerTitle: { fontSize: 15, fontWeight: '600', color: palette.text, marginTop: 2 },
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
    backgroundColor: palette.surfaceSubtle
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
    gap: 6,
    paddingVertical: 12
  },
  previewActionText: { fontSize: 13, fontWeight: '600', color: palette.accent },
  previewDivider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
    backgroundColor: palette.border
  }
});
