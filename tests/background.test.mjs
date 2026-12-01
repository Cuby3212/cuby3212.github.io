import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../js/background.js', import.meta.url), 'utf8');
function setup({ mobile = false, reduced = false, saveData = false, hidden = false, blocked = false, pending = null, english = false } = {}) {
  const events = () => ({ listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; }, emit(name) { this.listeners[name]?.(); } });
  const reducedMotion = Object.assign(events(), { matches: reduced });
  const connection = Object.assign(events(), { saveData });
  const classes = new Set();
  const video = Object.assign(events(), {
    dataset: { desktop: 'desktop.mp4', mobile: 'mobile.mp4' },
    src: '', paused: true, currentTime: 4.2, plays: 0,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
    hasAttribute: () => Boolean(video.src),
    pause() { this.paused = true; },
    play() {
      this.plays++;
      if (blocked) { blocked = false; this.paused = true; return Promise.reject(new Error('Autoplay blocked')); }
      this.paused = false;
      const result = pending || Promise.resolve();
      pending = null;
      return result;
    }
  });
  const label = { textContent: '' };
  const labels = english
    ? { textPlay: 'Play background', textPause: 'Pause background', textLimited: 'Background paused', textError: 'Background unavailable' }
    : { textPlay: 'Reproducir fondo', textPause: 'Pausar fondo', textLimited: 'Fondo en pausa', textError: 'Fondo no disponible' };
  const toggle = Object.assign(events(), { hidden: true, disabled: true, dataset: labels, attributes: {}, querySelector: () => label, setAttribute(name, value) { this.attributes[name] = value; } });
  const document = Object.assign(events(), { hidden, getElementById: name => name === 'background' ? video : toggle });
  runInNewContext(source, {
    document, navigator: { connection }, window: { matchMedia: query => query.includes('prefers-reduced') ? reducedMotion : { matches: mobile } }
  });
  const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
  return { video, toggle, label, document, reducedMotion, connection, classes, settle };
}

test('Selecciona el vídeo adecuado y lo silencia', () => {
  const desktop = setup();
  const mobile = setup({ mobile: true });
  assert.equal(desktop.video.src, 'desktop.mp4');
  assert.equal(mobile.video.src, 'mobile.mp4');
  assert.equal(desktop.video.muted, true);
  desktop.video.emit('playing');
  assert.equal(desktop.classes.has('ready'), true);
});

test('Pausar y reanudar conserva el fotograma y la fuente', () => {
  const page = setup();
  page.toggle.emit('click');
  assert.equal(page.video.paused, true);
  assert.equal(page.label.textContent, 'Reproducir fondo');
  page.toggle.emit('click');
  assert.equal(page.video.paused, false);
  assert.equal(page.video.currentTime, 4.2);
  assert.equal(page.video.src, 'desktop.mp4');
  assert.equal(page.toggle.attributes['aria-pressed'], 'true');
});

test('Ocultar la pestaña pausa el vídeo y respeta una pausa manual al volver', () => {
  const page = setup();
  page.document.hidden = true;
  page.document.emit('visibilitychange');
  assert.equal(page.video.paused, true);
  page.document.hidden = false;
  page.document.emit('visibilitychange');
  assert.equal(page.video.paused, false);
  page.toggle.emit('click');
  page.document.hidden = true;
  page.document.emit('visibilitychange');
  page.document.hidden = false;
  page.document.emit('visibilitychange');
  assert.equal(page.video.paused, true);
});

test('El movimiento reducido evita incluso asignar la fuente del vídeo', () => {
  const page = setup({ reduced: true });
  assert.equal(page.video.src, '');
  assert.equal(page.video.plays, 0);
  assert.equal(page.toggle.disabled, true);
  page.reducedMotion.matches = false;
  page.reducedMotion.emit('change');
  assert.equal(page.video.paused, false);
  page.reducedMotion.matches = true;
  page.reducedMotion.emit('change');
  assert.equal(page.video.paused, true);
});

test('El ahorro de datos mantiene el póster sin descargar el vídeo', () => {
  const page = setup({ saveData: true });
  assert.equal(page.video.src, '');
  assert.equal(page.toggle.disabled, true);
  page.connection.saveData = false;
  page.connection.emit('change');
  assert.equal(page.video.plays, 1);
});

test('La reproducción bloqueada permite reintentar con el botón', async () => {
  const page = setup({ blocked: true });
  await page.settle();
  assert.equal(page.label.textContent, 'Reproducir fondo');
  assert.equal(page.toggle.disabled, false);
  page.toggle.emit('click');
  assert.equal(page.video.paused, false);
});

test('Una respuesta tardía de reproducción no revierte la pausa del usuario', async () => {
  let reject;
  const pending = new Promise((resolve, fail) => { reject = fail; });
  const page = setup({ pending });
  page.toggle.emit('click');
  reject(new Error('Interrupted'));
  await page.settle();
  assert.equal(page.video.paused, true);
  page.toggle.emit('click');
  assert.equal(page.video.paused, false);
});

test('Un fallo del archivo muestra el póster y no deja un control engañoso', () => {
  const page = setup();
  page.video.emit('playing');
  page.video.emit('error');
  assert.equal(page.classes.has('ready'), false);
  assert.equal(page.video.paused, true);
  assert.equal(page.toggle.disabled, true);
  assert.equal(page.label.textContent, 'Fondo no disponible');
});

test('Los controles del fondo también se muestran en inglés', () => {
  const page = setup({ english: true });
  assert.equal(page.label.textContent, 'Pause background');
  page.toggle.emit('click');
  assert.equal(page.label.textContent, 'Play background');
  page.toggle.emit('click');
  page.video.emit('error');
  assert.equal(page.label.textContent, 'Background unavailable');
  assert.equal(setup({ english: true, reduced: true }).label.textContent, 'Background paused');
});
