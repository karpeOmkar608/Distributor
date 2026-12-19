import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Supplyline',
    short_name: 'Supplyline',
    description: 'Wholesale ordering, delivery tracking and account balances.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#faf9ff',
    background_color: '#faf9ff',
    icons: [
      { src: '/icons/supplyline-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/supplyline-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/supplyline-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
