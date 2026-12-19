import { Smartphone } from 'lucide-react';

export function InstallHelp() {
  return <details className="install-help">
    <summary><Smartphone size={18} aria-hidden="true"/> Install Supplyline</summary>
    <ul>
      <li><strong>iPhone</strong> — In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.</li>
      <li><strong>Android</strong> — In Chrome, use the browser menu to install the app. Depending on your version, look for Install or Add to Home screen.</li>
    </ul>
  </details>;
}
