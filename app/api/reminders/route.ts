import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { service } from '@/lib/backend';
import { money } from '@/lib/format';

export const maxDuration=60;

export async function POST(request:NextRequest) {
  const secret=process.env.REMINDER_JOB_SECRET;
  const expected=Buffer.from('Bearer '+secret);
  const supplied=Buffer.from(request.headers.get('authorization')||'');
  if(!secret || supplied.length!==expected.length || !timingSafeEqual(supplied,expected)) {
    return NextResponse.json({error:'Unauthorized'},{status:401});
  }
  const dry=process.env.REMINDER_DRY_RUN!=='false';
  const gateway=process.env.REMINDER_GATEWAY_URL;
  const token=process.env.REMINDER_GATEWAY_TOKEN;
  const channel=process.env.REMINDER_CHANNEL||'sms';
  if(!dry && (!gateway?.startsWith('https://') || !token || !['sms','whatsapp'].includes(channel))) {
    return NextResponse.json({error:'Configure the messaging gateway'},{status:503});
  }
  const client=service();
  async function call(name:string,args:Record<string,unknown>={}) {
    const {data,error}=await client.rpc(name,args);
    if(error) throw new Error(error.message);
    return data;
  }
  const candidates: {invoice_id:string}[]=await call('reminder_candidates');
  const results=await Promise.allSettled(candidates.map(async ({invoice_id:invoice})=>{
    const attempt=await call('reminder_claim',{invoice,dry});
    if(!attempt) return 'skipped';
    if(dry) return 'dry-run';
    let outcome='failed';
    let note='No phone number on file';
    try {
      const balance=await call('reminder_balance',{invoice});
      if(!balance || balance<=0) note='No overdue balance at send time';
      else if(attempt.phone && gateway) {
        const response=await fetch(gateway,{method:'POST',headers:{
          'content-type':'application/json',authorization:'Bearer '+token,'Idempotency-Key':attempt.key,
        },body:JSON.stringify({channel,to:attempt.phone,
          message:`${attempt.distributor}: Invoice ${attempt.number} has an overdue balance of ${money(balance)}.`,
        }),signal:AbortSignal.timeout(8000)});
        outcome=response.ok?'sent':'failed';
        note='Gateway HTTP '+response.status;
      }
    } catch { note='Gateway request or balance recheck failed'; }
    await call('reminder_finish',{invoice,day:attempt.day,ok:outcome==='sent',note});
    return outcome;
  }));
  const outcomes=results.map(r=>r.status==='fulfilled'?r.value:'failed');
  return NextResponse.json({dryRun:dry,sent:outcomes.filter(x=>x==='sent').length,
    logged:outcomes.filter(x=>x==='dry-run').length,skipped:outcomes.filter(x=>x==='skipped').length,
    failed:outcomes.filter(x=>x==='failed').length},{status:outcomes.includes('failed')?502:200});
}

