import { ComponentRef, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/hooks/useAuth';
import { ApiError } from '@/services/api';
import { PrimaryButton, palette } from '@/components/ui';
import { AppName } from '@/constants';

export default function SignInScreen() {
  const { signIn } = useAuth();
  const { height } = useWindowDimensions();
  const isCompact = height < 700;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !submitting;

  async function onSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? e.message
          : 'Could not sign in. Check your connection and try again.';
      Alert.alert('Sign In Failed', msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            isCompact && { paddingVertical: 18 }
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.container}>
            <View style={[styles.brandBlock, isCompact && { marginBottom: 20 }]}>
              <View style={styles.brandIcon}>
                <Ionicons name="shield-checkmark" size={24} color="#FFFFFF" />
              </View>
              <Text style={styles.title}>{AppName}</Text>
              <Text style={styles.subtitle}>
                Campus cleaning reporting & operations
              </Text>
            </View>

            <View style={styles.formCard}>
              <View
                style={[
                  styles.fieldRow,
                  focusedField === 'email' && styles.fieldRowFocused
                ]}
              >
                <Text
                  style={[
                    styles.fieldLabel,
                    focusedField === 'email' && styles.fieldLabelFocused
                  ]}
                >
                  Email
                </Text>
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
                <Text
                  style={[
                    styles.fieldLabel,
                    focusedField === 'password' && styles.fieldLabelFocused
                  ]}
                >
                  Password
                </Text>
                <View style={styles.passwordWrap}>
                  <TextInput
                    ref={passwordRef}
                    style={[styles.input, { flex: 1 }]}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Enter password"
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
                    hitSlop={12}
                    style={styles.eyeBtn}
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color={palette.textSecondary}
                    />
                  </Pressable>
                </View>
              </View>
            </View>

            <View style={styles.submitWrap}>
              <PrimaryButton
                label="Sign In"
                onPress={onSubmit}
                loading={submitting}
                disabled={!canSubmit}
              />
            </View>

            <Text style={styles.footnote}>
              Student · Contractor · Worker
            </Text>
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
    alignItems: 'center',
    marginBottom: 28
  },
  brandIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: palette.accent,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3
  },
  title: {
    fontSize: 30,
    fontWeight: '700',
    color: palette.text,
    letterSpacing: -0.7
  },
  subtitle: {
    fontSize: 14,
    color: palette.textSecondary,
    marginTop: 4,
    textAlign: 'center'
  },
  formCard: {
    backgroundColor: palette.surface,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    overflow: 'hidden'
  },
  fieldRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 4
  },
  fieldRowFocused: {
    backgroundColor: palette.surfaceSubtle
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
    paddingVertical: 4
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  eyeBtn: {
    paddingLeft: 12,
    paddingVertical: 4
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 16
  },
  submitWrap: {
    marginTop: 18
  },
  footnote: {
    marginTop: 18,
    fontSize: 12,
    fontWeight: '500',
    color: palette.textTertiary,
    textAlign: 'center',
    letterSpacing: 0.3
  }
});
