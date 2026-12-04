import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { resolveImageUrl } from '@/services/api';
import { openDirections } from '@/services/location';
import type { AiMetadata, LifecycleTimestamps, ReportStatus } from '@/types';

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

export const HEADER_OFFSET = 84;

export function useHeaderInset(): number {
  const insets = useSafeAreaInsets();
  return insets.top + HEADER_OFFSET;
}

export function EdgeFades({
  backgroundColor = palette.canvas,
  topHeight,
  bottomHeight
}: {
  backgroundColor?: string;
  topHeight?: number;
  bottomHeight?: number;
}) {
  const insets = useSafeAreaInsets();
  const isWhite = backgroundColor.toLowerCase() === '#ffffff';
  const rgb = isWhite ? '255, 255, 255' : '242, 242, 247';

  return (
    <>
      <LinearGradient
        pointerEvents="none"
        colors={[
          `rgba(${rgb}, 1)`,
          `rgba(${rgb}, 0.96)`,
          `rgba(${rgb}, 0.84)`,
          `rgba(${rgb}, 0.56)`,
          `rgba(${rgb}, 0.24)`,
          `rgba(${rgb}, 0.06)`,
          `rgba(${rgb}, 0)`
        ]}
        locations={[0, 0.36, 0.54, 0.7, 0.84, 0.94, 1]}
        style={[
          styles.topFade,
          { height: topHeight ?? insets.top + 92 }
        ]}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[
          `rgba(${rgb}, 0)`,
          `rgba(${rgb}, 0.06)`,
          `rgba(${rgb}, 0.24)`,
          `rgba(${rgb}, 0.56)`,
          `rgba(${rgb}, 0.84)`,
          `rgba(${rgb}, 0.96)`,
          `rgba(${rgb}, 1)`
        ]}
        locations={[0, 0.08, 0.2, 0.36, 0.54, 0.76, 1]}
        style={[
          styles.bottomFade,
          { height: bottomHeight ?? Math.max(insets.bottom, 16) + 68 }
        ]}
      />
    </>
  );
}

