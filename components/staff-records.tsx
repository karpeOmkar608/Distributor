import type { ReactNode } from 'react';

type Column = {
  label: string;
  mobile?: 'title'|'subtitle'|'badge'|'action';
  right?: boolean;
  strong?: boolean;
};

export function StaffRecords({label,columns,rows}:{label:string;columns:Column[];rows:{id:string;cells:ReactNode[]}[]}) {
  return <div className="table-scroll staff-records">
    <table role="table" aria-label={label}>
      <thead role="rowgroup"><tr role="row">{columns.map(({label,right},i)=><th key={i} scope="col" role="columnheader" className={right?'right':undefined}>{label}</th>)}</tr></thead>
      <tbody role="rowgroup">{rows.map(({id,cells})=><tr role="row" key={id}>{columns.map(({label,mobile,right,strong},i)=>
        <td role="cell" key={i} className={['staff-record-cell',mobile&&'staff-row-'+mobile,right&&'right',strong&&'strong'].filter(Boolean).join(' ')}>
          {!mobile&&<span className="staff-field-label" aria-hidden="true">{label}</span>}
          <div className="staff-field-value">{cells[i]}</div>
        </td>)}</tr>)}</tbody>
    </table>
  </div>;
}
