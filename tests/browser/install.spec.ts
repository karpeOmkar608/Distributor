import { chromium, expect, test } from '@playwright/test';

test('Supplyline is installable and shows a reconnect screen without account data',async({baseURL,channel},testInfo)=>{
  const context=await chromium.launchPersistentContext(testInfo.outputPath('profile'),{baseURL,channel});
  try {
    await checkApp(context);
  } finally {
    await context.close();
  }
});

async function checkApp(context:Awaited<ReturnType<typeof chromium.launchPersistentContext>>) {
  const page=context.pages()[0]??await context.newPage();
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href','/manifest.webmanifest');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href','/icons/supplyline-apple.png');
  await page.getByText('Install Supplyline',{exact:true}).click();
  await expect(page.getByText(/Open as Web App/)).toBeVisible();

  const response=await page.request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest=await response.json();
  expect(manifest).toMatchObject({name:'Supplyline',start_url:'/',scope:'/',display:'standalone'});
  const icons: {src:string;sizes:string;purpose:string}[]=manifest.icons;
  expect(icons.map(icon=>icon.purpose+' '+icon.sizes)).toEqual(['any 192x192','any 512x512','maskable 512x512']);
  for(const icon of icons) {
    const image=await page.request.get(icon.src);
    expect(image.ok()).toBe(true);
    expect(image.headers()['content-type']).toContain('image/png');
    const bytes=await image.body();
    const [width,height]=icon.sizes.split('x').map(Number);
    expect([bytes.readUInt32BE(16),bytes.readUInt32BE(20)]).toEqual([width,height]);
  }

  await expect.poll(()=>page.evaluate(async()=>(await navigator.serviceWorker.getRegistration())?.active?.state)).toBe('activated');
  await page.goto('/login');
  await expect.poll(()=>page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL??'')).toMatch(/\/sw\.js$/);
  const devTools=await context.newCDPSession(page);
  const installability=await devTools.send('Page.getInstallabilityErrors');
  expect(installability.installabilityErrors).toEqual([]);
  await devTools.detach();

  await page.getByRole('button',{name:/^The Corner Store/}).click();
  await expect(page.getByRole('heading',{name:'Wholesale catalog'})).toBeVisible();
  await page.goto(manifest.start_url);
  await expect(page).toHaveURL(/\/shop$/);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading',{name:'You’re offline'})).toBeVisible();
  await expect(page.getByText('The Corner Store')).toHaveCount(0);
  await context.setOffline(false);
  await page.getByRole('link',{name:'Try again'}).click();
  await expect(page.getByRole('heading',{name:'Wholesale catalog'})).toBeVisible();
}
