import settingsResolve from './settingsResolve.js';

// Serves the dev server over https (a self-signed certificate), which lets the browser use HTTP/2.
// Off by default: the first visit then needs no certificate warning, and the package does not have to be installed.
// Turn it on for yourself in saved/config/vite.json (not committed): { "serverHttps": { "enabled": true } }
export default async function serverHttps(options = {}) {
  const { enabled, packageName } = settingsResolve('serverHttps', options);
  if (!enabled) return null;

  let imported;
  try {
    imported = await import(packageName);
  } catch {
    throw new Error(`[serverHttps] enabled, but "${packageName}" is not installed. Run: npm i -D ${packageName}   (or set serverHttps.enabled to false)`);
  }

  return imported.default();
}
