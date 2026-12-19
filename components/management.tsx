'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import Papa from 'papaparse';
import { Plus, Search, Upload } from 'lucide-react';
import { date, download, minor, money } from '@/lib/format';
import type { Offer, Product, Route, Shop, State } from '@/lib/types';
import { api, Empty, Modal, Notice, Pill, useOperation } from './shared';
import { StaffRecords } from './staff-records';

const columns=['sku','name','category','unit','pack_size','pack_item','price','available','featured','is_new'];
const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const descriptions:Record<string,string>={
  Products:'Manage your catalog, selling units and default wholesale prices.',
  Retailers:'Manage approved shops, assigned price lists and payment terms.',
  Routes:'Set delivery days and local order cutoffs.',
  'Pricing & offers':'Manage price lists and schedule wholesale promotions.',
  Settings:'Configure ordering rules for your distributor.',
};
const localTime=(value:string,zone:string)=>new Intl.DateTimeFormat('sv-SE',{
  timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
}).format(new Date(value)).replace(' ','T');
type ProductInput={sku:string;name:string;category:string;unit:string;pack_size:number;pack_item:string;amount:number;available:boolean;featured:boolean;is_new:boolean;id?:string};
type Preview={line:number;sku:string;name:string;errors:string[];product?:ProductInput};

function validateImport(content:string):Preview[] {
  const parsed=Papa.parse<Record<string,string>>(content,{header:true,skipEmptyLines:'greedy',transformHeader:value=>value.trim().toLowerCase()});
  const missing=columns.filter(c=>!parsed.meta.fields?.includes(c));
  if(missing.length) return [{line:1,sku:'',name:'',errors:['Missing columns: '+missing.join(', ')]}];
  if(parsed.data.length>300) return [{line:1,sku:'',name:'',errors:['Split the import into files of no more than 300 rows']}];
  const seen=new Set<string>();
  return parsed.data.map((r,i)=>{
    const errors=parsed.errors.filter(e=>e.row===i).map(e=>e.message);
    const sku=r.sku?.trim().toUpperCase()||'';
    const name=r.name?.trim()||'';
    for(const field of columns.slice(0,6)) if(!r[field]?.trim()) errors.push(field+' is required');
    if(seen.has(sku)) errors.push('Duplicate SKU in file');
    seen.add(sku);
    const size=Number(r.pack_size);
    if(!Number.isInteger(size)||size<1||size>10000) errors.push('Pack size must be a whole number from 1 to 10,000');
    for(const field of ['available','featured','is_new']) if(!/^(true|false)$/i.test(r[field]?.trim()||'')) errors.push(field+' must be true or false');
    let amount=0;
    try {amount=minor(r.price);if(amount>100000000) throw new Error();}catch {errors.push('Price must be a valid amount from ₹0 to ₹1,000,000');}
    return {line:i+2,sku,name,errors,product:errors.length?undefined:{
      sku,name,category:r.category.trim(),unit:r.unit.trim(),pack_size:size,pack_item:r.pack_item.trim(),
      amount,available:r.available.trim().toLowerCase()==='true',featured:r.featured.trim().toLowerCase()==='true',
      is_new:r.is_new.trim().toLowerCase()==='true',
    }};
  });
}