export function Screen({
  children,
  title,
  subtitle,
  left,
  right,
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
  const insets = useSafeAreaInsets();
  const bg = surface === 'white' ? palette.surface : palette.canvas;
  const hasHeader = title !== undefined || Boolean(left) || Boolean(right);

  return (
    <View style={[styles.screen, { backgroundColor: bg }]}>
      <View style={styles.body}>{children}</View>

      <EdgeFades
        backgroundColor={bg}
        topHeight={hasHeader ? insets.top + 92 : insets.top + 42}
      />

      {hasHeader ? (
        <View
          pointerEvents="box-none"
          style={[styles.headerOuter, { top: insets.top + 6 }]}
        >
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
        </View>
      ) : null}
    </View>
  );
}

export function getDisplayStatus(
  status: string,
  latestSubmissionStatus?: string | null
): string {
  if (status === 'in_progress' && latestSubmissionStatus === 'rejected') {
    return 'work_rejected';
  }
  return status;
}

const STATUS_META: Record<string, { label: string; color: string; step: number }> = {
  pending: { label: 'Reported · Pending Approval', color: palette.warn, step: 1 },
  approved: { label: 'Approved · Awaiting Assignment', color: palette.accent, step: 2 },
  assigned: { label: 'Worker Assigned', color: palette.accent, step: 3 },
  in_progress: { label: 'Cleaning Started', color: palette.warn, step: 4 },
  work_rejected: { label: 'Work Rejected · Resubmit Needed', color: palette.danger, step: 5 },
  work_submitted: { label: 'Cleaning Completed · Unverified', color: palette.accent, step: 5 },
  completed: { label: 'Verified', color: palette.success, step: 6 },
  rejected: { label: 'Report Rejected', color: palette.danger, step: 2 }
};

const COMPACT_STATUS_LABEL: Record<string, string> = {
  pending: 'Reported',
  approved: 'Approved',
  assigned: 'Worker Assigned',
  in_progress: 'Cleaning Started',
  work_rejected: 'Work Rejected',
  work_submitted: 'Cleaning Completed',
  completed: 'Verified',
  rejected: 'Report Rejected'
};

/** Picks the most recent milestone timestamp matching the report's current state. */
export function getLatestMilestoneTimestamp(
  status: string,
  t?: LifecycleTimestamps & { created_at?: string | null; updated_at?: string | null }
): string | null {
  if (!t) return null;
  const effective = getDisplayStatus(status, t.latest_submission_status);
  switch (effective) {
    case 'completed':
      return t.verified_at ?? t.cleaning_completed_at ?? t.updated_at ?? t.reported_at ?? null;
    case 'work_submitted':
      return t.cleaning_completed_at ?? t.updated_at ?? t.started_at ?? null;
    case 'work_rejected':
      return t.work_rejected_at ?? t.updated_at ?? t.started_at ?? null;
    case 'in_progress':
      return t.started_at ?? t.updated_at ?? t.assigned_at ?? null;
    case 'assigned':
      return t.assigned_at ?? t.updated_at ?? t.approved_at ?? null;
    case 'approved':
      return t.approved_at ?? t.updated_at ?? t.reported_at ?? null;
    case 'rejected':
      return t.rejected_at ?? t.updated_at ?? t.reported_at ?? null;
    case 'pending':
    default:
      return t.reported_at ?? t.created_at ?? null;
  }
}

export function StatusIndicator({
  status,
  latestSubmissionStatus,
  compact,
  timestamp
}: {
  status: string;
  latestSubmissionStatus?: string | null;
  compact?: boolean;
  timestamp?: string | null;
}) {
  const effective = getDisplayStatus(status, latestSubmissionStatus);
  const meta = STATUS_META[effective] ?? {
    label: effective.replace(/_/g, ' '),
    color: palette.textSecondary,
    step: 0
  };
  const label = compact ? (COMPACT_STATUS_LABEL[effective] ?? meta.label) : meta.label;
  const rel = timestamp ? formatRelativeTime(timestamp) : '';

  return (
    <View style={styles.statusWrap}>
      <View style={[styles.statusDot, { backgroundColor: meta.color }]} />
      <Text style={[styles.statusText, { color: meta.color }]} numberOfLines={1}>
        {label}
      </Text>
      {rel ? <Text style={styles.statusTime}>· {rel}</Text> : null}
    </View>
  );
}

/**
 * Silent 6-segment hairline progress indicator for list cards.
 * Communicates exact stage progression without pill badges or visual clutter.
 */
export function LifecycleProgressBar({
  status,
  latestSubmissionStatus
}: {
  status: ReportStatus | string;
  latestSubmissionStatus?: string | null;
}) {
  const effective = getDisplayStatus(status, latestSubmissionStatus);
  const meta = STATUS_META[effective] ?? { step: 1, color: palette.accent };

  return (
    <View style={styles.progressTrack} accessibilityLabel={`Stage ${meta.step} of 6`}>
      {[1, 2, 3, 4, 5, 6].map((idx) => {
        const filled = idx <= meta.step;
        return (
          <View
            key={idx}
            style={[
              styles.progressSegment,
              { backgroundColor: filled ? meta.color : palette.border }
            ]}
          />
        );
      })}
    </View>
  );
}

interface TimelineStep {
  key: string;
  label: string;
  detail?: string | null;
  timestamp?: string | null;
  state: 'done' | 'active' | 'pending' | 'rejected';
}

/** Vertical Apple-style lifecycle timeline with exact timestamps (no worker name). */
export function LifecycleTimeline({
  status,
  timeline
}: {
  status: ReportStatus | string;
  timeline: LifecycleTimestamps & { created_at?: string | null };
}) {
  const reportedAt = timeline.reported_at ?? timeline.created_at ?? null;
  const effective = getDisplayStatus(status, timeline.latest_submission_status);

  let steps: TimelineStep[];
  if (effective === 'rejected') {
    steps = [
      { key: 'reported', label: 'Reported', timestamp: reportedAt, state: 'done' },
      {
        key: 'rejected',
        label: 'Report Rejected',
        detail: timeline.report_rejection_remarks ?? null,
        timestamp: timeline.rejected_at ?? null,
        state: 'rejected'
      }
    ];
  } else if (effective === 'work_rejected') {
    steps = [
      { key: 'reported', label: 'Reported', timestamp: reportedAt, state: 'done' },
      { key: 'approved', label: 'Approved', timestamp: timeline.approved_at, state: 'done' },
      { key: 'assigned', label: 'Worker Assigned', timestamp: timeline.assigned_at, state: 'done' },
      { key: 'started', label: 'Cleaning Started', timestamp: timeline.started_at, state: 'done' },
      {
        key: 'work_rejected',
        label: 'Work Rejected',
        detail: timeline.work_rejection_remarks ?? null,
        timestamp: timeline.work_rejected_at ?? null,
        state: 'rejected'
      },
      { key: 'resubmit', label: 'Resubmit Cleaning', timestamp: null, state: 'active' },
      { key: 'verified', label: 'Verified', timestamp: null, state: 'pending' }
    ];
  } else {
    const stepIdx = STATUS_META[effective]?.step ?? 1;
    const raw: {
      key: string;
      order: number;
      label: string;
      timestamp?: string | null;
    }[] = [
      { key: 'reported', order: 1, label: 'Reported', timestamp: reportedAt },
      { key: 'approved', order: 2, label: 'Approved', timestamp: timeline.approved_at },
      { key: 'assigned', order: 3, label: 'Worker Assigned', timestamp: timeline.assigned_at },
      { key: 'started', order: 4, label: 'Cleaning Started', timestamp: timeline.started_at },
      { key: 'completed', order: 5, label: 'Cleaning Completed', timestamp: timeline.cleaning_completed_at },
      { key: 'verified', order: 6, label: 'Verified', timestamp: timeline.verified_at }
    ];

    steps = raw.map((item) => {
      let state: TimelineStep['state'] = 'pending';
      if (item.order <= stepIdx) {
        state = 'done';
      } else if (item.order === stepIdx + 1) {
        state = 'active';
      }
      return {
        key: item.key,
        label: item.label,
        timestamp: item.timestamp,
        state
      };
    });
  }

  return (
    <GroupedSection>
      <View style={styles.timelineWrap}>
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          const isDone = step.state === 'done';
          const isActive = step.state === 'active';
          const isRejected = step.state === 'rejected';
          const dotColor = isRejected
            ? palette.danger
            : status === 'completed' && isDone
            ? palette.success
            : isDone
            ? palette.accent
            : isActive
            ? palette.accent
            : palette.borderStrong;

          return (
            <View key={step.key} style={styles.timelineRow}>
              <View style={styles.timelineRail}>
                <View
                  style={[
                    styles.timelineDot,
                    isDone || isRejected
                      ? { backgroundColor: dotColor, borderColor: dotColor }
                      : isActive
                      ? { backgroundColor: palette.surface, borderColor: palette.accent, borderWidth: 2 }
                      : { backgroundColor: palette.surface, borderColor: palette.borderStrong, borderWidth: 1.5 }
                  ]}
                />
                {!isLast ? (
                  <View
                    style={[
                      styles.timelineLine,
                      isDone ? { backgroundColor: dotColor, opacity: 0.35 } : null
                    ]}
                  />
                ) : null}
              </View>

              <View style={[styles.timelineBody, !isLast && styles.timelineBodySpaced]}>
                <View style={styles.timelineTextCol}>
                  <Text
                    style={[
                      styles.timelineLabel,
                      (isDone || isActive) && { color: palette.text, fontWeight: '600' },
                      isRejected && { color: palette.danger, fontWeight: '600' }
                    ]}
                  >
                    {step.label}
                  </Text>
                  {step.detail && (isDone || isActive) ? (
                    <Text style={styles.timelineDetail}>{step.detail}</Text>
                  ) : null}
                </View>

                <Text
                  style={[
                    styles.timelineTime,
                    (isDone || isRejected) && step.timestamp ? { color: palette.textSecondary } : null
                  ]}
                >
                  {step.timestamp
                    ? formatTimestamp(step.timestamp)
                    : isDone
                    ? 'Recorded'
                    : isActive
                    ? 'In queue'
                    : 'Pending'}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </GroupedSection>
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

export function StatusFilterBar<T extends string>({
  options,
  value,
  onChange,
  counts
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  counts?: Partial<Record<T, number>>;
}) {
  return (
    <View style={styles.filterStrip}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterStripContent}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          const count = counts?.[opt.value];
          return (
            <Pressable
              key={opt.value}
              onPress={() => onChange(opt.value)}
              style={({ pressed }) => [
                styles.filterItem,
                active && styles.filterItemActive,
                pressed && !active && { backgroundColor: palette.surfaceSubtle }
              ]}
            >
              <Text style={[styles.filterLabel, active && styles.filterLabelActive]}>
                {opt.label}
                {typeof count === 'number' && count > 0 ? (
                  <Text style={[styles.filterCount, active && styles.filterCountActive]}>
                    {` · ${count}`}
                  </Text>
                ) : null}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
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
        isDisabled && { backgroundColor: '#93C5FD' }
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

export function ImageViewerModal({
  uri,
  visible,
  onClose
}: {
  uri: string | null;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  function resetTransform() {
    scale.value = withTiming(1);
    savedScale.value = 1;
    translateX.value = withTiming(0);
    translateY.value = withTiming(0);
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
  }

  function handleClose() {
    resetTransform();
    onClose();
  }

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.min(4, Math.max(1, savedScale.value * e.scale));
    })
    .onEnd(() => {
      if (scale.value <= 1.05) {
        scale.value = withTiming(1);
        savedScale.value = 1;
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      } else {
        savedScale.value = scale.value;
      }
    });

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      if (savedScale.value > 1) {
        translateX.value = savedTranslateX.value + e.translationX;
        translateY.value = savedTranslateY.value + e.translationY;
      }
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (savedScale.value > 1.1) {
        scale.value = withTiming(1);
        savedScale.value = 1;
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      } else {
        scale.value = withTiming(2.5);
        savedScale.value = 2.5;
      }
    });

  const composed = Gesture.Simultaneous(pinch, pan, doubleTap);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value }
    ]
  }));

  if (!uri) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <GestureHandlerRootView style={styles.modalBackdrop}>
        <StatusBar barStyle="dark-content" />
        <Pressable
          style={[styles.modalClose, { top: Math.max(insets.top + 12, 20) }]}
          onPress={handleClose}
          hitSlop={12}
          accessibilityLabel="Close image preview"
        >
          <Ionicons name="close" size={22} color={palette.text} />
        </Pressable>
        <GestureDetector gesture={composed}>
          <Animated.View style={[styles.modalImageWrap, animatedStyle]}>
            <Image source={{ uri }} style={styles.modalImage} resizeMode="contain" />
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

