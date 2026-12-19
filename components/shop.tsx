'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, Boxes, CalendarDays, ChevronRight, ClipboardList, Coffee, Download, GlassWater, Package, Plus, ReceiptText, RotateCcw, Search, ShoppingBag, Sparkles, Truck, UserRound, Wheat, X, Zap } from 'lucide-react';
import { date, download, money, quantityLabel } from '@/lib/format';
import type { CheckoutResult, Order, Product, State } from '@/lib/types';
import { orderTotal } from './orders';
import { InstallHelp } from './install-help';
import { api, Empty, Modal, Notice, Pill, Qty, SignOut, useOperation } from './shared';

type View='Catalog'|'Quick order'|'Orders'|'Account'|'Cart';
type CartItem={
  id:string;name:string;sku:string;quantity:number;price:number|null;unit:string;pack_size:number;pack_item:string;
  available:boolean;warning?:string;
};
const nav=[['Catalog',Package],['Quick order',Zap],['Cart',ShoppingBag],['Orders',ClipboardList],['Account',UserRound]] as const;
const collections=['All products','Featured','New arrivals','Offers'] as const;
const categoryIcons:Record<string,typeof Package>={Beverages:GlassWater,Pantry:Wheat,Snacks:Coffee,Household:Package};
const categoryTone:Record<string,string>={Beverages:'blue',Pantry:'amber',Snacks:'rose',Household:'green'};

function itemFrom(product:Product,quantity:number):CartItem {
  return {id:product.id,name:product.name,sku:product.sku,price:product.price,unit:product.unit,pack_size:product.pack_size,
    pack_item:product.pack_item,quantity,available:product.available&&product.price!==null};
}

