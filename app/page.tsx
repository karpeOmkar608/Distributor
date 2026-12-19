import { redirect } from 'next/navigation';
import { member } from '@/lib/backend';

export default async function Home() {
  const profile=await member();
  redirect(profile ? profile.role==='staff'?'/dashboard':'/shop' : '/login');
}

