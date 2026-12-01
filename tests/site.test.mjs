import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const html = readFileSync(new URL("index.html", root), "utf8");
const css = readFileSync(new URL("css/custom.css", root), "utf8");

test("Conserva las nueve redes y sus destinos", () => {
  const links = [...html.matchAll(/class="social-link" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, [
    "https://www.twitch.tv/cuby3212", "https://kick.com/Cuby3212",
    "https://youtube.com/@Cuby3212", "https://x.com/Cuby3212_",
    "https://bsky.app/profile/cuby3212.bsky.social", "https://www.reddit.com/user/Cuby_3212",
    "https://www.tiktok.com/@cuby3212", "https://www.instagram.com/cuby3212",
    "https://pronombr.es/@Cuby3212"
  ]);
});

test("Los recursos locales y los iconos de instalación existen", () => {
  const files = [...html.matchAll(/(?:src|href)="((?:images|fonts|css|js)\/[^"?]+)(?:\?[^\"]*)?"/g)].map(match => match[1]);
  files.push(...[...css.matchAll(/url\(['"]?\.\.\/([^)'"?]+)/g)].map(match => match[1]));
  const manifest = JSON.parse(readFileSync(new URL("manifest.json", root), "utf8"));
  files.push(...manifest.icons.map(icon => icon.src));
  for (const file of files) assert.ok(existsSync(new URL(file, root)), file);
  assert.equal(readFileSync(new URL("fonts/dm-sans-latin.woff2", root)).subarray(0, 4).toString(), "wOF2");
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, new Set(ids).size, "IDs duplicados");
});

test("Los enlaces funcionan sin JavaScript y la cabecera no repite el apodo", () => {
  assert.match(html, /<nav[^>]+aria-label="Redes sociales"/);
  assert.doesNotMatch(html, /onclick=|javascript:/i);
  assert.doesNotMatch(html, /social-description|class="handle"|<details/);
  assert.match(html, /<h1>.*Cuby3212/);
});

test("El vídeo tiene una alternativa visible y variantes locales ligeras", () => {
  assert.match(html, /<video[^>]+muted[^>]+loop[^>]+playsinline[^>]+preload="none"/);
  assert.match(css, /background-poster\.webp/);
  for (const match of html.matchAll(/data-(?:desktop|mobile)="([^"]+)"/g)) {
    assert.ok(existsSync(new URL(match[1], root)), match[1]);
    assert.ok(readFileSync(new URL(match[1], root)).length < 500000);
  }
  assert.doesNotMatch(css, /@keyframes arrive|animation:arrive/);
  assert.ok(!existsSync(new URL("js/visits.js", root)));
  assert.ok(!existsSync(new URL("counter/", root)));
});
