import { NextRequest, NextResponse } from 'next/server';
import { checkout, demoMode, getState, member, mutate, service } from '@/lib/backend';

export async function POST(request:NextRequest) {
  if(!request.headers.get('content-type')?.startsWith('application/json') ||
    request.headers.get('sec-fetch-site')==='cross-site') {
    return NextResponse.json({error:'Invalid request'},{status:403});
  }
  try {
    const profile=await member();
    if(!profile) return NextResponse.json({error:'Sign in to continue'},{status:401});
    const {operation,data}=await request.json();
    if(operation==='checkout') return NextResponse.json(await checkout(data));
    if(operation==='invite') {
      if(profile.role!=='staff') return NextResponse.json({error:'Staff access required'},{status:403});
      if(await demoMode()) throw new Error('Demo accounts are already provisioned. Phone invites require Supabase.');
      const state=await getState();
      const shop=state.shops.find(s=>s.id===data.id && s.approved && s.phone);
      if(!shop || !shop.phone) throw new Error('Save an approved shop with a phone number first');
      const admin=service();
      const existing=await admin.from('members').select('user_id').eq('shop_id',shop.id).maybeSingle();
      if(existing.error) throw existing.error;
      if(existing.data) throw new Error('This shop already has a linked account');
      const {data:created,error}=await admin.auth.admin.createUser({phone:shop.phone,phone_confirm:true});
      if(error || !created.user) throw new Error(error?.message||'Could not provision account');
      const linked=await admin.from('members').insert({
        user_id:created.user.id,distributor_id:profile.distributor_id,role:'retailer',shop_id:shop.id,label:shop.name,
      });
      if(linked.error) {
        await admin.auth.admin.deleteUser(created.user.id);
        throw new Error('Could not link the retailer account');
      }
      return NextResponse.json({id:shop.id});
    }
    return NextResponse.json(await mutate(operation,data));
  } catch(error) {
    return NextResponse.json({error:error instanceof Error?error.message:'Operation failed'},{status:400});
  }
}