export function Management({screen,data,demo,refresh}:{screen:string;data:State;demo:boolean;refresh:()=>void}) {
  const [dialog,setDialog]=useState<{type:string;id?:string}|null>(null);
  const [search,setSearch]=useState('');
  const [list,setList]=useState(data.lists[0]?.id||'');
  const [preview,setPreview]=useState<Preview[]>([]);
  const [filename,setFilename]=useState('');
  const op=useOperation(refresh);
  const d=data.distributor;
  const listName=(id:string|null)=>data.lists.find(l=>l.id===id)?.name??'Default price list';
  const defaultPrice=(product:string)=>data.prices.find(p=>p.product_id===product&&data.lists.some(l=>l.id===p.list_id&&l.is_default))?.amount;
  const p=data.products.find(x=>x.id===dialog?.id);
  const shop=data.shops.find(x=>x.id===dialog?.id);
  const route=data.routes.find(x=>x.id===dialog?.id);
  const offer=data.offers.find(x=>x.id===dialog?.id);
  const items=data.products.filter(x=>(x.sku+' '+x.name+' '+x.category).toLowerCase().includes(search.toLowerCase()));
  function open(type:string,id?:string) {setDialog({type,id});setPreview([]);setFilename('');op.clear();}
  function submit(event:FormEvent<HTMLFormElement>,operation:string,convert?:(values:FormData)=>unknown) {
    event.preventDefault();
    const values=new FormData(event.currentTarget);
    void op.run(async()=>{await api(operation,convert?convert(values):Object.fromEntries(values));setDialog(null);});
  }
  const error=op.error&&<Notice error>{op.error}</Notice>;
  const save=<>{error}<button className="button primary" disabled={op.busy}>{op.busy?'Saving…':'Save changes'}</button></>;
  let heading:ReactNode=null;
  let body:ReactNode=null;
  switch(screen) {
    case 'Products':
      heading=<><button className="button" onClick={()=>open('import')}><Upload size={16}/> Import CSV</button><button className="button primary" onClick={()=>open('product')}><Plus size={17}/> Add product</button></>;
      body=<section className="panel"><div className="filters"><label className="search"><Search size={17}/><input aria-label="Search products" placeholder="Search product name or SKU" value={search} onChange={e=>setSearch(e.target.value)}/></label><span className="muted filter-count">{items.length} products</span></div>
        {items.length?<StaffRecords label="Products" columns={[
          {label:'Product',mobile:'title',strong:true},{label:'Category',mobile:'subtitle'},{label:'Selling unit'},
          {label:'Availability',mobile:'badge'},{label:'Default price',right:true,strong:true},{label:'',mobile:'action'},
        ]} rows={items.map(x=>{const price=defaultPrice(x.id);return {id:x.id,cells:[
          <>{x.name}<small>{x.sku}{x.featured?' · Featured':''}{x.is_new?' · New':''}</small></>,x.category,
          x.unit+' × '+x.pack_size+' '+x.pack_item,<Pill key="status" status={x.available?'Available':'Unavailable'}/>,
          price===undefined?'—':money(price),<button key="edit" className="text-link" onClick={()=>open('product',x.id)}>Edit</button>,
        ]};})}/>:<Empty>No products match this search</Empty>}</section>;
      break;
    case 'Retailers':
      heading=<button className="button primary" onClick={()=>open('shop')}><Plus size={17}/> Add retailer</button>;
      body=<section className="panel">{data.shops.length?<StaffRecords label="Retailers" columns={[
        {label:'Shop',mobile:'title',strong:true},{label:'Route'},{label:'Price list'},{label:'Terms'},
        {label:'Approval',mobile:'badge'},{label:'',mobile:'action'},
      ]} rows={data.shops.map(s=>({id:s.id,cells:[
        <>{s.name}<small>{s.address}</small></>,data.routes.find(r=>r.id===s.route_id)?.name||'Unassigned',
        listName(s.price_list_id),s.terms+' days',<Pill key="status" status={s.approved?'Approved':'Suspended'}/>,
        <button key="edit" className="text-link" onClick={()=>open('shop',s.id)}>Edit</button>,
      ]}))}/>:<Empty>No retailers have been added</Empty>}</section>;
      break;
    case 'Routes':
      heading=<button className="button primary" onClick={()=>open('route')}><Plus size={17}/> Add route</button>;
      body=<section className="panel">{data.routes.length?<StaffRecords label="Routes" columns={[
        {label:'Route',mobile:'title',strong:true},{label:'Delivery days'},{label:'Order cutoff'},{label:'Retailers'},{label:'',mobile:'action'},
      ]} rows={data.routes.map(r=>({id:r.id,cells:[
        r.name,r.days.map(n=>days[n]).join(', ')||'Staff confirms',r.cutoff.slice(0,5)+' · '+d.time_zone,
        data.shops.filter(s=>s.route_id===r.id).length,<button key="edit" className="text-link" onClick={()=>open('route',r.id)}>Edit</button>,
      ]}))}/>:<Empty>No routes configured</Empty>}</section>;
      break;
    case 'Pricing & offers':
      heading=<><button className="button" onClick={()=>open('list')}><Plus size={17}/> Price list</button><button className="button primary" onClick={()=>open('offer')}><Plus size={17}/> Schedule offer</button></>;
      body=<>
        <section className="panel"><div className="filters"><label>Price list<select value={list} onChange={e=>setList(e.target.value)}>{data.lists.map(l=><option key={l.id} value={l.id}>{l.name}{l.is_default?' (default)':''}</option>)}</select></label></div>
          {data.products.length?<StaffRecords label="List prices" columns={[
            {label:'Product',mobile:'title',strong:true},{label:'SKU',mobile:'subtitle'},{label:'List price',right:true},{label:'',mobile:'action'},
          ]} rows={data.products.map(p=>{const price=data.prices.find(x=>x.list_id===list&&x.product_id===p.id);return {id:p.id,cells:[
            p.name,p.sku,price?money(price.amount):'No price',<button key="price" className="text-link" onClick={()=>open('price',p.id)}>Set price</button>,
          ]};})}/>:<Empty>Add products to set list prices</Empty>}
        </section>
        <section className="panel spaced"><div className="panel-heading"><div><h2>Scheduled promotions</h2><p>Times shown in {d.time_zone}</p></div></div>
          {data.offers.length?<StaffRecords label="Scheduled promotions" columns={[
            {label:'Product',mobile:'title',strong:true},{label:'Price list',mobile:'subtitle'},{label:'Starts'},{label:'Ends'},
            {label:'Offer price',right:true},{label:'',mobile:'action'},
          ]} rows={data.offers.map(o=>({id:o.id,cells:[
            data.products.find(p=>p.id===o.product_id)?.name,listName(o.list_id),
            date(o.starts_at,{timeZone:d.time_zone,dateStyle:'medium',timeStyle:'short'}),
            date(o.ends_at,{timeZone:d.time_zone,dateStyle:'medium',timeStyle:'short'}),
            money(o.amount),<button key="edit" className="text-link" onClick={()=>open('offer',o.id)}>Edit</button>,
          ]}))}/>:<Empty>No offers scheduled</Empty>}
        </section></>;
      break;
    default:
      body=<section className="panel settings-panel"><form className="form-stack" onSubmit={e=>submit(e,'settings',f=>({minimum:minor(f.get('minimum')),time_zone:f.get('time_zone')}))}>
        <label>Minimum order value (₹)<input name="minimum" defaultValue={d.minimum/100} required inputMode="decimal"/></label>
        <label>Distributor time zone<input name="time_zone" defaultValue={d.time_zone} required/></label>{save}
      </form></section>;
  }
  const title=dialog&&({product:p?'Edit product':'Add product',shop:shop?'Edit retailer':'Add retailer',route:route?'Edit route':'Add route',list:'Add price list',price:'Set list price',offer:offer?'Edit promotion':'Schedule promotion',import:'Import products'}[dialog.type]);
  return <>
    <div className="page-heading"><div><h1>{screen}</h1><p>{descriptions[screen]}</p></div><div className="actions">{heading}</div></div>
    {op.success&&<Notice>{op.success}</Notice>}{body}
    {dialog&&title&&<Modal title={title} close={()=>setDialog(null)}><div className="modal-body">
      {dialog.type==='product'&&<ProductForm product={p} amount={p?defaultPrice(p.id):undefined} save={save} submit={e=>submit(e,'products',f=>({rows:[{
        ...Object.fromEntries(f),id:p?.id,amount:minor(f.get('amount')),available:f.has('available'),featured:f.has('featured'),is_new:f.has('is_new'),
      }]}))}/>}
      {dialog.type==='shop'&&<ShopForm shop={shop} data={data} save={save} submit={e=>submit(e,'shop',f=>({...Object.fromEntries(f),id:shop?.id,approved:f.has('approved')}))}/>}
      {dialog.type==='shop'&&shop?.approved&&shop.phone&&!demo&&<button className="button" disabled={op.busy} onClick={()=>void op.run(async()=>{await api('invite',{id:shop.id});setDialog(null);},'Retailer account provisioned')}>Provision phone sign-in</button>}
      {dialog.type==='route'&&<RouteForm route={route} save={save} submit={e=>submit(e,'route',f=>({...Object.fromEntries(f),id:route?.id,days:f.getAll('days').map(Number)}))}/>}
      {dialog.type==='list'&&<form className="form-stack" onSubmit={e=>submit(e,'list')}><label>Price list name<input name="name" required/></label><p className="muted">Starts with the current default list prices.</p>{save}</form>}
      {dialog.type==='price'&&p&&<form className="form-stack" onSubmit={e=>submit(e,'price',f=>({list_id:list,product_id:p.id,amount:minor(f.get('amount'))}))}><p>{p.name} · {listName(list)}</p><label>Price (₹)<input name="amount" required inputMode="decimal" defaultValue={data.prices.find(x=>x.product_id===p.id&&x.list_id===list)?.amount!==undefined?data.prices.find(x=>x.product_id===p.id&&x.list_id===list)!.amount/100:''}/></label>{save}</form>}
      {dialog.type==='offer'&&<OfferForm offer={offer} data={data} list={list} save={save} submit={e=>submit(e,'offer',f=>({...Object.fromEntries(f),id:offer?.id,amount:minor(f.get('amount'))}))}/>}
      {dialog.type==='import'&&<>
        <div className="actions"><button className="button" onClick={()=>download('product-template.csv',[columns,['DEMO-1','Example product','Pantry','case',12,'packs','100.00','true','false','false']])}>Download CSV template</button>
          <label className="file-input">Choose CSV<input type="file" accept=".csv,text/csv" onChange={async e=>{
            const file=e.target.files?.[0];if(!file) return;
            setFilename(file.name);
            setPreview(file.size>1024*1024?[{line:1,sku:'',name:'',errors:['File must be under 1 MB']}]:validateImport(await file.text()));
          }}/></label></div>
        {filename&&<p className="muted">{filename} · Existing SKUs will be updated.</p>}
        {preview.length>0?<StaffRecords label="Import preview" columns={[{label:'Row'},{label:'SKU / Product',mobile:'title'},{label:'Validation'}]}
          rows={preview.map(r=>({id:String(r.line),cells:[r.line,<>{r.sku}<small>{r.name}</small></>,
            r.errors.length?<span key="errors" className="field-error">{r.errors.join('. ')}</span>:'Ready',
          ]}))}/>:filename&&<Empty>No product rows found</Empty>}
        {error}<button className="button primary" disabled={op.busy||!preview.length||preview.some(r=>r.errors.length>0)} onClick={()=>void op.run(async()=>{await api('products',{rows:preview.map(r=>r.product)});setDialog(null);},'Products imported')}>Commit import</button>
      </>}
    </div></Modal>}
  </>;
}

