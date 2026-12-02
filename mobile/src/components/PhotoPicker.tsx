import React, { useState } from 'react';
import { Alert, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { ImageViewerModal, palette } from '@/components/ui';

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
  const [viewerOpen, setViewerOpen] = useState(false);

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
    const ratio = photo.aspectRatio ?? 4 / 3;
    const boxHeight = Math.min(92, 128 / ratio);
    const boxWidth = boxHeight * ratio;
    return (
      <>
        <View style={styles.previewCard}>
          <Pressable
            onPress={() => setViewerOpen(true)}
            style={({ pressed }) => [styles.thumbWrap, { width: boxWidth, height: boxHeight }, pressed && { opacity: 0.9 }]}
          >
            <Image
              source={{ uri: photo.uri }}
              style={styles.previewImage}
              resizeMode="cover"
            />
            <View style={styles.zoomHint}>
              <Ionicons name="expand-outline" size={12} color="#FFFFFF" />
            </View>
          </Pressable>

          <View style={styles.sideMeta}>
            <Text style={styles.readyTitle}>Photo attached</Text>
            <Text style={styles.readySub}>Tap photo to preview & zoom</Text>
            <View style={styles.actionRow}>
              <Pressable
                disabled={disabled}
                onPress={takePhoto}
                style={({ pressed }) => [styles.actionChip, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="camera-outline" size={14} color={palette.accent} />
                <Text style={styles.actionText}>Retake</Text>
              </Pressable>
              <Pressable
                disabled={disabled}
                onPress={() => onChange(null)}
                style={({ pressed }) => [styles.actionChip, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="trash-outline" size={14} color={palette.danger} />
                <Text style={[styles.actionText, { color: palette.danger }]}>Remove</Text>
              </Pressable>
            </View>
          </View>
        </View>

        <ImageViewerModal
          uri={photo.uri}
          visible={viewerOpen}
          onClose={() => setViewerOpen(false)}
        />
      </>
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
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: 10
  },
  thumbWrap: {
    position: 'relative',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: palette.surfaceSubtle
  },
  previewImage: {
    width: '100%',
    height: '100%'
  },
  zoomHint: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 5,
    padding: 3
  },
  sideMeta: {
    flex: 1,
    gap: 3
  },
  readyTitle: { fontSize: 14, fontWeight: '600', color: palette.text },
  readySub: { fontSize: 12, color: palette.textSecondary },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 6
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4
  },
  actionText: { fontSize: 13, fontWeight: '600', color: palette.accent }
});
