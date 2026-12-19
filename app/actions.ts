'use server';

import { redirect } from 'next/navigation';
import { clearDemo, demoMode, demoSession, member, supabase } from '@/lib/backend';

export async function signOut() {
  if(await demoMode()) await clearDemo();
  else await (await supabase()).auth.signOut();
  redirect('/login');
}
export async function demoLogin(form:FormData) {
  const which=String(form.get('account'));
  if(!await demoSession(which,String(form.get('previewCode')??''))) redirect('/login?access=denied');
  redirect(which==='staff'?'/dashboard':'/shop');
}
export async function otpAction(_: {step:number;message:string}, form:FormData) {
  const mode=form.get('mode')==='phone'?'phone':'email';
  const contact=String(form.get('contact')||'').trim();
  const token=String(form.get('token')||'').trim();
  const client=await supabase();
  if(!token) {
    const {error}=await client.auth.signInWithOtp(mode==='phone'
      ? {phone:contact,options:{shouldCreateUser:false}}
      : {email:contact,options:{shouldCreateUser:false}});
    return {step:error?0:1,message:error?'Could not request a code. Check your invited account and try again.':'Enter the code sent to your invited account.'};
  }
  const {error}=await client.auth.verifyOtp(mode==='phone'?{phone:contact,token,type:'sms'}:{email:contact,token,type:'email'});
  if(error) return {step:1,message:'The code is invalid or expired.'};
  const profile=await member();
  if(!profile || (mode==='phone' && profile.role!=='retailer') || (mode==='email' && profile.role!=='staff')) {
    await client.auth.signOut();
    return {step:0,message:'This account is not approved for that sign-in method.'};
  }
  redirect(profile.role==='staff'?'/dashboard':'/shop');
}

