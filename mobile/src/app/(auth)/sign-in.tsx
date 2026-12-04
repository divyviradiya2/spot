import { ComponentRef, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { ApiError } from '@/services/api';
import { PrimaryButton, palette } from '@/components/ui';
import { AppName } from '@/constants';

export default function SignInScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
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
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.container}>
            <View style={styles.brandBlock}>
              <View style={styles.brandBadge}>
                <Ionicons name="shield-checkmark-outline" size={22} color={palette.accent} />
              </View>
              <Text style={styles.title}>{AppName}</Text>
              <Text style={styles.subtitle}>
                Campus sanitation reporting & task management
              </Text>
            </View>

            <View style={styles.formGroup}>
              <View
                style={[
                  styles.fieldRow,
                  focusedField === 'email' && styles.fieldRowFocused
                ]}
              >
                <View style={styles.fieldHeader}>
                  <Ionicons
                    name="mail-outline"
                    size={13}
                    color={focusedField === 'email' ? palette.accent : palette.textTertiary}
                  />
                  <Text
                    style={[
                      styles.fieldLabel,
                      focusedField === 'email' && styles.fieldLabelFocused
                    ]}
                  >
                    Email
                  </Text>
                </View>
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
                  textContentType="emailAddress"
                  returnKeyType="next"
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField((f) => (f === 'email' ? null : f))}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  editable={!submitting}
                />
              </View>

              <View style={styles.divider} />

              <View
                style={[
                  styles.fieldRow,
                  focusedField === 'password' && styles.fieldRowFocused
                ]}
              >
                <View style={styles.fieldHeader}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={13}
                    color={focusedField === 'password' ? palette.accent : palette.textTertiary}
                  />
                  <Text
                    style={[
                      styles.fieldLabel,
                      focusedField === 'password' && styles.fieldLabelFocused
                    ]}
                  >
                    Password
                  </Text>
                </View>
                <View style={styles.passwordWrap}>
                  <TextInput
                    ref={passwordRef}
                    style={[styles.input, { flex: 1 }]}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Enter your password"
                    placeholderTextColor={palette.textTertiary}
                    secureTextEntry={!showPassword}
                    autoComplete="password"
                    textContentType="password"
                    returnKeyType="go"
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField((f) => (f === 'password' ? null : f))}
                    onSubmitEditing={onSubmit}
                    editable={!submitting}
                  />
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={10}
                    style={styles.eyeBtn}
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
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
                <Ionicons name="alert-circle" size={16} color={palette.danger} />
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

            <View style={styles.roleFooter}>
              <Text style={styles.footnote}>
                Sign in with your Student, Contractor, or Worker credentials.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.canvas },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32
  },
  container: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center'
  },
  brandBlock: {
    marginBottom: 24,
    paddingHorizontal: 2
  },
  brandBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: palette.text,
    letterSpacing: -0.6
  },
  subtitle: {
    fontSize: 15,
    color: palette.textSecondary,
    marginTop: 4,
    lineHeight: 21
  },
  formGroup: {
    backgroundColor: palette.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    overflow: 'hidden'
  },
  fieldRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 5
  },
  fieldRowFocused: {
    backgroundColor: palette.surfaceSubtle
  },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary
  },
  fieldLabelFocused: {
    color: palette.accent
  },
  input: {
    fontSize: 16,
    color: palette.text,
    paddingVertical: 3
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  eyeBtn: {
    paddingLeft: 10,
    paddingVertical: 4
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 16
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: palette.dangerSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#FECACA'
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: palette.danger,
    lineHeight: 18
  },
  submitWrap: {
    marginTop: 18
  },
  roleFooter: {
    marginTop: 20,
    alignItems: 'center'
  },
  footnote: {
    fontSize: 12,
    color: palette.textTertiary,
    textAlign: 'center',
    lineHeight: 17
  }
});
