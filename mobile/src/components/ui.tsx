import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StatusBar,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { resolveImageUrl } from '@/services/api';

/* Restrained Apple / Linear neutral palette */
export const palette = {
  canvas: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceSubtle: '#F8F8FA',
  border: '#E5E5EA',
  borderStrong: '#D1D1D6',
  text: '#1C1C1E',
  textSecondary: '#6E6E73',
  textTertiary: '#8E8E93',
  accent: '#007AFF',
  accentSoft: '#F0F7FF',
  success: '#15803D',
  warn: '#B45309',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2'
};

export function Screen({
  children,
  title,
  subtitle,
  left,
  right,
  edges = ['top', 'left', 'right', 'bottom'],
  surface = 'canvas'
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  edges?: ('top' | 'right' | 'bottom' | 'left')[];
  surface?: 'canvas' | 'white';
}) {
  return (
    <SafeAreaView
      edges={edges}
      style={[
        styles.screen,
        { backgroundColor: surface === 'white' ? palette.surface : palette.canvas }
      ]}
    >
      {title !== undefined || left || right ? (
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {left}
            <View style={{ flexShrink: 1 }}>
              {title !== undefined ? (
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {title}
                </Text>
              ) : null}
              {subtitle ? (
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>
          {right ? <View style={styles.headerRight}>{right}</View> : null}
        </View>
      ) : null}
      <View style={styles.body}>{children}</View>
    </SafeAreaView>
  );
}

const STATUS_META: Record<string, { label: string; color: string }> = {
  pending: { label: 'Pending Review', color: palette.warn },
  approved: { label: 'Approved · Awaiting Assignment', color: palette.accent },
  assigned: { label: 'Assigned', color: palette.accent },
  in_progress: { label: 'In Progress', color: palette.warn },
  work_submitted: { label: 'Work Submitted', color: palette.accent },
  completed: { label: 'Completed', color: palette.success },
  rejected: { label: 'Rejected', color: palette.danger }
};

export function StatusIndicator({ status, compact }: { status: string; compact?: boolean }) {
  const meta = STATUS_META[status] ?? { label: status.replace(/_/g, ' '), color: palette.textSecondary };
  const label = compact && status === 'approved' ? 'Approved' : meta.label;
  return (
    <View style={styles.statusWrap}>
      <View style={[styles.statusDot, { backgroundColor: meta.color }]} />
      <Text style={[styles.statusText, { color: meta.color }]}>{label}</Text>
    </View>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {right}
    </View>
  );
}

/** Apple-style inset grouped container with hairline dividers between rows. */
export function GroupedSection({
  children,
  style
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, style]}>
      {items.map((child, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 ? <View style={styles.dividerInset} /> : null}
          {child}
        </React.Fragment>
      ))}
    </View>
  );
}

