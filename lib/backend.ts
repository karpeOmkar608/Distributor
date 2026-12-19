import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { createDemo, demoCall, demoAccounts } from './demo.mjs';
import type { Member, State, CheckoutResult } from './types';

const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const globalDemo=globalThis as typeof globalThis & {
  supplylineDemo?: ReturnType<typeof createDemo>; supplylineDemoKey?: Buffer;
};
const sessionCookie='supplyline_demo';
const previewCode=process.env.SUPPLYLINE_PREVIEW_CODE;

export function hostedPreview() {
  return !url && process.env.DEMO_MODE!=='false' && !!previewCode && previewCode.length>=32;
}

export async function demoMode() {
  if(hostedPreview()) return true;
  if (url || process.env.VERCEL || process.env.DEMO_MODE==='false') return false;
  const host=(await headers()).get('host')??'';
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
}

export async function demoDb() {
  globalDemo.supplylineDemo ??= createDemo(hostedPreview()?undefined:process.env.DEMO_DATA_DIR || './.demo/pg');
  return globalDemo.supplylineDemo;
}

export async function supabase() {
  if(!url || !key) throw new Error('Supabase is not configured');
  const jar=await cookies();
  return createServerClient(url,key,{
    cookies:{getAll:()=>jar.getAll(),setAll:(values)=>{
      try { values.forEach(({name,value,options})=>jar.set(name,value,options)); }
      catch { /* The proxy refreshes auth cookies before Server Components run. */ }
    }},
  });
}
export function service() {
  const serviceKey=process.env.SUPABASE_SECRET_KEY;
  if(!url || !serviceKey) throw new Error('Supabase server credentials are missing');
  return createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
}
function sign(value:string) {
  globalDemo.supplylineDemoKey ??= randomBytes(32);
  return createHmac('sha256',hostedPreview()?previewCode!:globalDemo.supplylineDemoKey).update(value).digest('base64url');
}
export async function demoSession(which:string,code:string) {
  if(!(await demoMode()) || !Object.hasOwn(demoAccounts,which)) return false;
  const preview=hostedPreview();
  if(preview) {
    const expected=Buffer.from(previewCode!);
    const supplied=Buffer.from(code.trim());
    if(expected.length!==supplied.length || !timingSafeEqual(expected,supplied)) return false;
  }
  const expires=Math.floor(Date.now()/1000)+28800;
  const payload=demoAccounts[which as keyof typeof demoAccounts]+'.'+expires;
  (await cookies()).set(sessionCookie,payload+'.'+sign(payload),{
    httpOnly:true,sameSite:'lax',secure:preview&&process.env.VERCEL==='1',path:'/',maxAge:28800,
  });
  return true;
}
export async function clearDemo() { (await cookies()).delete(sessionCookie); }
async function demoUser() {
  const [value,expires,signature]=((await cookies()).get(sessionCookie)?.value||'').split('.');
  if(!signature || !Object.values(demoAccounts).includes(value) || !/^\d+$/.test(expires) || Number(expires)<=Date.now()/1000) return null;
  const expected=Buffer.from(sign(value+'.'+expires));
  const supplied=Buffer.from(signature);
  return expected.length===supplied.length && timingSafeEqual(expected,supplied) ? value : null;
}
async function rpc<T>(local:'member'|'state'|'checkout'|'mutation',remote:string,args:Record<string,unknown>={},params:unknown[]=[]):Promise<T> {
  if(await demoMode()) {
    const account=await demoUser();
    if(!account) throw new Error('Sign in to continue');
    return await demoCall(await demoDb(),account,local,params) as T;
  }
  const {data,error}=await (await supabase()).rpc(remote,args);
  if(error) throw new Error(error.message);
  return data as T;
}
export async function member():Promise<Member|null> {
  if(await demoMode()) {
    if(!await demoUser()) return null;
  } else {
    if(!url) return null;
    const {data}=await (await supabase()).auth.getUser();
    if(!data.user) return null;
  }
  const result=await rpc<Member|null>('member','member_context');
  return result?.user_id ? result : null;
}
export const getState=()=>rpc<State>('state','app_state');
export const checkout=(input:unknown)=>rpc<CheckoutResult>('checkout','checkout',{input},[JSON.stringify(input)]);
export const mutate=(operation:string,data:unknown)=>rpc<{id:string}>('mutation','app_mutate',{operation,data},[operation,JSON.stringify(data)]);

