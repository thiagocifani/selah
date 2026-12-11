// Builds the installable web app (PWA) and copies it into the Rails app, which
// serves it at /app. Run: npm run build:pwa
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = `${root}dist`;
const target = fileURLToPath(new URL('../../backend/public/app', import.meta.url));

// "same-origin": the PWA talks to the Rails app that serves it.
execFileSync('npx', ['expo', 'export', '--platform', 'web', '--clear'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_API_URL: 'same-origin' },
});

const HEAD = `
    <link rel="manifest" href="/app/manifest.json" />
    <meta name="theme-color" content="#09090b" />
    <meta name="color-scheme" content="dark" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Selah" />
    <link rel="apple-touch-icon" href="/app/icons/icon-180.png" />
    <script>
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }));
      }
    </script>
  </head>`;

const indexPath = `${dist}/index.html`;
let html = readFileSync(indexPath, 'utf8');
if (!html.includes('</head>')) throw new Error('index.html has no </head>');
html = html.replace('</head>', HEAD);
// Edge-to-edge under the notch, so the app's safe-area insets apply when installed.
html = html.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />');
writeFileSync(indexPath, html);

const swPath = `${dist}/sw.js`;
const sw = readFileSync(swPath, 'utf8');
if (sw.split('__BUILD__').length !== 2) throw new Error('sw.js must contain __BUILD__ exactly once');
writeFileSync(swPath, sw.replace('__BUILD__', Date.now().toString(36)));

rmSync(target, { recursive: true, force: true });
cpSync(dist, target, { recursive: true });
// Rails serves the page itself (AppShellController), uncached; see backend/config/routes.rb.
renameSync(`${target}/index.html`, `${target}/shell.html`);
console.log(`PWA copied to ${target}`);