function ProductForm({product:p,amount,save,submit}:{product?:Product;amount?:number;save:ReactNode;submit:(e:FormEvent<HTMLFormElement>)=>void}) {
  return <form className="form-stack" onSubmit={submit}><div className="form-grid">
    <label>Product name<input name="name" defaultValue={p?.name} required/></label><label>SKU<input name="sku" defaultValue={p?.sku} required/></label>
    <label>Category<input name="category" defaultValue={p?.category} required/></label><label>Selling unit<input name="unit" defaultValue={p?.unit} placeholder="case" required/></label>
    <label>Pack size<input name="pack_size" type="number" min="1" max="10000" defaultValue={p?.pack_size??1} required/></label>
    <label>Items in pack<input name="pack_item" defaultValue={p?.pack_item} placeholder="bottles" required/></label>
    <label>Default price (₹)<input name="amount" defaultValue={amount===undefined?'':amount/100} inputMode="decimal" required/></label>
  </div><div className="actions"><label className="check"><input name="available" type="checkbox" defaultChecked={p?.available??true}/> Available</label>
    <label className="check"><input name="featured" type="checkbox" defaultChecked={p?.featured}/> Featured</label><label className="check"><input name="is_new" type="checkbox" defaultChecked={p?.is_new}/> New arrival</label></div>{save}</form>;
}

