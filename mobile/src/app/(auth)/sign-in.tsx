import { ComponentRef, useRef, useState } from 'react';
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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { ApiError } from '@/services/api';
import { EdgeFades, PrimaryButton, palette } from '@/components/ui';
import { AppName } from '@/constants';

export default function SignInScreen() {
  const { signIn } = useAuth();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !submitting;

  async function onSubmit() {
    if (!canSubmit) return;
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : 'Could not sign in. Check your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.container}>
            <View style={styles.brandBlock}>
              <Text style={styles.title}>{AppName}</Text>
              <Text style={styles.subtitle}>
                Campus sanitation reporting & task management
              </Text>
            </View>

            <View style={styles.formGroup}>
              <View style={styles.fieldRow}>
                <Text style={styles.fieldLabel}>Email</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="name@campus.edu"
                  placeholderTextColor={palette.textTertiary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  autoComplete="email"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  editable={!submitting}
                />
              </View>
              <View style={styles.divider} />
              <View style={styles.fieldRow}>
                <Text style={styles.fieldLabel}>Password</Text>
                <View style={styles.passwordWrap}>
                  <TextInput
                    ref={passwordRef}
                    style={[styles.input, { flex: 1 }]}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Required"
                    placeholderTextColor={palette.textTertiary}
                    secureTextEntry={!showPassword}
                    autoComplete="password"
                    returnKeyType="go"
                    onSubmitEditing={onSubmit}
                    editable={!submitting}
                  />
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={10}
                    style={styles.eyeBtn}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={palette.textTertiary}
                    />
                  </Pressable>
                </View>
              </View>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.submitWrap}>
              <PrimaryButton
                label="Sign In"
                onPress={onSubmit}
                loading={submitting}
                disabled={!canSubmit}
              />
            </View>

            <Text style={styles.footnote}>
              Sign in with your assigned Student, Contractor, or Worker account.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <EdgeFades topHeight={insets.top + 36} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.canvas },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 32 },
  container: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center'
  },
  brandBlock: { marginBottom: 28, paddingHorizontal: 4 },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: palette.text,
    letterSpacing: -0.5
  },
  subtitle: {
    fontSize: 15,
    color: palette.textSecondary,
    marginTop: 4,
    lineHeight: 20
  },
  formGroup: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    overflow: 'hidden'
  },
  fieldRow: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 4
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: palette.textSecondary
  },
  input: {
    fontSize: 16,
    color: palette.text,
    paddingVertical: 4
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  eyeBtn: { paddingLeft: 8, paddingVertical: 4 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 14
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 4
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: palette.danger,
    lineHeight: 18
  },
  submitWrap: { marginTop: 20 },
  footnote: {
    marginTop: 16,
    fontSize: 12,
    color: palette.textTertiary,
    textAlign: 'center',
    lineHeight: 17
  }
});
