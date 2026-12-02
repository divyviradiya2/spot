import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';

export default function ContractorLayout() {
  const { auth } = useAuth();
  if (!auth) return <Redirect href="/(auth)/sign-in" />;
  if (auth.user.role !== 'contractor') return <Redirect href="/(app)" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
