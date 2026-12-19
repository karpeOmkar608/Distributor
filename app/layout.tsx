import type { Metadata, Viewport } from 'next';
import { ServiceWorker } from '@/components/service-worker';
import './globals.css';

export const metadata:Metadata={
  title:'Supplyline | Wholesale ordering',
  description:'Wholesale ordering and delivery for Northstar Wholesale.',
  applicationName:'Supplyline',
  appleWebApp:{capable:true,title:'Supplyline',statusBarStyle:'default'},
  icons:{
    icon:{url:'/icons/supplyline-192.png',sizes:'192x192',type:'image/png'},
    apple:{url:'/icons/supplyline-apple.png',sizes:'180x180',type:'image/png'},
  },
};
export const viewport:Viewport={themeColor:'#faf9ff'};

export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}<ServiceWorker/></body></html>;
}

