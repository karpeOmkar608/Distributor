import { PGlite } from '@electric-sql/pglite';
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

export const demoAccounts = {
  staff: '10000000-0000-4000-8000-000000000001',
  corner: '10000000-0000-4000-8000-000000000002',
  garden: '10000000-0000-4000-8000-000000000003',
};

export async function createDemo(path) {
  if(path) await mkdir(path,{recursive:true});
  const db = new PGlite(path);
  await db.transaction(async tx => {
    const {rows:[{initialized}]} = await tx.query("select to_regclass('public.distributors') is not null as initialized");
    if(initialized) return;
    const sources = [
      'demo/auth.sql', 'migrations/202612180001_schema.sql','migrations/202612180002_workflows.sql',
      'migrations/202612180003_reminders.sql','seed.sql',
    ];
    for (const source of sources) await tx.exec(await readFile(join(process.cwd(),'supabase',source),'utf8'));
  });
  return db;
}

export const calls = {
  state:'select app_state() as result',
  member:'select to_jsonb(member_context()) as result',
  checkout:'select checkout($1::jsonb) as result',
  mutation:'select app_mutate($1::text,$2::jsonb) as result',
  reminder_candidates:"select coalesce(jsonb_agg(jsonb_build_object('invoice_id',t.invoice_id)),'[]') as result from reminder_candidates() t",
  reminder_claim:'select reminder_claim($1::uuid,$2::boolean) as result',
  reminder_balance:'select reminder_balance($1::uuid) as result',
  reminder_finish:'select reminder_finish($1::uuid,$2::date,$3::boolean,$4::text) as result',
};

export async function demoCall(db,account,call,params=[],service=false) {
  return db.transaction(async tx=>{
    await tx.exec(service ? 'set local role service_role' : 'set local role authenticated');
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[account??'']);
    const {rows}=await tx.query(calls[call],params);
    return rows[0]?.result ?? null;
  });
}



