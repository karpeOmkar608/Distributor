'use client';
export default function ErrorPage({reset}:{reset:()=>void}) {
  return <main className="system-state"><h1>Unable to load Supplyline</h1><button onClick={reset} className="button primary">Try again</button></main>;
}

