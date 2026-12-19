'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownToLine, ArrowRight, Bell, Boxes, CalendarDays, ChevronDown, ChevronRight, ClipboardList, Clock3, FileText, LayoutDashboard, Menu, Package, Route as RouteIcon, Settings, Store, Tags, Truck, X } from 'lucide-react';
import { date, localDay, money } from '@/lib/format';
import type { Order, State, Status } from '@/lib/types';
import { Brand, Empty, Pill, SignOut } from './shared';
import { OrderQueue } from './orders';
import { Management } from './management';
import { Billing } from './billing';
import { StaffRecords } from './staff-records';

type Screen='Overview'|'Orders'|'Deliveries'|'Products'|'Retailers'|'Routes'|'Pricing & offers'|'Invoices'|'Settings';

const groups=[
  {label:'WORKSPACE',items:[['Overview',LayoutDashboard],['Orders',ClipboardList],['Deliveries',Truck],['Invoices',FileText]]},
  {label:'MANAGEMENT',items:[['Products',Package],['Retailers',Store],['Routes',RouteIcon],['Pricing & offers',Tags]]},
  {label:'PREFERENCES',items:[['Settings',Settings]]},
] as const;
const mobileTabs=groups[0].items;
const total=(order:Order)=>order.revision_decision==='accepted'?order.revision_total??order.total:order.total;

