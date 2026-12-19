'use client';
import { useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { date, download, minor, money } from '@/lib/format';
import type { Invoice, State } from '@/lib/types';
import { api, Empty, Modal, Notice, Pill, useOperation } from './shared';
import { StaffRecords } from './staff-records';

export function InvoiceSummary({invoice,today}:{invoice:Invoice;today:string}) {
  return <div className="detail-top"><div><strong>{invoice.number}</strong><p>Due {date(invoice.due_on)} · Order #{invoice.order_number}</p></div>
    <Pill status={invoice.paid===invoice.amount?'Paid':invoice.due_on<today?'Overdue':'Open'}/></div>;
}

export function Billing({data,initial,refresh}:{data:State;initial:string;refresh:()=>void}) {
  const [filter,setFilter]=useState(initial);
  const [dialog,setDialog]=useState('');
  const [orderId,setOrderId]=useState('');
  const op=useOperation(refresh);
  const invoice=data.invoices.find(i=>i.id===dialog);
  const name=(id:string)=>data.shops.find(s=>s.id===id)?.name||'Unknown shop';
  const rows=data.invoices.filter(i=>!filter||(filter==='paid'?i.amount===i.paid:i.amount>i.paid&&(filter!=='overdue'||i.due_on<data.today)));
  const eligible=data.orders.filter(o=>['Confirmed','Packed','Out for delivery','Delivered'].includes(o.status)&&!data.invoices.some(i=>i.order_id===o.id));
  const days=data.shops.find(s=>s.id===eligible.find(o=>o.id===orderId)?.shop_id)?.terms;
  const due=new Date(data.today+'T00:00:00Z');
  due.setUTCDate(due.getUTCDate()+(days??14));
  return <>
    <div className="page-heading"><div><h1>Invoices</h1><p>Record issued invoices and track payments and outstanding balances.</p></div>
      <div className="actions"><button className="button" onClick={()=>download('outstanding-invoices.csv',[['Invoice','Retailer','Order','Issued','Due','Amount (INR)','Paid (INR)','Outstanding (INR)'],
        ...rows.filter(i=>i.paid<i.amount).map(i=>[i.number,name(i.shop_id),i.order_number,i.issued_on,i.due_on,i.amount/100,i.paid/100,(i.amount-i.paid)/100])])}><Download size={17}/> Export outstanding</button>
        <button className="button primary" onClick={()=>{op.clear();setOrderId(eligible[0]?.id||'');setDialog('new');}}><Plus size={17}/> Record invoice</button>
      </div>
    </div>
    {op.success&&!dialog&&<Notice>{op.success}</Notice>}
    <div className="staff-balance">
      <div><span>Outstanding</span><strong>{money(data.invoices.reduce((sum,i)=>sum+i.amount-i.paid,0))}</strong></div>
      <div><span>Overdue</span><strong>{money(data.invoices.reduce((sum,i)=>sum+(i.due_on<data.today?i.amount-i.paid:0),0))}</strong></div>
    </div>
    <section className="panel"><div className="filters"><label>Balance status<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All invoices</option><option value="outstanding">Outstanding</option><option value="overdue">Overdue</option><option value="paid">Paid</option></select></label><span className="muted filter-count">{rows.length} invoices</span></div>
      {rows.length?<StaffRecords label="Invoices" columns={[
        {label:'Invoice',mobile:'title',strong:true},{label:'Retailer',mobile:'subtitle'},{label:'Due'},{label:'Status',mobile:'badge'},
        {label:'Amount',right:true},{label:'Paid',right:true},{label:'Balance',right:true,strong:true},{label:'',mobile:'action',right:true},
      ]} rows={rows.map(i=>({id:i.id,cells:[
        <>{i.number}<small>Order #{i.order_number}</small></>,name(i.shop_id),date(i.due_on),
        <Pill key="status" status={i.amount===i.paid?'Paid':i.due_on<data.today?'Overdue':'Open'}/>,
        money(i.amount),money(i.paid),money(i.amount-i.paid),<button key="open" className="text-link" onClick={()=>{op.clear();setDialog(i.id);}}>Open</button>,
      ]}))}/>:<Empty>No invoices match this filter</Empty>}</section>
    {dialog==='new'&&<Modal title="Record an issued invoice" close={()=>setDialog('')}><div className="modal-body">
      {eligible.length?<form className="form-stack" onSubmit={e=>{
        e.preventDefault();const values=new FormData(e.currentTarget);
        void op.run(async()=>{await api('invoice',{...Object.fromEntries(values),amount:minor(values.get('amount'))});setDialog('');},'Invoice recorded');
      }}>
        <label>Order<select name="order_id" value={orderId} onChange={e=>setOrderId(e.target.value)} required>{eligible.map(o=><option key={o.id} value={o.id}>#{o.number} · {name(o.shop_id)}</option>)}</select></label>
        <div className="form-grid"><label>Invoice number<input name="number" required/></label><label>Amount (₹)<input name="amount" inputMode="decimal" required/></label>
        <label>Issue date<input name="issued_on" type="date" defaultValue={data.today} required/></label><label>Due date<input key={orderId} name="due_on" type="date" defaultValue={due.toISOString().slice(0,10)} required/></label></div>
        {op.error&&<Notice error>{op.error}</Notice>}<button disabled={op.busy} className="button primary">Save invoice</button>
      </form>:<Empty>There are no approved orders without an invoice</Empty>}
    </div></Modal>}
    {invoice&&<Modal title="Invoice details" close={()=>setDialog('')}><div className="modal-body">
      <InvoiceSummary invoice={invoice} today={data.today}/>
      <div className="summary-line"><span>Amount paid</span><strong>{money(invoice.paid)}</strong></div>
      <div className="summary-line"><span>Outstanding balance</span><strong>{money(invoice.amount-invoice.paid)}</strong></div>
      {invoice.payments.length>0&&<StaffRecords label="Recorded payments" columns={[{label:'Date'},{label:'Reference',mobile:'title',strong:true},{label:'Amount',right:true}]}
        rows={invoice.payments.map(p=>({id:p.id,cells:[date(p.paid_on),p.reference,money(p.amount)]}))}/>}
      {op.error&&<Notice error>{op.error}</Notice>}{op.success&&<Notice>{op.success}</Notice>}
      {invoice.paid<invoice.amount&&<form className="form-stack" onSubmit={e=>{
        e.preventDefault();const form=e.currentTarget;const values=new FormData(form);
        void op.run(async()=>{await api('payment',{...Object.fromEntries(values),invoice_id:invoice.id,amount:minor(values.get('amount'))});form.reset();},'Payment recorded');
      }}><h3>Record payment</h3><div className="form-grid"><label>Amount (₹)<input name="amount" inputMode="decimal" required/></label><label>Payment date<input name="paid_on" type="date" min={invoice.issued_on} max={data.today} defaultValue={data.today} required/></label></div>
        <label>Reference<input name="reference" required/></label><button disabled={op.busy} className="button primary">Save payment</button>
      </form>}
    </div></Modal>}
  </>;
}


