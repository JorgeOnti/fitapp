import { redirect } from 'next/navigation';
import { TodayClient } from '@/components/today/TodayClient';
import { getToday } from '@/server/queries/today';

export default async function HomePage() {
  const data = await getToday();
  if (!data) redirect('/login');
  if (!data.profile.onboarded_at) redirect('/onboarding');
  return <TodayClient key={data.today} data={data} />;
}
