import { Redirect } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';

export default function AppIndex() {
  const { auth } = useAuth();
  if (!auth) return <Redirect href="/(auth)/sign-in" />;
  if (auth.user.role === 'student') return <Redirect href="/(app)/student/home" />;
  if (auth.user.role === 'contractor') return <Redirect href="/(app)/contractor/inbox" />;
  return <Redirect href="/(app)/worker/home" />;
}