export function ZoomableImage({
  uri,
  caption,
  maxWidth = 220,
  maxHeight = 135
}: {
  uri?: string | null;
  height?: number;
  maxWidth?: number;
  maxHeight?: number;
  caption?: string;
}) {
  const [open, setOpen] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<number>(4 / 3);
  const resolved = resolveImageUrl(uri);

  useEffect(() => {
    if (!resolved) return;
    let active = true;
    Image.getSize(
      resolved,
      (w, h) => {
        if (active && w > 0 && h > 0) {
          setAspectRatio(w / h);
        }
      },
      () => {}
    );
    return () => {
      active = false;
    };
  }, [resolved]);

  if (!resolved) return null;

  const boxHeight = Math.min(maxHeight, maxWidth / aspectRatio);
  const boxWidth = boxHeight * aspectRatio;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.compactImageOuter, pressed && { opacity: 0.9 }]}
      >
        <View style={[styles.imageFrame, { width: boxWidth, height: boxHeight }]}>
          <Image
            source={{ uri: resolved }}
            style={styles.imageFill}
            resizeMode="cover"
            onLoad={(e) => {
              const src = e.nativeEvent?.source;
              if (src?.width && src?.height) {
                setAspectRatio(src.width / src.height);
              }
            }}
          />
          <View style={styles.zoomHint}>
            <Ionicons name="expand-outline" size={13} color="#FFFFFF" />
          </View>
        </View>
        {caption ? <Text style={styles.imageCaption}>{caption}</Text> : null}
      </Pressable>

      <ImageViewerModal uri={resolved} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function DirectionsButton({
  latitude,
  longitude,
  label
}: {
  latitude?: number | string | null;
  longitude?: number | string | null;
  label?: string;
}) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (latitude == null || longitude == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return (
    <Pressable
      onPress={() => openDirections(lat, lng, label)}
      style={({ pressed }) => [styles.directionsBtn, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name="navigate-outline" size={15} color={palette.accent} />
      <Text style={styles.directionsBtnText}>Get Directions</Text>
    </Pressable>
  );
}

export function AiAnalysisSection({
  data,
  compact = false
}: {
  data: AiMetadata;
  compact?: boolean;
}) {
  const status = data.ai_analysis_status ?? 'not_run';
  if (status === 'not_run') return null;

  if (status === 'processing') {
    return (
      <View style={styles.aiBox}>
        <View style={styles.aiRow}>
          <ActivityIndicator size="small" color={palette.accent} />
          <Text style={styles.aiMuted}>Analyzing photo for trash...</Text>
        </View>
      </View>
    );
  }

  if (status === 'manual_review' || status === 'failed' || data.ai_manual_review_required) {
    return (
      <View style={[styles.aiBox, styles.aiWarnBox]}>
        <View style={styles.aiHeaderRow}>
          <Ionicons name="eye-outline" size={15} color={palette.warn} />
          <Text style={[styles.aiTitle, { color: palette.warn }]}>Manual Review Required</Text>
        </View>
        <Text style={styles.aiBody}>
          {data.ai_manual_review_reason ||
            'AI could not confidently identify trash. Original photo is preserved for contractor review.'}
        </Text>
      </View>
    );
  }

  const dims =
    data.ai_dim_length_cm != null || data.ai_dim_width_cm != null || data.ai_dim_height_cm != null
      ? `${data.ai_dim_length_cm ?? '?'} × ${data.ai_dim_width_cm ?? '?'} × ${data.ai_dim_height_cm ?? '?'} cm`
      : null;
  const weight =
    data.ai_weight_min_kg != null && data.ai_weight_max_kg != null
      ? `${data.ai_weight_min_kg}–${data.ai_weight_max_kg} kg`
      : data.ai_weight_min_kg != null
        ? `${data.ai_weight_min_kg} kg`
        : null;
  const confidencePct =
    data.ai_confidence != null ? `${Math.round(Number(data.ai_confidence) * 100)}%` : null;

  return (
    <View style={styles.aiBox}>
      <View style={styles.aiHeaderRow}>
        <Ionicons name="sparkles-outline" size={14} color={palette.accent} />
        <Text style={styles.aiTitle}>
          AI Trash Analysis {confidencePct ? `· ${confidencePct}` : ''}
        </Text>
      </View>
      <View style={styles.aiMetaGrid}>
        {data.ai_trash_category ? (
          <Text style={styles.aiMetaItem}>
            <Text style={styles.aiMetaLabel}>Category: </Text>
            {data.ai_trash_category}
          </Text>
        ) : null}
        {data.ai_waste_type ? (
          <Text style={styles.aiMetaItem}>
            <Text style={styles.aiMetaLabel}>Type: </Text>
            {data.ai_waste_type}
          </Text>
        ) : null}
        {data.ai_estimated_quantity ? (
          <Text style={styles.aiMetaItem}>
            <Text style={styles.aiMetaLabel}>Est. Qty: </Text>
            {data.ai_estimated_quantity}
          </Text>
        ) : null}
        {dims ? (
          <Text style={styles.aiMetaItem}>
            <Text style={styles.aiMetaLabel}>Est. Size: </Text>
            {dims}
          </Text>
        ) : null}
        {!compact && weight ? (
          <Text style={styles.aiMetaItem}>
            <Text style={styles.aiMetaLabel}>Est. Weight: </Text>
            {weight}
          </Text>
        ) : null}
      </View>
      {!compact && data.ai_description ? (
        <Text style={styles.aiBody}>{data.ai_description}</Text>
      ) : null}
      <Text style={styles.aiFootnote}>Visual estimates only — not physically measured.</Text>
    </View>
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

export function formatTimestamp(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const timeStr = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (isToday) return `Today, ${timeStr}`;
  if (isYesterday) return `Yesterday, ${timeStr}`;

  const dateStr = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${dateStr}, ${timeStr}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1 },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 15
  },
  bottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 15
  },
  headerOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    zIndex: 20
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: palette.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, marginRight: 8 },
  headerTitle: { fontSize: 18, fontWeight: '600', color: palette.text, letterSpacing: -0.3 },
  headerSubtitle: { fontSize: 12, color: palette.textSecondary, marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },

  statusWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  statusDot: { width: 6.5, height: 6.5, borderRadius: 3.25 },
  statusText: { fontSize: 12.5, fontWeight: '500', flexShrink: 1 },
  statusTime: { fontSize: 12, color: palette.textTertiary, fontVariant: ['tabular-nums'] },

  progressTrack: {
    flexDirection: 'row',
    gap: 3,
    marginTop: 6
  },
  progressSegment: {
    flex: 1,
    height: 2.5,
    borderRadius: 1.5
  },

  timelineWrap: {
    paddingHorizontal: 14,
    paddingVertical: 14
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch'
  },
  timelineRail: {
    width: 18,
    alignItems: 'center',
    marginRight: 10
  },
  timelineDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    marginTop: 5
  },
  timelineLine: {
    flex: 1,
    width: 1.5,
    backgroundColor: palette.border,
    marginTop: 3,
    marginBottom: -3
  },
  timelineBody: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12
  },
  timelineBodySpaced: {
    paddingBottom: 14
  },
  timelineTextCol: { flex: 1 },
  timelineLabel: { fontSize: 14, color: palette.textTertiary, lineHeight: 19 },
  timelineDetail: { fontSize: 12, color: palette.textSecondary, marginTop: 1 },
  timelineTime: {
    fontSize: 12,
    color: palette.textTertiary,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
    textAlign: 'right'
  },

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

  filterStrip: {
    backgroundColor: 'transparent',
    marginHorizontal: -16,
    marginBottom: 10
  },
  filterStripContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
    paddingBottom: 4,
    gap: 8
  },
  filterItem: {
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  filterItemActive: {
    backgroundColor: palette.text,
    borderColor: palette.text
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: palette.textSecondary
  },
  filterLabelActive: {
    color: '#FFFFFF',
    fontWeight: '600'
  },
  filterCount: {
    fontSize: 12,
    color: palette.textTertiary,
    fontVariant: ['tabular-nums']
  },
  filterCountActive: {
    color: '#D1D1D6'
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

  compactImageOuter: {
    alignSelf: 'flex-start'
  },
  imageFrame: {
    position: 'relative',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: palette.surfaceSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border
  },
  imageFill: { width: '100%', height: '100%' },
  zoomHint: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 6,
    padding: 4
  },
  imageCaption: { fontSize: 12, color: palette.textSecondary, marginTop: 6 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: palette.canvas,
    justifyContent: 'center',
    alignItems: 'center'
  },
  modalClose: {
    position: 'absolute',
    right: 16,
    zIndex: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2
  },
  modalImageWrap: {
    width: '100%',
    height: '82%',
    justifyContent: 'center',
    alignItems: 'center'
  },
  modalImage: { width: '100%', height: '100%' },
  directionsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: palette.accentSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#BFDBFE'
  },
  directionsBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.accent
  },
  aiBox: {
    backgroundColor: palette.surfaceSubtle,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: 12,
    gap: 6
  },
  aiWarnBox: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A'
  },
  aiHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  aiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  aiTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.text
  },
  aiMuted: {
    fontSize: 13,
    color: palette.textSecondary
  },
  aiMetaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  aiMetaItem: {
    fontSize: 13,
    color: palette.text
  },
  aiMetaLabel: {
    color: palette.textSecondary,
    fontWeight: '500'
  },
  aiBody: {
    fontSize: 13,
    color: palette.textSecondary,
    lineHeight: 18
  },
  aiFootnote: {
    fontSize: 11,
    color: palette.textTertiary
  }
});