export function GroupedRow({
  children,
  onPress,
  chevron,
  style
}: {
  children: React.ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  if (!onPress) {
    return <View style={[styles.groupRow, style]}>{children}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.groupRow,
        pressed && { backgroundColor: palette.surfaceSubtle },
        style
      ]}
    >
      <View style={{ flex: 1 }}>{children}</View>
      {chevron ? (
        <Ionicons name="chevron-forward" size={16} color={palette.textTertiary} style={{ marginLeft: 8 }} />
      ) : null}
    </Pressable>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmentTrack}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[styles.segmentItem, active && styles.segmentItemActive]}
          >
            <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading,
  disabled,
  icon
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const isDisabled = Boolean(disabled || loading);
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.primaryBtn,
        pressed && !isDisabled && { opacity: 0.85 },
        isDisabled && { opacity: 0.45 }
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" size="small" />
      ) : (
        <View style={styles.btnInner}>
          {icon ? <Ionicons name={icon} size={18} color="#FFFFFF" /> : null}
          <Text style={styles.primaryBtnLabel}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  loading,
  disabled,
  danger,
  icon
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  danger?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const isDisabled = Boolean(disabled || loading);
  const tint = danger ? palette.danger : palette.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.secondaryBtn,
        danger && { borderColor: '#FECACA', backgroundColor: palette.surface },
        pressed && !isDisabled && { backgroundColor: danger ? palette.dangerSoft : palette.surfaceSubtle },
        isDisabled && { opacity: 0.45 }
      ]}
    >
      {loading ? (
        <ActivityIndicator color={tint} size="small" />
      ) : (
        <View style={styles.btnInner}>
          {icon ? <Ionicons name={icon} size={18} color={tint} /> : null}
          <Text style={[styles.secondaryBtnLabel, { color: tint }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function EmptyState({
  icon = 'checkmark-circle-outline',
  title,
  body,
  action
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={28} color={palette.textTertiary} style={{ marginBottom: 4 }} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
      {action ? <View style={{ marginTop: 12 }}>{action}</View> : null}
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.empty}>
      <Ionicons name="alert-circle-outline" size={28} color={palette.danger} style={{ marginBottom: 4 }} />
      <Text style={styles.emptyTitle}>Unable to load</Text>
      <Text style={styles.emptyBody}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.7 }]}>
          <Text style={styles.retryLabel}>Try Again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <View style={styles.spinner}>
      <ActivityIndicator size="small" color={palette.textSecondary} />
      {label ? <Text style={styles.spinnerLabel}>{label}</Text> : null}
    </View>
  );
}

export function ZoomableImage({
  uri,
  height = 210,
  caption
}: {
  uri?: string | null;
  height?: number;
  caption?: string;
}) {
  const [open, setOpen] = useState(false);
  const resolved = resolveImageUrl(uri);
  if (!resolved) return null;

  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={({ pressed }) => [pressed && { opacity: 0.92 }]}>
        <View style={styles.imageFrame}>
          <Image source={{ uri: resolved }} style={[styles.image, { height }]} resizeMode="cover" />
          <View style={styles.zoomHint}>
            <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
          </View>
        </View>
        {caption ? <Text style={styles.imageCaption}>{caption}</Text> : null}
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.modalBackdrop}>
          <StatusBar barStyle="light-content" />
          <Pressable style={styles.modalClose} onPress={() => setOpen(false)} hitSlop={12}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
          <Image source={{ uri: resolved }} style={styles.modalImage} resizeMode="contain" />
        </View>
      </Modal>
    </>
  );
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: palette.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.border
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, marginRight: 8 },
  headerTitle: { fontSize: 18, fontWeight: '600', color: palette.text, letterSpacing: -0.3 },
  headerSubtitle: { fontSize: 12, color: palette.textSecondary, marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },

  statusWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 3.5 },
  statusText: { fontSize: 13, fontWeight: '500' },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: 20,
    marginBottom: 8
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: palette.textSecondary
  },

  group: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    overflow: 'hidden'
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13
  },
  dividerInset: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 14
  },

  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: '#E5E5EA',
    borderRadius: 9,
    padding: 2
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 7
  },
  segmentItemActive: {
    backgroundColor: palette.surface
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: palette.textSecondary
  },
  segmentLabelActive: {
    fontWeight: '600',
    color: palette.text
  },

  primaryBtn: {
    backgroundColor: palette.accent,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center'
  },
  primaryBtnLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  secondaryBtn: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center'
  },
  secondaryBtnLabel: { fontSize: 15, fontWeight: '600' },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 48,
    gap: 4
  },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: palette.text, textAlign: 'center' },
  emptyBody: { fontSize: 14, color: palette.textSecondary, textAlign: 'center', lineHeight: 20 },
  retryBtn: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong
  },
  retryLabel: { color: palette.accent, fontSize: 14, fontWeight: '600' },

  spinner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  spinnerLabel: { fontSize: 13, color: palette.textSecondary },

  imageFrame: {
    position: 'relative',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: palette.border
  },
  image: { width: '100%' },
  zoomHint: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 6,
    padding: 5
  },
  imageCaption: { fontSize: 12, color: palette.textSecondary, marginTop: 6 },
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
