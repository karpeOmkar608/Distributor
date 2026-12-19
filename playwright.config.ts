import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dataDir=mkdtempSync(join(tmpdir(),'supplyline-test-'));
export default defineConfig({
  testDir:'./tests/browser',
  timeout:100000,
  expect:{timeout:15000},
  use:{baseURL:'http://127.0.0.1:3101',channel:process.env.PLAYWRIGHT_CHANNEL??'msedge',trace:'retain-on-failure'},
  webServer:{
    command:'npm run start -- --hostname 127.0.0.1 --port 3101',
    url:'http://127.0.0.1:3101/login',
    env:{DEMO_DATA_DIR:dataDir,NEXT_PUBLIC_SUPABASE_URL:'',DEMO_MODE:'true'},
    timeout:45000,
  },
});