function ShopForm({shop:s,data,save,submit}:{shop?:Shop;data:State;save:ReactNode;submit:(e:FormEvent<HTMLFormElement>)=>void}) {
  return <form className="form-stack" onSubmit={submit}>
    <div className="form-grid"><label>Shop name<input name="name" defaultValue={s?.name} required/></label><label>Phone (E.164)<input name="phone" type="tel" placeholder="+919000000000" defaultValue={s?.phone??''}/></label></div>
    <label>Address<textarea name="address" defaultValue={s?.address} required/></label><div className="form-grid">
      <label>Route<select name="route_id" defaultValue={s?.route_id??''}><option value="">Unassigned</option>{data.routes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Price list<select name="price_list_id" defaultValue={s?.price_list_id??''}><option value="">Use default</option>{data.lists.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>Payment terms (days)<input name="terms" type="number" min="0" max="365" defaultValue={s?.terms??14} required/></label></div>
    <label className="check"><input name="approved" type="checkbox" defaultChecked={s?.approved??true}/> Approved shop</label>{save}
  </form>;
}

function RouteForm({route:r,save,submit}:{route?:Route;save:ReactNode;submit:(e:FormEvent<HTMLFormElement>)=>void}) {
  return <form className="form-stack" onSubmit={submit}><div className="form-grid">
    <label>Route name<input name="name" defaultValue={r?.name} required/></label><label>Local cutoff<input name="cutoff" type="time" defaultValue={r?.cutoff.slice(0,5)??'14:00'} required/></label></div>
    <fieldset><legend>Delivery days</legend><div className="actions">{days.map((day,i)=><label className="check" key={day}><input type="checkbox" name="days" value={i} defaultChecked={r?.days.includes(i)}/>{day}</label>)}</div></fieldset>{save}
  </form>;
}

function OfferForm({offer:o,data,list,save,submit}:{offer?:Offer;data:State;list:string;save:ReactNode;submit:(e:FormEvent<HTMLFormElement>)=>void}) {
  const zone=data.distributor.time_zone;
  return <form className="form-stack" onSubmit={submit}><div className="form-grid">
    <label>Price list<select name="list_id" defaultValue={o?.list_id??list} required>{data.lists.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <label>Product<select name="product_id" defaultValue={o?.product_id} required>{data.products.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <label>Start ({zone})<input name="starts_at" type="datetime-local" defaultValue={o?localTime(o.starts_at,zone):''} required/></label>
    <label>End ({zone})<input name="ends_at" type="datetime-local" defaultValue={o?localTime(o.ends_at,zone):''} required/></label>
    <label>Offer price (₹)<input name="amount" inputMode="decimal" defaultValue={o?o.amount/100:''} required/></label>
  </div>{save}</form>;
}

