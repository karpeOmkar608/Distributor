export type Member = {user_id:string; distributor_id:string; shop_id:string|null; role:'staff'|'retailer'; label:string};
export type Route = {id:string; name:string; days:number[]; cutoff:string};
export type Shop = {id:string; name:string; address:string; phone:string|null; terms:number; route_id:string|null; price_list_id:string|null; approved:boolean};
export type PriceList = {id:string; name:string; is_default:boolean};
export type Price = {product_id:string; list_id:string; amount:number};
export type Offer = Price & {id:string; starts_at:string; ends_at:string};
export type Product = {id:string; sku:string; name:string; category:string; unit:string; pack_size:number; pack_item:string; available:boolean; featured:boolean; is_new:boolean; price:number|null; regular:number|null};
export type Status = 'Submitted'|'Awaiting retailer'|'Confirmed'|'Packed'|'Out for delivery'|'Delivered'|'Declined';
export type Line = {product_id:string; name:string; sku:string; unit:string; pack_size:number; pack_item:string; price:number; quantity:number; proposed:number|null};
export type Order = {id:string; number:number; shop_id:string; route_id:string|null; created_at:string; delivery_day:string|null; status:Status; total:number; revision_total:number|null; revision_decision:'accepted'|'declined'|null; lines:Line[]};
export type Payment = {id:string; amount:number; paid_on:string; reference:string};
export type Invoice = {id:string; order_id:string; order_number:number; shop_id:string; number:string; amount:number; issued_on:string; due_on:string; paid:number; payments:Payment[]};
export type State = {
  member:Member; distributor:{id:string;name:string;minimum:number;time_zone:string}; today:string; delivery:string|null;
  routes:Route[]; shops:Shop[]; lists:PriceList[]; prices:Price[]; offers:Offer[]; products:Product[]; orders:Order[]; invoices:Invoice[];
};
export type Quote = {id:string; price:number|null; available:boolean; unit:string|null; pack_size:number|null; pack_item:string|null; changed:boolean};
export type CheckoutResult = {kind:'placed'; number:number; id:string} | {kind:'review'; items:Quote[]; total:number; delivery:string|null};

