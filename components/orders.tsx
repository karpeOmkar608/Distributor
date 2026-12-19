'use client';

import { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { date, download, localDay, money, quantityLabel } from '@/lib/format';
import type { Order, State, Status } from '@/lib/types';
import { api, Empty, Modal, Notice, Pill, useOperation } from './shared';
import { StaffRecords } from './staff-records';

const statuses:Status[]=['Submitted','Awaiting retailer','Confirmed','Packed','Out for delivery','Delivered','Declined'];
const next:Partial<Record<Status,Status>>={Submitted:'Confirmed',Confirmed:'Packed',Packed:'Out for delivery','Out for delivery':'Delivered'};
export const orderTotal=(order:Order)=>order.revision_decision==='accepted'?order.revision_total??order.total:order.total;
const fulfillable=(order:Order)=>['Confirmed','Packed','Out for delivery'].includes(order.status);

export function OrderLines({order}:{order:Order}) {
  const hasRevision=order.revision_total!==null;
  return <StaffRecords label="Order items" columns={[
    {label:'Product',mobile:'title',strong:true},{label:'Ordered'},
    ...(hasRevision?[{label:'Proposed'}]:[]),{label:'Unit price',right:true},
  ]} rows={order.lines.map(l=>({id:l.product_id,cells:[
    <>{l.name}<small>{l.sku}</small></>,quantityLabel(l.quantity,l.unit,l.pack_size,l.pack_item),
    ...(hasRevision?[quantityLabel(l.proposed??l.quantity,l.unit,l.pack_size,l.pack_item)]:[]),money(l.price),
  ]}))}/>;
}

export function OrderQueue({data,delivery,initial,selected,refresh}:{data:State;delivery:boolean;initial:string;selected:string;refresh:()=>void}) {
  const [status,setStatus]=useState(delivery?'':initial);
  const [route,setRoute]=useState(delivery?initial.split(':')[1]||'':'');
  const [day,setDay]=useState(delivery?data.today:'');
  const [dueOnly,setDueOnly]=useState(delivery&&initial.startsWith('today'));
  const [selectedId,setSelectedId]=useState(selected);
  const [revise,setRevise]=useState(false);
  const [pick,setPick]=useState(false);
  const op=useOperation(refresh);
  const chosen=data.orders.find(o=>o.id===selectedId);
  const routeName=(id:string|null)=>data.routes.find(r=>r.id===id)?.name??'Unassigned';
  const shopName=(id:string)=>data.shops.find(s=>s.id===id)?.name??'Unknown shop';
  const rows=data.orders.filter(o=>(!status||o.status===status)&&(!route||o.route_id===route)&&
    (!dueOnly||fulfillable(o))&&(!day||(delivery?o.delivery_day:localDay(o.created_at,data.distributor.time_zone))===day));
  const pickDay=day||data.today;
  const groups:Record<string,Map<string,{sku:string;quantity:number;unit:string;pack:number;item:string}>>={};
  for(const order of data.orders.filter(o=>o.delivery_day===pickDay&&fulfillable(o)&&(!route||o.route_id===route))) {
    const group=groups[routeName(order.route_id)]??=new Map();
    for(const line of order.lines) {
      const approved=order.revision_decision==='accepted'?line.proposed??line.quantity:line.quantity;
      if(!approved) continue;
      const key=JSON.stringify([line.sku,line.unit,line.pack_size,line.pack_item]);
      const existing=group.get(key);
      group.set(key,{sku:line.sku,quantity:(existing?.quantity??0)+approved,unit:line.unit,pack:line.pack_size,item:line.pack_item});
    }
  }

  function transition(order:Order,target:Status) {
    void op.run(async()=>{await api('transition',{id:order.id,status:target});},'Order updated');
  }
  function select(id:string) {setSelectedId(id);setRevise(false);op.clear();}
  return <>
    <div className="page-heading"><div><h1>{delivery?'Deliveries':'Orders'}</h1><p>{delivery?'Review scheduled deliveries and prepare route pick lists.':'Review submissions, resolve revisions and manage fulfillment.'}</p></div>
      <div className="actions">{delivery&&<button className="button primary" onClick={()=>setPick(!pick)}><Printer size={17}/>{pick?'Hide pick list':'Daily pick list'}</button>}
        <button className="button" onClick={()=>download('orders.csv',[['Order','Retailer','Route','Placed on','Delivery day','Status','Total (INR)'],
          ...rows.map(o=>[o.number,shopName(o.shop_id),routeName(o.route_id),localDay(o.created_at,data.distributor.time_zone),o.delivery_day,o.status,orderTotal(o)/100])])}><Download size={17}/> Export CSV</button></div></div>
    <div className="staff-order-content">
    <section className="panel"><div className="filters staff-order-filters">
      <label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{statuses.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Route<select value={route} onChange={e=>setRoute(e.target.value)}><option value="">All routes</option>{data.routes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <label>{delivery?'Delivery day':'Order date'}<input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label>
      {delivery&&<label className="check"><input type="checkbox" checked={dueOnly} onChange={e=>setDueOnly(e.target.checked)}/> Open deliveries only</label>}
      <button className="button small" onClick={()=>{setStatus('');setRoute('');setDay('');setDueOnly(false);}}>Clear filters</button>
      <span className="muted filter-count">{rows.length} {rows.length===1?'order':'orders'}</span>
    </div>
    {rows.length?<StaffRecords label={delivery?'Delivery orders':'Orders'} columns={[
      {label:'Order',mobile:'title',strong:true},{label:'Retailer',mobile:'subtitle'},{label:'Route'},{label:'Delivery'},
      {label:'Status',mobile:'badge'},{label:'Total',right:true,strong:true},{label:'',mobile:'action',right:true},
    ]} rows={rows.map(o=>({id:o.id,cells:[
      <>#{o.number}<small>{date(localDay(o.created_at,data.distributor.time_zone))}</small></>,
      shopName(o.shop_id),routeName(o.route_id),date(o.delivery_day),<Pill key="status" status={o.status}/>,money(orderTotal(o)),
      <button key="open" className="text-link" onClick={()=>select(o.id)}>Open</button>,
    ]}))}/>:<Empty>No orders match these filters</Empty>}</section>
    {pick&&<section className="panel printable"><div className="panel-heading"><div><h2>Daily pick list</h2><p>{date(pickDay)} · {route?routeName(route):'All routes'}</p></div><button className="button no-print" onClick={()=>window.print()}><Printer size={16}/> Print</button></div>
      {Object.entries(groups).map(([name,lines])=><div className="pick-group" key={name}><h3>{name}</h3>
        <StaffRecords label={name+' pick list'} columns={[{label:'SKU',mobile:'title',strong:true},{label:'Quantity'},{label:'Selling unit'},{label:'Pack'}]}
          rows={[...lines.values()].sort((a,b)=>a.sku.localeCompare(b.sku)).map(l=>({id:JSON.stringify([l.sku,l.unit,l.pack,l.item]),cells:[l.sku,l.quantity,l.unit,l.pack+' '+l.item]}))}/>
      </div>)}{!Object.keys(groups).length&&<Empty>No approved orders to pick for this date</Empty>}
    </section>}
    </div>
    {chosen&&<Modal title={'Order #'+chosen.number} close={()=>select('')}><div className="modal-body">
      <div className="detail-top"><div><strong>{shopName(chosen.shop_id)}</strong><p>{routeName(chosen.route_id)} · {date(chosen.delivery_day)}</p></div><Pill status={chosen.status}/></div>
      <OrderLines order={chosen}/>
      <div className="summary-line"><span>Original total</span><strong>{money(chosen.total)}</strong></div>
      {chosen.revision_total!==null&&<div className="summary-line"><span>Revised total {chosen.revision_decision&&'· '+chosen.revision_decision}</span><strong>{money(chosen.revision_total)}</strong></div>}
      {op.error&&<Notice error>{op.error}</Notice>}{op.success&&<Notice>{op.success}</Notice>}
      {!revise&&['Submitted','Awaiting retailer','Confirmed','Packed'].includes(chosen.status)&&<form className="actions" onSubmit={event=>{
        event.preventDefault();const values=new FormData(event.currentTarget);
        void op.run(async()=>{await api('schedule',{id:chosen.id,delivery_day:values.get('delivery_day')});},'Delivery date confirmed');
      }}><label>Delivery date<input key={chosen.delivery_day} type="date" name="delivery_day" min={data.today} defaultValue={chosen.delivery_day??''} required/></label>
        <button type="submit" disabled={op.busy} className="button small">Save delivery date</button>
      </form>}
      {revise&&chosen.status==='Submitted'?<form className="form-stack" onSubmit={event=>{
        event.preventDefault();const form=new FormData(event.currentTarget);
        void op.run(async()=>{await api('revision',{id:chosen.id,quantities:Object.fromEntries(form)});setRevise(false);},'Revision sent for retailer approval');
      }}>
        <h3>Propose reduced quantities</h3>
        {chosen.lines.map(l=><label key={l.product_id}>{l.name} · {l.unit}<input type="number" name={l.product_id} min="0" max={l.quantity} defaultValue={l.quantity} required/></label>)}
        <div className="actions"><button disabled={op.busy} className="button primary">Send proposal</button><button type="button" className="button" onClick={()=>setRevise(false)}>Cancel</button></div>
      </form>:<div className="actions staff-order-actions">
        {next[chosen.status]&&<button disabled={op.busy} className="button primary" onClick={()=>transition(chosen,next[chosen.status]!)}>{chosen.status==='Submitted'?'Confirm order':'Mark '+next[chosen.status]?.toLowerCase()}</button>}
        {chosen.status==='Submitted'&&<><button disabled={op.busy} className="button" onClick={()=>setRevise(true)}>Reduce quantities</button><button disabled={op.busy} className="button danger" onClick={()=>{if(window.confirm('Decline this order?'))transition(chosen,'Declined');}}>Decline order</button></>}
      </div>}
    </div></Modal>}
  </>;
}


