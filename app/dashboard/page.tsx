import type { Viewport } from 'next';
import { redirect } from 'next/navigation';
import { demoMode, getState, member } from '@/lib/backend';
import { Dashboard } from '@/components/dashboard';
import './dashboard.css';

export const viewport:Viewport={themeColor:'#faf9ff',viewportFit:'cover'};

export default async function Page() {
  const profile=await member();
  if(!profile) redirect('/login');
  if(profile.role!=='staff') redirect('/shop');
  return <Dashboard data={await getState()} demo={await demoMode()}/>;
}

