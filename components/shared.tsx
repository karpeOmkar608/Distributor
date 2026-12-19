'use client';
import { useState, type ReactNode } from 'react';
import { Boxes, CircleAlert, CircleCheck, Inbox, LogOut, Minus, Plus, X } from 'lucide-react';
import { signOut } from '@/app/actions';
import type { Status } from '@/lib/types';

export function Brand() {return <div className="brand"><span className="brand-mark"><Boxes size={23}/></span>Supplyline</div>;}
export function SignOut() {return <form action={signOut}><button className="icon-button" title="Sign out" aria-label="Sign out"><LogOut size={17}/></button></form>;}
export function Pill({status}:{status:Status|string}) {
  const tone:Record<string,string>={Submitted:'amber','Awaiting retailer':'lilac',Confirmed:'blue',Packed:'blue','Out for delivery':'violet',Delivered:'green',Declined:'rose',Overdue:'rose',Paid:'green',Open:'blue',Available:'green',Unavailable:'slate'};
  return <span className={'pill '+(tone[status]||'slate')}><i/>{status}</span>;
}
export function Empty({children}:{children:ReactNode}) {return <div className="empty"><Inbox size={25}/><p>{children}</p></div>;}
export function Notice({children,error=false}:{children:ReactNode;error?:boolean}) {
  const Icon=error?CircleAlert:CircleCheck;
  return <div className={'notice '+(error?'error':'success')} role={error?'alert':'status'}><Icon size={17}/>{children}</div>;
}
export function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}) {
  return <div className="modal-shade" onClick={close}><section role="dialog" aria-modal="true" aria-label={title} className="modal" onClick={e=>e.stopPropagation()}>
    <div className="modal-header"><h2>{title}</h2><button autoFocus className="icon-button" onClick={close} aria-label="Close dialog"><X size={21}/></button></div>
    {children}
  </section></div>;
}
export function Qty({value,change,label,disabled=false}:{value:number;change:(quantity:number)=>void;label:string;disabled?:boolean}) {
  return <div className="qty"><button aria-label={'Decrease '+label} disabled={disabled||!value} onClick={()=>change(value-1)}><Minus size={15}/></button>
    <input aria-label={label+' quantity'} type="number" inputMode="numeric" min="0" max="999" value={value} disabled={disabled} onChange={e=>change(Math.min(999,Math.max(0,Math.trunc(Number(e.target.value)||0))))}/>
    <button aria-label={'Increase '+label} disabled={disabled||value===999} onClick={()=>change(value+1)}><Plus size={15}/></button></div>;
}
export async function api<T=unknown>(operation:string,data:unknown) {
  const response=await fetch('/api/workspace',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({operation,data})});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error||'Something went wrong');
  return result as T;
}
export function useOperation(refresh:()=>void) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  async function run(work:()=>Promise<void>,message='Changes saved') {
    setBusy(true);setError('');setSuccess('');
    try {await work();setSuccess(message);refresh();}
    catch(reason){setError(reason instanceof Error?reason.message:'Something went wrong');}
    finally{setBusy(false);}
  }
  return {busy,error,success,run,clear:()=>{setError('');setSuccess('');}};
}

