import { Redirect } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';

export default function AppIndex() {
  const { auth } = useAuth();
  if (!auth) return null;
  if (auth.user.role === 'student') return <Redirect href="/student/home" />;
  if (auth.user.role === 'contractor') return <Redirect href="/contractor/inbox" />;
  return <Redirect href="/worker/home" />;
}
