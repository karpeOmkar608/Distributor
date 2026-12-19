'use client';

import { useEffect } from 'react';

export function ServiceWorker() {
  useEffect(()=>{
    if(window.isSecureContext && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(error=>{
        console.warn('Supplyline could not register its offline screen',error);
      });
    }
  },[]);
  return null;
}
