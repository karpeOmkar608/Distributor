import { expect, test } from '@playwright/test';

test.use({viewport:{width:320,height:640},isMobile:true,hasTouch:true});

test('retailer navigation and checkout stay accessible on a narrow phone',async({page})=>{
  await page.goto('/login');
  await page.getByRole('button',{name:/^The Corner Store/}).click();
  await expect(page.getByRole('heading',{name:'Wholesale catalog'})).toBeVisible();

  const nav=page.getByRole('navigation',{name:'Retailer navigation'});
  const checkWidth=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  await checkWidth();
  await expect(nav.getByRole('button',{name:'Catalog'})).toHaveAttribute('aria-current','page');
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await expect(nav).toBeInViewport({ratio:1});

  await page.getByRole('textbox',{name:'Search catalog'}).fill('BEV-101');
  await page.getByRole('button',{name:'Add case'}).click();
  await page.getByRole('button',{name:'Increase Sparkling Water 500 ml'}).click();
  await expect(page.getByRole('button',{name:/Review cart/})).toBeInViewport({ratio:1});
  await page.getByRole('button',{name:/Review cart/}).click();
  await expect(page.getByRole('heading',{name:'Review your cart'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Place order/})).toBeInViewport({ratio:1});
  await checkWidth();

  await nav.getByRole('button',{name:'Account',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Account',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'NW-1041'})).toBeVisible();
  await page.getByRole('button',{name:'Account statement',exact:true}).click();
  await expect(page.getByRole('button',{name:'Download CSV'})).toBeVisible();
  await checkWidth();
});

test('staff can review orders, record payments and manage products from a narrow phone',async({page})=>{
  await page.goto('/login');
  await page.getByRole('button',{name:/^Distributor dashboard/}).click();
  await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible();
  const nav=page.getByRole('navigation',{name:'Staff quick navigation'});
  const checkWidth=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  await checkWidth();
  await nav.getByRole('button',{name:'Orders',exact:true}).click();
  await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('Delivered');
  const order=page.getByRole('row').filter({hasText:'#1042'});
  await order.getByRole('button',{name:'Open',exact:true}).click();
  const orderSheet=page.getByRole('dialog',{name:'Order #1042'});
  await expect(orderSheet.getByRole('table',{name:'Order items'})).toBeVisible();
  await checkWidth();
  await orderSheet.getByRole('button',{name:'Close dialog'}).click();

  await nav.getByRole('button',{name:'Deliveries',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Deliveries'})).toBeVisible();
  await page.getByRole('button',{name:'Daily pick list',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Daily pick list'})).toBeVisible();
  await checkWidth();

  await nav.getByRole('button',{name:'Invoices',exact:true}).click();
  await page.getByRole('row').filter({hasText:'NW-1042'}).getByRole('button',{name:'Open',exact:true}).click();
  const invoiceSheet=page.getByRole('dialog',{name:'Invoice details'});
  await invoiceSheet.getByLabel('Amount (₹)',{exact:true}).fill('1');
  await invoiceSheet.getByLabel('Reference',{exact:true}).fill('PHONE-CHECK');
  await invoiceSheet.getByRole('button',{name:'Save payment'}).click();
  await expect(invoiceSheet.getByText('Payment recorded',{exact:true})).toBeVisible();
  await expect(invoiceSheet.getByText('PHONE-CHECK',{exact:true})).toBeVisible();
  await checkWidth();
  await invoiceSheet.getByRole('button',{name:'Close dialog'}).click();

  await nav.getByRole('button',{name:'More'}).click();
  const menu=page.getByRole('navigation',{name:'Staff navigation'});
  await menu.getByRole('button',{name:'Products',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Products'})).toBeVisible();
  await expect(menu).toBeHidden();
  await expect(nav).toBeInViewport({ratio:1});
  await page.getByRole('textbox',{name:'Search products'}).fill('BEV-101');
  await page.getByRole('row').filter({hasText:'BEV-101'}).getByRole('button',{name:'Edit',exact:true}).click();
  const productSheet=page.getByRole('dialog',{name:'Edit product'});
  await expect(productSheet.getByLabel('Product name')).toHaveValue('Sparkling Water 500 ml');
  await checkWidth();
});
