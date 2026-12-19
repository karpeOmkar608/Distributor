const currency = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:2});
export const money = (amount:number) => currency.format(amount/100);
export const date = (value:string|null, options?:Intl.DateTimeFormatOptions) => value
  ? new Intl.DateTimeFormat('en-IN',options ?? {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
      .format(new Date(value.length===10 ? value+'T00:00:00Z' : value))
  : 'To be confirmed';
export const localDay = (value:string,zone:string) => new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
export const unitLabel = (unit:string,quantity:number) => quantity===1 ? unit : unit.endsWith('s') ? unit : unit+'s';
export const quantityLabel = (quantity:number,unit:string,pack:number,item:string) => `${quantity} ${unitLabel(unit,quantity)} × ${pack} ${item}`;
export function minor(value:FormDataEntryValue|string|null) {
  const s=String(value??'').trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) throw new Error('Enter a valid amount with up to two decimal places');
  const [whole,fraction='']=s.split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}
export function csv(values:(string|number|null)[][]) {
  return '\ufeff'+values.map(row=>row.map(value=>{
    const str=String(value??'');
    const safe=typeof value==='string' && /^[\s]*[=+\-@\t\r]/.test(str) ? "'"+str : str;
    return '"'+safe.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n');
}
export function download(file:string,values:(string|number|null)[][]) {
  const url=URL.createObjectURL(new Blob([csv(values)],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;
  a.download=file;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

