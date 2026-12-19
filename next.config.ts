import type { NextConfig } from 'next';

const config: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite'],
  outputFileTracingIncludes: { '/*': ['./supabase/migrations/*.sql', './supabase/demo/*.sql', './supabase/seed.sql'] },
  async headers() {
    return [{
      source:'/sw.js',
      headers:[{key:'Cache-Control',value:'no-cache, no-store, must-revalidate'}],
    }];
  },
};
export default config;

