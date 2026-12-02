import { Component, ReactNode, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';

import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { palette } from '@/components/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});

class CrashScreen extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(err: unknown) {
    return { error: err instanceof Error ? (err.stack ?? err.message) : String(err) };
  }
  render() {
    if (this.state.error) {
      return (
        <View style={styles.debug}>
          <Text style={styles.debugTitle}>Unexpected Error</Text>
          <Text style={styles.debugBody}>{this.state.error}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

function RootNavigator() {
  const { auth, ready } = useAuth();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="small" color={palette.textSecondary} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={Boolean(auth)}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!auth}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <CrashScreen>
        <RootNavigator />
      </CrashScreen>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.canvas
  },
  debug: { flex: 1, padding: 24, justifyContent: 'center', gap: 8, backgroundColor: palette.canvas },
  debugTitle: { fontSize: 16, fontWeight: '600', color: palette.danger },
  debugBody: { fontSize: 12, color: palette.textSecondary, fontFamily: 'monospace', lineHeight: 18 }
});