export function ShopApp({data,demo}:{data:State;demo:boolean}) {
  const router=useRouter();
  const [view,setView]=useState<View>('Catalog');
  const [lastBrowse,setLastBrowse]=useState<'Catalog'|'Quick order'>('Catalog');
  const [collection,setCollection]=useState<(typeof collections)[number]>('All products');
  const [search,setSearch]=useState('');
  const [cart,setCart]=useState<Record<string,CartItem>>({});
  const [key,setKey]=useState('');
  const [reviewedDelivery,setReviewedDelivery]=useState<string|null|undefined>(undefined);
  const delivery=reviewedDelivery===undefined?data.delivery:reviewedDelivery;
  const [selected,setSelected]=useState('');
  const [message,setMessage]=useState('');
  const [from,setFrom]=useState('');
  const [until,setUntil]=useState('');
  const [accountTab,setAccountTab]=useState('invoices');
  const op=useOperation(()=>router.refresh());
  const chosen=data.orders.find(o=>o.id===selected);
  const items=Object.values(cart);
  const total=items.reduce((n,x)=>n+(x.available?(x.price??0)*x.quantity:0),0);
  const count=items.reduce((n,x)=>n+x.quantity,0);
  const outstanding=data.invoices.reduce((n,i)=>n+i.amount-i.paid,0);
  const revisions=data.orders.filter(o=>o.status==='Awaiting retailer').length;
  const browsing=view==='Catalog'||view==='Quick order';
  const showDock=count>0&&(browsing||view==='Cart');
  const favorites=new Map<string,number>();
  for(const order of data.orders.filter(o=>!['Declined','Awaiting retailer'].includes(o.status))) {
    for(const item of order.lines) if(order.revision_decision!=='accepted'||(item.proposed??item.quantity)>0) favorites.set(item.product_id,(favorites.get(item.product_id)??0)+1);
  }
  const frequently=[...data.products].filter(p=>favorites.has(p.id)).sort((a,b)=>(favorites.get(b.id)??0)-(favorites.get(a.id)??0));
  const products=(view==='Quick order'?frequently:data.products).filter(p=>p.price!==null&&
    (p.sku+' '+p.name+' '+p.category).toLowerCase().includes(search.trim().toLowerCase())&&
    (view==='Quick order'||collection==='All products'||(collection==='Featured'&&p.featured)||(collection==='New arrivals'&&p.is_new)||
    (collection==='Offers'&&p.price!==p.regular)));
  const statement=data.invoices.flatMap(i=>[
    {key:i.id,day:i.issued_on,kind:'Invoice',reference:i.number,amount:i.amount},
    ...i.payments.map(p=>({key:p.id,day:p.paid_on,kind:'Payment',reference:i.number+' · '+p.reference,amount:-p.amount})),
  ]).filter(row=>(!from||row.day>=from)&&(!until||row.day<=until)).sort((a,b)=>b.day.localeCompare(a.day));

  function navigate(next:View) {
    setView(next);setMessage('');op.clear();
    if(next==='Cart') {setReviewedDelivery(undefined);router.refresh();}
    if(next==='Catalog'||next==='Quick order') {
      if(next!==lastBrowse) setSearch('');
      setLastBrowse(next);
    }
    window.scrollTo(0,0);
  }
  function change(id:string,quantity:number,source?:Product) {
    if(!key) setKey(crypto.randomUUID());
    setCart(current=>{
      const next={...current};
      if(!quantity) delete next[id];
      else if(next[id]) next[id]={...next[id],quantity};
      else if(source) next[id]=itemFrom(source,quantity);
      return next;
    });
  }
  function reorder(order:Order) {
    if(items.length&&!window.confirm('Replace the items in your cart with this order?')) return;
    const next:Record<string,CartItem>={};
    for(const line of order.lines) {
      const quantity=order.revision_decision==='accepted'?line.proposed??line.quantity:line.quantity;
      if(!quantity) continue;
      const p=data.products.find(p=>p.id===line.product_id);
      const item=p?itemFrom(p,quantity):{...line,id:line.product_id,quantity,available:false};
      item.warning=!item.available?'Unavailable. Remove this item to continue.':item.price!==line.price
        ? 'Price changed from '+money(line.price)+' to '+money(item.price!)
        : item.pack_size!==line.pack_size||item.unit!==line.unit||item.pack_item!==line.pack_item?'Pack or selling unit changed. Review quantity.':undefined;
      next[item.id]=item;
    }
    setCart(next);setKey(crypto.randomUUID());setSelected('');
    navigate('Cart');
    setMessage('Previous order copied. Review prices and availability before placing it.');
  }
  function place() {
    void op.run(async()=>{
      const result=await api<CheckoutResult>('checkout',{key,items,delivery});
      if(result.kind==='review') {
        setCart(old=>{
          const next={...old};
          for(const q of result.items) if(next[q.id]) {
            const current=next[q.id];
            next[q.id]={...current,price:q.price,available:q.available,unit:q.unit??current.unit,pack_size:q.pack_size??current.pack_size,
              pack_item:q.pack_item??current.pack_item,warning:!q.available?'This item is now unavailable. Remove it to continue.':
                q.changed?'Price or pack changed since review. Please check the updated line.':undefined};
          }
          return next;
        });
        setReviewedDelivery(result.delivery);
        setMessage('Your order details changed. Review the updated total and delivery before placing the order again.');
      } else {
        setCart({});setKey('');setReviewedDelivery(undefined);setSelected(result.id);setView('Orders');
        window.scrollTo(0,0);
        setMessage('Order #'+result.number+' was placed successfully.');
      }
    },'');
  }

  return <div className={'shop-shell'+(showDock?' has-dock':'')}>
    <header className="shop-header">
      <div className="shop-identity"><span className="brand-mark"><Boxes size={22}/></span><div><strong>Supplyline</strong><small>{data.member.label}</small></div></div>
      {demo&&<span className="demo-chip"><i/>Demo mode</span>}
    </header>
    <main className="shop-content">
      {message&&<Notice>{message}</Notice>}{op.error&&!selected&&<Notice error>{op.error}</Notice>}
      {browsing&&<>
        <div className="shop-title">
          <p>{data.distributor.name}</p>
          <h1>{view==='Catalog'?'Wholesale catalog':'Quick order'}</h1>
        </div>
        <div className="shop-search">
          <Search size={20} aria-hidden="true"/>
          <input aria-label="Search catalog" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search product name or SKU"/>
          {search&&<button aria-label="Clear search" onClick={()=>setSearch('')}><X size={17}/></button>}
        </div>
        {view==='Catalog'&&<>
          <div className="shop-tabs catalog-tabs" role="group" aria-label="Catalog collection">{collections.map(c=><button aria-pressed={collection===c} key={c} onClick={()=>setCollection(c)}>{c}</button>)}</div>
          {!search.trim()&&<div className="delivery-preview"><span className="delivery-icon"><Truck size={21}/></span><span><small>Next eligible delivery</small><strong>{delivery?date(delivery,{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}):'Staff will confirm'}</strong></span><CalendarDays size={18} className="delivery-calendar"/></div>}
        </>}
        <div className="shop-list-heading"><h2>{view==='Quick order'?'Frequently ordered':search.trim()?'Search results':collection}</h2><span>{products.length} {products.length===1?'product':'products'}</span></div>
        {products.length?<div className="shop-list">{products.map(p=>{
          const Icon=categoryIcons[p.category]??Package;
          const promo=p.regular!==p.price;
          return <article className="product-card panel" key={p.id}>
            <div className={'product-icon '+(categoryTone[p.category]??'violet')}><Icon size={25} strokeWidth={1.65}/></div>
            <div className="product-info"><h3>{p.name}</h3><p>{p.sku} · 1 {p.unit} × {p.pack_size} {p.pack_item}</p>
              <div className="product-tags">
                {!p.available&&<Pill status="Unavailable"/>}{promo&&<span className="pill violet"><Sparkles size={11}/> Offer</span>}
                {p.is_new&&<span className="pill green">New arrival</span>}
              </div></div>
            <div className="product-bottom"><div className="product-price"><strong>{money(p.price!)}</strong><small> / {p.unit}</small>{promo&&<del>{money(p.regular!)}</del>}</div>
              {cart[p.id]?<Qty value={cart[p.id].quantity} label={p.name} change={n=>change(p.id,n,p)} disabled={!p.available}/>:
                <button className="shop-add" aria-label={'Add '+p.unit} disabled={!p.available} onClick={()=>change(p.id,1,p)}><Plus size={16}/> Add</button>}
            </div>
          </article>;
        })}</div>:<section className="panel"><Empty>{view==='Quick order'&&!frequently.length?'Frequently ordered items will appear after your first order.':'No matching products.'}</Empty></section>}
      </>}
      {view==='Cart'&&<><button className="shop-back" onClick={()=>navigate(lastBrowse)}><ArrowLeft size={17}/> Continue shopping</button><div className="shop-title"><h1>Review your cart</h1><p>{items.length} {items.length===1?'product':'products'}</p></div>
        {!items.length?<section className="panel"><Empty>Your cart is empty</Empty></section>:<div className="cart-grid"><section className="panel">
          {items.map(x=><div className="cart-row" key={x.id}><div><strong>{x.name}</strong><small>{x.sku} · {quantityLabel(x.quantity,x.unit,x.pack_size,x.pack_item)}</small>
            {x.warning&&<p className="field-error">{x.warning}</p>}</div>
            <div className="cart-row-actions"><div><strong>{x.available&&x.price!==null?money(x.price*x.quantity):'—'}</strong>{x.price!==null&&<small>{money(x.price)} per {x.unit}</small>}</div>
              {x.available&&x.price!==null?<Qty label={x.name} value={x.quantity} change={n=>change(x.id,n)}/>:<button className="button danger" onClick={()=>change(x.id,0)}>Remove</button>}</div></div>)}
        </section><section className="panel cart-summary"><h2>Order summary</h2>
          <div className="summary-line"><span>Minimum order</span><strong>{money(data.distributor.minimum)}</strong></div>
          <div className="summary-line"><span>Total</span><strong>{money(total)}</strong></div>
          <div className="notice"><CalendarDays size={18}/><span>{delivery?'Next eligible delivery: '+date(delivery,{weekday:'long',day:'numeric',month:'short',timeZone:'UTC'}):'Staff will confirm your delivery date.'}</span></div>
          {total<data.distributor.minimum&&<p className="field-error">Add {money(data.distributor.minimum-total)} to reach the minimum.</p>}
        </section></div>}
      </>}
      {view==='Orders'&&<><div className="shop-title"><h1>Your orders</h1>{revisions>0&&<p>{revisions} {revisions===1?'order needs':'orders need'} your approval</p>}</div>
        {!data.orders.length?<section className="panel"><Empty>No orders placed yet</Empty></section>:<div className="order-cards">
          {data.orders.map(o=><article className="panel order-card" key={o.id}><div className="detail-top"><div><h2>Order #{o.number}</h2><p>{date(o.created_at,{timeZone:data.distributor.time_zone,dateStyle:'medium'})}</p></div><Pill status={o.status}/></div>
            <div className="summary-line"><span>Delivery</span><strong>{date(o.delivery_day)}</strong></div>
            <div className="summary-line"><span>{o.status==='Awaiting retailer'?'Proposed total':'Total'}</span><strong>{money(o.status==='Awaiting retailer'?o.revision_total??o.total:orderTotal(o))}</strong></div>
            <div className="actions"><button className={'button'+(o.status==='Awaiting retailer'?' primary':'')} onClick={()=>{setSelected(o.id);op.clear();}}>{o.status==='Awaiting retailer'?'Review revision':'Order details'}<ChevronRight size={16}/></button><button className="button" onClick={()=>reorder(o)}><RotateCcw size={15}/> Reorder</button></div>
          </article>)}
        </div>}
      </>}
      {view==='Account'&&<>
        <div className="shop-account-heading"><div className="shop-title"><h1>Account</h1><p>{data.member.label}</p></div><SignOut/></div>
        <div className="account-balance"><div><span>Outstanding balance</span><strong>{money(outstanding)}</strong></div><span className="balance-icon"><ReceiptText size={25}/></span></div>
        <div className="shop-tabs account-tabs" role="group" aria-label="Account view"><button aria-pressed={accountTab==='invoices'} onClick={()=>setAccountTab('invoices')}>Invoices</button><button aria-pressed={accountTab==='statement'} onClick={()=>setAccountTab('statement')}>Account statement</button></div>
        {accountTab==='invoices'?data.invoices.length?<div className="shop-list">
          {data.invoices.map(i=><article className="panel shop-invoice" key={i.id}>
            <div className="detail-top"><div><h2>{i.number}</h2><p>Order #{i.order_number} · Due {date(i.due_on)}</p></div><Pill status={i.amount===i.paid?'Paid':i.due_on<data.today?'Overdue':'Open'}/></div>
            <dl className="invoice-amounts"><div><dt>Amount</dt><dd>{money(i.amount)}</dd></div><div><dt>Paid</dt><dd>{money(i.paid)}</dd></div><div><dt>Balance</dt><dd>{money(i.amount-i.paid)}</dd></div></dl>
          </article>)}
        </div>:<section className="panel"><Empty>No invoices recorded</Empty></section>:<section className="panel">
          <div className="shop-statement-filters"><label>From<input aria-label="Statement from" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
            <label>To<input aria-label="Statement to" type="date" value={until} min={from||undefined} onChange={e=>setUntil(e.target.value)}/></label>
            <button className="button" onClick={()=>download('account-statement.csv',[['Date','Type','Reference','Amount (INR)'],...statement.map(s=>[s.day,s.kind,s.reference,s.amount/100])])}><Download size={16}/> Download CSV</button></div>
          {statement.length?<ul className="shop-statement">
            {statement.map(s=><li key={s.key}><div><strong>{s.reference}</strong><small>{s.kind} · {date(s.day)}</small></div><strong>{money(s.amount)}</strong></li>)}
          </ul>:<Empty>No statement entries for these dates</Empty>}
        </section>}
        <InstallHelp/>
      </>}
    </main>
    <footer className="shop-footer">
      {showDock&&<div className="shop-dock">
        {view==='Cart'?<button className="shop-dock-button" disabled={op.busy||!key||total<data.distributor.minimum||items.some(x=>!x.available)} onClick={place}>
          <span>{op.busy?'Checking order…':'Place order'}</span><strong>{money(total)}</strong><ArrowRight size={19}/>
        </button>:<button className="shop-dock-button" onClick={()=>navigate('Cart')}><ShoppingBag size={19}/><span>Review cart</span><strong>{money(total)}</strong><ChevronRight size={19}/></button>}
      </div>}
      <nav className="shop-nav" aria-label="Retailer navigation">
        {nav.map(([item,Icon])=><button aria-label={item==='Cart'?'Cart, '+count+' units':undefined} aria-current={view===item?'page':undefined} key={item} onClick={()=>navigate(item)}>
          <span className="shop-nav-icon"><Icon size={21} strokeWidth={1.9}/>{item==='Cart'&&count>0&&<i className="shop-nav-count">{count>99?'99+':count}</i>}{item==='Orders'&&revisions>0&&<i className="shop-nav-dot"/>}</span>
          <span>{item}</span>
        </button>)}
      </nav>
    </footer>
    {chosen&&<Modal title={'Order #'+chosen.number} close={()=>{setSelected('');op.clear();}}><div className="modal-body">
      <div className="detail-top"><div><strong>Delivery</strong><p>{date(chosen.delivery_day)}</p></div><Pill status={chosen.status}/></div>
      <ul className="shop-order-lines">{chosen.lines.map(line=><li key={line.product_id}>
        <div><strong>{line.name}</strong><small>{line.sku} · {quantityLabel(line.quantity,line.unit,line.pack_size,line.pack_item)}</small>
          {line.proposed!==null&&<small>Revised · {quantityLabel(line.proposed,line.unit,line.pack_size,line.pack_item)}</small>}</div>
        <div className="right"><strong>{money(line.price)}</strong><small>per {line.unit}</small></div>
      </li>)}</ul>
      <div className="summary-line"><span>Original total</span><strong>{money(chosen.total)}</strong></div>
      {chosen.revision_total!==null&&<div className="summary-line"><span>Revised total {chosen.revision_decision&&'· '+chosen.revision_decision}</span><strong>{money(chosen.revision_total)}</strong></div>}
      {op.error&&<Notice error>{op.error}</Notice>}{op.success&&<Notice>{op.success}</Notice>}
      {chosen.status==='Awaiting retailer'?<><p className="muted">Review the revised quantities and total before accepting.</p><div className="actions">
        <button disabled={op.busy} className="button primary" onClick={()=>void op.run(async()=>{await api('decision',{id:chosen.id,decision:'accept'});},'Revision accepted')}>Accept revision</button>
        <button disabled={op.busy} className="button danger" onClick={()=>void op.run(async()=>{await api('decision',{id:chosen.id,decision:'decline'});},'Revision declined')}>Decline revision</button>
      </div></>:<button className="button" onClick={()=>reorder(chosen)}><RotateCcw size={16}/> Reorder</button>}
    </div></Modal>}
  </div>;
}



