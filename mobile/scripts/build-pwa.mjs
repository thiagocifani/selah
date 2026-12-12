// Builds the installable web app (PWA) and copies it into the Rails app, which
// serves it at /app. Run: npm run build:pwa
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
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
    <meta name="theme-color" content="#fdf8f4" />
    <meta name="color-scheme" content="light" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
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

// Bundles have hashed names, and a tab that was open before a deploy still asks for the ones
// it loaded with (a screen's code is fetched the first time that screen is opened). So the
// files of the build being replaced stay for one more deploy, next to the new ones.
// `build-files.json` lists what each build itself produced, so only one old build is kept.
const STATIC = '_expo/static';
const LIST = 'build-files.json';
const filesUnder = (root) =>
  existsSync(root)
    ? readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    : [];

const fresh = filesUnder(`${dist}/${STATIC}`);
const previous = existsSync(`${target}/${LIST}`)
  ? JSON.parse(readFileSync(`${target}/${LIST}`, 'utf8'))
  : filesUnder(`${target}/${STATIC}`);
const kept = previous.filter((file) => !fresh.includes(file) && existsSync(`${target}/${STATIC}/${file}`));
const shelf = mkdtempSync(join(tmpdir(), 'selah-pwa-'));
const copy = (from, to) => {
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to);
};
for (const file of kept) copy(`${target}/${STATIC}/${file}`, `${shelf}/${file}`);

rmSync(target, { recursive: true, force: true });
cpSync(dist, target, { recursive: true });
for (const file of kept) copy(`${shelf}/${file}`, `${target}/${STATIC}/${file}`);
rmSync(shelf, { recursive: true, force: true });
writeFileSync(`${target}/${LIST}`, `${JSON.stringify(fresh.sort(), null, 2)}\n`);
console.log(`Kept ${kept.length} files of the previous build for tabs that are still open.`);
// Rails serves the page itself (AppShellController), uncached; see backend/config/routes.rb.
renameSync(`${target}/index.html`, `${target}/shell.html`);
console.log(`PWA copied to ${target}`);
