import { redirect } from 'next/navigation';
import { ArrowRight, Boxes, LayoutDashboard, Store } from 'lucide-react';
import { demoMode, hostedPreview, member } from '@/lib/backend';
import { demoLogin } from '@/app/actions';
import { InstallHelp } from '@/components/install-help';
import { LoginForm } from './form';

export default async function Login({searchParams}:{searchParams:Promise<{access?:string}>}) {
  const profile=await member();
  if(profile) redirect(profile.role==='staff'?'/dashboard':'/shop');
  const demo=await demoMode();
  const preview=hostedPreview();
  const accessDenied=(await searchParams).access==='denied';
  return <main className="login"><section className="login-hero">
    <div className="brand"><span className="brand-mark"><Boxes size={23}/></span>Supplyline</div>
    <div className="login-message"><span className="eyebrow">NORTHSTAR WHOLESALE</span><h1>Wholesale ordering, made simple.</h1><p>One place for your catalog, orders, deliveries and account.</p></div>
    <div className="login-art" aria-hidden><Boxes strokeWidth={.55}/></div>
  </section><section className="login-panel"><div>
    <h2>Welcome to Supplyline</h2><p className="muted">{preview?'Enter your preview passcode and choose a test account.':demo?'Choose a local demo account to sign in.':'Sign in with the email or phone number on your invited account.'}</p>
    {demo ? <form action={demoLogin} className="login-accounts">
      {preview&&<label>Preview passcode<input type="password" name="previewCode" autoComplete="current-password" required/></label>}
      {accessDenied&&<div className="notice error" role="alert">Could not sign in. Check your passcode and try again.</div>}
      {[
        ['staff','Distributor dashboard','Manage the Northstar Wholesale workspace.',LayoutDashboard],
        ['corner','The Corner Store','Retailer · Standard wholesale pricing',Store],
        ['garden','Garden Market','Retailer · Preferred pricing',Store],
      ].map(([key,title,sub,Icon])=>{const Glyph=Icon as typeof Store;return <button key={String(key)} name="account" value={String(key)} className="account-button"><span className="tile-icon violet"><Glyph size={20}/></span><span><strong>{String(title)}</strong><small>{String(sub)}</small></span><ArrowRight size={17}/></button>;})}
    </form>:<LoginForm/>}
    <InstallHelp/>
  </div></section></main>;
}

