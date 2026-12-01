import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const css = readFileSync(new URL('css/site.css', root), 'utf8');

test('Los nueve enlaces conservan sus destinos', () => {
  const links = [...html.matchAll(/class="link-card" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, [
    'https://www.twitch.tv/cuby3212', 'https://kick.com/Cuby3212',
    'https://youtube.com/@Cuby3212', 'https://x.com/Cuby3212_',
    'https://bsky.app/profile/cuby3212.bsky.social', 'https://www.reddit.com/user/Cuby_3212',
    'https://www.tiktok.com/@cuby3212', 'https://www.instagram.com/cuby3212',
    'https://pronombr.es/@Cuby3212'
  ]);
});

test('No faltan archivos locales ni hay identificadores duplicados', () => {
  const files = [...html.matchAll(/(?:src|href|poster|data-desktop|data-mobile)="((?:images|fonts|css|js|media)\/[^"?]+)(?:\?[^\"]*)?"/g)].map(match => match[1]);
  files.push(...[...css.matchAll(/url\(['"]?\.\.\/([^)'"?]+)/g)].map(match => match[1]));
  for (const file of files) assert.ok(existsSync(new URL(file, root)), file);
  assert.equal(readFileSync(new URL('fonts/dm-sans-latin.woff2', root)).subarray(0, 4).toString(), 'wOF2');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, new Set(ids).size);
});

test('El contenido principal funciona sin JavaScript y no depende de servicios externos', () => {
  assert.match(html, /<nav[^>]+aria-label="Redes sociales"/);
  assert.match(html, /<h1>Cuby3212<\/h1>/);
  assert.doesNotMatch(html, /onclick=|javascript:|<iframe|<canvas/i);
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(scripts.map(path => path.split('?')[0]), ['js/background.js']);
});

test('El fondo dispone de póster y vídeos locales sin precarga obligatoria', () => {
  assert.match(html, /<video[^>]+muted[^>]+loop[^>]+playsinline[^>]+preload="none"/);
  assert.match(css, /garden-poster\.webp/);
  for (const file of ['media/garden-desktop.mp4','media/garden-mobile.mp4']) {
    assert.ok(readFileSync(new URL(file, root)).length < 3000000);
  }
  assert.doesNotMatch(css, /@keyframes|backdrop-filter|filter:/);
});

test('Todos los recursos tienen referencias y se conservan sus licencias', () => {
  const project = fileURLToPath(root);
  const visited = new Set();
  const pending = ['index.html', 'en/index.html', 'README.md', 'LICENSE.md'];
  while (pending.length) {
    const file = pending.pop();
    if (visited.has(file)) continue;
    visited.add(file);
    if (!/\.(html|css|js|md)$/i.test(file)) continue;
    const source = readFileSync(resolve(project, file), 'utf8');
    const patterns = [/(?:src|href|poster|data-desktop|data-mobile)="([^"?#]+)/g, /url\(['"]?([^)'"?#]+)/g, /\]\(([^)#]+)/g];
    for (const pattern of patterns) for (const match of source.matchAll(pattern)) {
      const path = match[1];
      if (path.includes('://') || /^(data:|#)/.test(path)) continue;
      const target = relative(project, resolve(project, dirname(file), path)).replaceAll('\\', '/');
      assert.ok(!target.startsWith('../'), target);
      assert.ok(existsSync(resolve(project, target)), target);
      pending.push(target);
    }
  }
  for (const directory of ['css', 'js', 'fonts', 'images', 'media']) {
    for (const file of readdirSync(resolve(project, directory), { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue;
      const path = relative(project, resolve(file.parentPath, file.name)).replaceAll('\\', '/');
      assert.ok(visited.has(path), `Recurso sin referencia: ${path}`);
    }
  }
});

test('Las dos versiones tienen selector, idioma y textos accesibles traducidos', () => {
  const english = readFileSync(new URL('en/index.html', root), 'utf8');
  assert.match(html, /<html lang="es">/);
  assert.match(english, /<html lang="en">/);
  assert.match(html, /href="en\/" lang="en"/);
  assert.match(english, /href="\.\.\/" lang="es"/);
  assert.match(english, /My personal page, with all my social links\./);
  assert.match(english, /aria-label="Social links"/);
  assert.match(english, /Skip to my links/);
  assert.match(english, /data-text-play="Play background"/);
  assert.match(english, /data-text-pause="Pause background"/);
  assert.match(english, /data-text-limited="Background paused"/);
  assert.match(english, /data-text-error="Background unavailable"/);
  assert.match(english, /images\/CREDITS\.md/);
  assert.deepEqual(
    [...english.matchAll(/class="link-card" href="([^"]+)"/g)].map(match => match[1]),
    [...html.matchAll(/class="link-card" href="([^"]+)"/g)].map(match => match[1])
  );
});
