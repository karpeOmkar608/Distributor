'use client';
import { useActionState, useState } from 'react';
import { otpAction } from '@/app/actions';

export function LoginForm() {
  const [result,action,pending]=useActionState(otpAction,{step:0,message:''});
  const [mode,setMode]=useState('email');
  const [contact,setContact]=useState('');
  return <form action={action} className="form-stack">
    <label>Sign-in method<select name="mode" value={mode} onChange={e=>setMode(e.target.value)}>{!result.step?<><option value="email">Staff email</option><option value="phone">Retailer phone</option></>:<option value={mode}>{mode==='email'?'Staff email':'Retailer phone'}</option>}</select></label>
    <label>{mode==='phone'?'Phone number':'Email'}<input required name="contact" type={mode==='phone'?'tel':'email'} placeholder={mode==='phone'?'+919000000000':'you@example.com'} value={contact} readOnly={!!result.step} onChange={e=>setContact(e.target.value)}/></label>
    {!!result.step && <label>Sign-in code<input name="token" autoComplete="one-time-code" inputMode="numeric" required/></label>}
    {result.message&&<p role="status" className="notice">{result.message}</p>}
    <button disabled={pending} className="button primary">{pending?'Please wait…':result.step?'Verify code':'Send sign-in code'}</button>
  </form>;
}

