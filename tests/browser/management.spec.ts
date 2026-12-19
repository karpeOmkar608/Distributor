import { test, expect } from '@playwright/test';

test('staff previews CSV errors and commits a corrected product import',async({page})=>{
  await page.goto('/login');
  await page.getByRole('button',{name:/^Distributor dashboard/}).click();
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  await page.getByRole('button',{name:'Products',exact:true}).click();
  await page.getByRole('button',{name:'Import CSV'}).click();
  const input=page.getByLabel('Choose CSV');
  const header='sku,name,category,unit,pack_size,pack_item,price,available,featured,is_new\n';
  await input.setInputFiles({name:'invalid.csv',mimeType:'text/csv',
    buffer:Buffer.from(header+'QA-CSV-100,Test Tea,Beverages,case,0,boxes,125.50,true,false,true\n')});
  await expect(page.getByText(/Pack size must be a whole number/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Commit import'})).toBeDisabled();
  await input.setInputFiles({name:'valid.csv',mimeType:'text/csv',
    buffer:Buffer.from(header+'QA-CSV-100,"Test Tea, Black",Beverages,case,6,boxes,125.50,true,false,true\n')});
  await expect(page.getByText('Ready',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Commit import'}).click();
  await expect(page.getByText('Products imported',{exact:true})).toBeVisible();
  const row=page.getByRole('row').filter({hasText:'QA-CSV-100'});
  await expect(row.getByText('₹125.50')).toBeVisible();
  await expect(row.getByText('case × 6 boxes')).toBeVisible();
});

