import { Stack } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';

export default function AppLayout() {
  const { auth } = useAuth();
  const role = auth?.user.role;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={role === 'student'}>
        <Stack.Screen name="student" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'contractor'}>
        <Stack.Screen name="contractor" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'worker'}>
        <Stack.Screen name="worker" />
      </Stack.Protected>
      <Stack.Screen name="index" />
    </Stack>
  );
}