export function Dashboard({data,demo}:{data:State;demo:boolean}) {
  const router=useRouter();
  const [screen,setScreen]=useState<Screen>('Overview');
  const [filter,setFilter]=useState('');
  const [selected,setSelected]=useState('');
  const [menu,setMenu]=useState(false);
  const [alerts,setAlerts]=useState(false);
  const submitted=data.orders.filter(o=>o.status==='Submitted').length;
  const pending=data.orders.filter(o=>o.status==='Awaiting retailer').length;
  const deliveries=data.orders.filter(o=>o.delivery_day===data.today && ['Confirmed','Packed','Out for delivery'].includes(o.status)).length;
  const overdue=data.invoices.filter(i=>i.paid<i.amount && i.due_on<data.today).length;
  const go=(to:Screen,withFilter='',order='')=>{
    setScreen(to);setFilter(withFilter);setSelected(order);setMenu(false);setAlerts(false);
    window.scrollTo(0,0);
  };
  const stats=[
    {label:'Awaiting confirmation',value:submitted,detail:'Orders to review',icon:ClipboardList,tone:'violet',go:()=>go('Orders','Submitted')},
    {label:'Retailer approval',value:pending,detail:'Revisions awaiting a reply',icon:Clock3,tone:'amber',go:()=>go('Orders','Awaiting retailer')},
    {label:'Deliveries today',value:deliveries,detail:'Orders on today’s routes',icon:Truck,tone:'blue',go:()=>go('Deliveries','today')},
    {label:'Overdue invoices',value:overdue,detail:'Invoices requiring follow-up',icon:FileText,tone:'rose',go:()=>go('Invoices','overdue')},
  ];
  const todayLabel=date(data.today,{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  return <div className="shell staff-shell">
    {menu&&<button className="staff-menu-shade" tabIndex={-1} aria-label="Dismiss menu" onClick={()=>setMenu(false)}/>}
    <aside id="staff-menu" className={'sidebar '+(menu?'show':'')}><div className="sidebar-head"><Brand/><button className="icon-button mobile-only" aria-label="Close menu" onClick={()=>setMenu(false)}><X size={20}/></button></div>
      <div className="workspace"><span className="workspace-mark">N</span><span><strong>{data.distributor.name}</strong><small>Distributor workspace</small></span><ChevronDown size={14}/></div>
      <nav aria-label="Staff navigation">{groups.map(group=><div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>
        {group.items.map(([name,Icon])=><button key={name} className={screen===name?'active':''} aria-current={screen===name?'page':undefined} onClick={()=>go(name)}><Icon size={18}/><span>{name}</span>{name==='Orders'&&submitted>0&&<small>{submitted}</small>}</button>)}
      </div>)}</nav>
      <div className="sidebar-footer"><div className="avatar">{data.member.label.split(' ').map(x=>x[0]).slice(0,2).join('')}</div><div><strong>{data.member.label}</strong><small>Distributor staff</small></div><SignOut/></div>
    </aside>
    <div className="main-shell"><header className="topbar">
      <div className="staff-identity"><span className="brand-mark"><Boxes size={22}/></span><div><strong>{data.distributor.name}</strong><small>Distributor workspace</small></div></div>
      <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14}/><strong>{screen}</strong></div>
      <div className="topbar-actions">{demo&&<span className="demo-chip"><i/>Demo mode</span>}<button className="icon-button bell" aria-expanded={alerts} aria-label="Work queue notifications" onClick={()=>setAlerts(!alerts)}><Bell size={19}/>{submitted>0&&<i/>}</button>
        {alerts&&<div className="popover">{stats.map(s=><button key={s.label} onClick={s.go}>{s.label}<strong>{s.value}</strong></button>)}</div>}
      </div></header>
    <main className="dashboard-content">
      {screen==='Overview'&&<>
        <div className="page-heading staff-overview-heading"><div><div className="dashboard-date"><CalendarDays size={15}/>{todayLabel}</div><h1>Overview</h1><p>Here’s what’s happening across your wholesale operation.</p></div><button className="button primary" onClick={()=>go('Orders')}><ClipboardList size={16}/> View orders <ArrowRight size={16}/></button></div>
        <h2 className="staff-queue-title">Work queue</h2>
        <section className="stats-grid" aria-label="Daily work queue">{stats.map(s=><button className="stat-card panel" onClick={s.go} key={s.label}>
          <div className="stat-top"><span className={'tile-icon '+s.tone}><s.icon size={21}/></span><ArrowRight size={17}/></div>
          <strong>{s.value}</strong><span className="stat-label">{s.label}</span><small>{s.detail}</small>
        </button>)}</section>
        <div className="overview-grid">
          <section className="panel recent"><div className="panel-heading"><div><h2>Recent orders</h2><p>Latest activity across your retail shops</p></div><button className="button small" onClick={()=>go('Orders')}>View all <ArrowRight size={14}/></button></div>
          {data.orders.length?<StaffRecords label="Recent orders" columns={[
            {label:'Order',mobile:'title'},{label:'Retailer',mobile:'subtitle',strong:true},{label:'Status',mobile:'badge'},{label:'Total',right:true,strong:true},
          ]} rows={data.orders.slice(0,6).map(o=>({id:o.id,cells:[
            <><button className="text-link" onClick={()=>go('Orders','',o.id)}>#{o.number}</button><small>{date(localDay(o.created_at,data.distributor.time_zone),{day:'numeric',month:'short',timeZone:'UTC'})}</small></>,
            data.shops.find(s=>s.id===o.shop_id)?.name,<Pill key="status" status={o.status}/>,money(total(o)),
          ]}))}/>:<Empty>No orders yet</Empty>}
          </section>
          <div className="overview-side">
            <section className="panel route-panel"><div className="panel-heading"><div><h2>Today’s routes</h2><p>Scheduled delivery workload</p></div><span className="tile-icon violet"><Truck size={19}/></span></div>
              {data.routes.length?data.routes.map(r=>{const n=data.orders.filter(o=>o.route_id===r.id&&o.delivery_day===data.today&&['Confirmed','Packed','Out for delivery'].includes(o.status)).length;return <button className="route-summary" key={r.id} onClick={()=>go('Deliveries','today:'+r.id)}><span><strong>{r.name}</strong><small>{n} {n===1?'order':'orders'} due</small></span><ChevronRight size={16}/></button>; }):<Empty>No routes configured</Empty>}
              <button className="route-footer" onClick={()=>go('Deliveries')}><ArrowDownToLine size={16}/> Open daily pick list <ArrowRight size={16}/></button>
            </section>
            <section className="panel balance-card"><span className="tile-icon green"><FileText size={19}/></span><p>Outstanding balance</p><strong>{money(data.invoices.reduce((n,i)=>n+i.amount-i.paid,0))}</strong><button onClick={()=>go('Invoices','outstanding')}>View outstanding invoices <ArrowRight size={15}/></button></section>
          </div>
        </div>
      </>}
      {(screen==='Orders'||screen==='Deliveries')&&<OrderQueue key={screen+filter+selected} data={data} delivery={screen==='Deliveries'} initial={filter as Status} selected={selected} refresh={()=>router.refresh()}/>}
      {screen==='Invoices'&&<Billing key={filter} data={data} initial={filter} refresh={()=>router.refresh()}/>}
      {(['Products','Retailers','Routes','Pricing & offers','Settings'] as Screen[]).includes(screen)&&<Management key={screen} screen={screen} data={data} demo={demo} refresh={()=>router.refresh()}/>}
    </main></div>
    <nav className="staff-bottom-nav" aria-label="Staff quick navigation">
      {mobileTabs.map(([name,Icon])=><button key={name} aria-current={screen===name?'page':undefined} onClick={()=>go(name)}><span><Icon size={21}/></span>{name}</button>)}
      <button aria-controls="staff-menu" aria-expanded={menu} aria-current={mobileTabs.some(([name])=>name===screen)?undefined:'page'} onClick={()=>setMenu(!menu)}><span><Menu size={21}/></span>More</button>
    </nav>
  </div>;
}

