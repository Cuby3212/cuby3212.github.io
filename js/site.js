(() => {
  "use strict";

  const root = document.documentElement;
  const body = document.body;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const readPreference = (key) => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const writePreference = (key, value) => {
    try { localStorage.setItem(key, value); } catch {}
  };
  const observeMedia = (query, listener) => {
    if (query.addEventListener) query.addEventListener("change", listener);
    else if (query.addListener) query.addListener(listener);
  };
  const storedMotion = readPreference("cuby-motion");
  let animationsEnabled = storedMotion !== "off";
  const motionAllowed = () => animationsEnabled && !reducedMotion.matches && !document.hidden;
  const favicon = document.getElementById("site-favicon");
  let faviconFrames;
  let faviconLoading = false;
  let faviconTimer;
  let faviconIndex = 0;
  function syncFavicon() {
    if (!favicon) return;
    clearTimeout(faviconTimer);
    if (!motionAllowed()) {
      favicon.href = "images/avatar.png";
      return;
    }
    if (!faviconFrames) {
      if (!faviconLoading) {
        faviconLoading = true;
        fetch("images/favicon-frames.json").then((response) => {
          if (!response.ok) throw new Error("Favicon no disponible");
          return response.json();
        }).then((frames) => {
          if (!Array.isArray(frames) || frames.length === 0 ||
              !frames.every((frame) => typeof frame === "string" && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(frame))) {
            throw new Error("Fotogramas del favicon no válidos");
          }
          faviconFrames = frames;
          syncFavicon();
        }).catch(() => {
          faviconLoading = false;
        });
      }
      return;
    }
    // Los fotogramas se han preparado de antemano para no dibujarlos ni descargarlos en cada cambio.
    favicon.href = faviconFrames[faviconIndex];
    faviconIndex = (faviconIndex + 1) % faviconFrames.length;
    faviconTimer = setTimeout(syncFavicon, 180);
  }

  window.addEventListener("online", syncFavicon);

  const clocks = [
    { element: document.getElementById("clock-peninsula"), zone: "Europe/Madrid" },
    { element: document.getElementById("clock-canarias"), zone: "Atlantic/Canary" }
  ].map((clock) => {
    try {
      clock.formatter = new Intl.DateTimeFormat("es-ES", {
        timeZone: clock.zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      });
    } catch {
      clock.formatter = null;
    }
    return clock;
  });
  let clockTimer;
  function scheduleClock() {
    clearTimeout(clockTimer);
    if (document.hidden || !clocks.some((clock) => clock.element)) return;
    const now = new Date();
    clocks.forEach(({ element, formatter }) => {
      if (!element) return;
      try { element.textContent = formatter ? formatter.format(now) : "--:--"; }
      catch { element.textContent = "--:--"; }
    });
    clockTimer = setTimeout(scheduleClock, 60000 - (Date.now() % 60000));
  }

  const themeButton = document.getElementById("theme-toggle");
  const themeMeta = document.getElementById("theme-color-meta");
  const isDark = () => !root.classList.contains("theme-light");
  function updateTheme() {
    const dark = isDark();
    const label = dark ? "Activar modo claro" : "Activar modo oscuro";
    if (themeButton) {
      themeButton.setAttribute("aria-label", label);
      themeButton.title = label;
      themeButton.setAttribute("aria-pressed", String(dark));
    }
    if (themeMeta) themeMeta.setAttribute("content", dark ? "#100e14" : "#f4eff6");
  }
  if (themeButton) themeButton.addEventListener("click", () => {
    const theme = isDark() ? "light" : "dark";
    root.classList.remove("theme-dark", "theme-light");
    root.classList.add("theme-" + theme);
    writePreference("cuby-theme", theme);
    updateTheme();
  });
  updateTheme();

  const backgroundVideo = document.getElementById("background-video");
  let videoFailed = false;
  function syncVideo() {
    if (!backgroundVideo) return;
    if (!motionAllowed() || navigator.connection?.saveData || videoFailed) {
      backgroundVideo.pause();
      return;
    }
    if (!backgroundVideo.hasAttribute("src")) {
      const smallScreen = window.matchMedia("(max-width:600px)").matches;
      backgroundVideo.src = smallScreen ? backgroundVideo.dataset.mobile : backgroundVideo.dataset.desktop;
      backgroundVideo.muted = true;
    }
    backgroundVideo.play().catch(() => {
      // Si el navegador bloquea el vídeo, se mantiene el paisaje de fondo.
    });
  }
  if (backgroundVideo) {
    backgroundVideo.addEventListener("playing", () => {
      if (motionAllowed()) backgroundVideo.classList.add("is-playing");
      else backgroundVideo.pause();
    });
    backgroundVideo.addEventListener("error", () => {
      videoFailed = true;
      backgroundVideo.classList.remove("is-playing");
    });
  }
  const motionButton = document.getElementById("motion-toggle");
  function syncMotion() {
    const enabled = animationsEnabled && !reducedMotion.matches;
    body.classList.toggle("motion-paused", !enabled);
    if (enabled) root.classList.add("motion-ready");
    if (motionButton) {
      const label = enabled ? "Pausar animaciones" : "Activar animaciones";
      motionButton.setAttribute("aria-label", label);
      motionButton.setAttribute("aria-pressed", String(enabled));
      motionButton.disabled = reducedMotion.matches;
      motionButton.title = reducedMotion.matches ? "Movimiento reducido por preferencia del sistema" : label;
    }
    syncFavicon();
    syncVideo();
  }
  if (motionButton) motionButton.addEventListener("click", () => {
    animationsEnabled = !animationsEnabled;
    writePreference("cuby-motion", animationsEnabled ? "on" : "off");
    syncMotion();
  });
  observeMedia(reducedMotion, syncMotion);
  function syncVisibility() {
    body.classList.toggle("page-hidden", document.hidden);
    syncFavicon();
    scheduleClock();
    syncVideo();
  }
  document.addEventListener("visibilitychange", syncVisibility);
  syncMotion();
  syncVisibility();

  const secretTrigger = document.getElementById("secret-trigger");
  let toastTimer;
  function setSecretMode(enabled) {
    body.classList.toggle("secret-mode", enabled);
    document.querySelector(".toast")?.remove();
    clearTimeout(toastTimer);
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("role", "status");
    toast.textContent = enabled ? "Un pequeño cambio de color, por si lo encontrabas." : "Has vuelto al modo habitual";
    body.appendChild(toast);
    toastTimer = setTimeout(() => toast.remove(), 2600);
  }
  if (secretTrigger) {
    let taps = 0;
    let lastTap = 0;
    secretTrigger.addEventListener("click", () => {
      const now = Date.now();
      if (now - lastTap > 900) taps = 0;
      lastTap = now;
      if (++taps < 3) return;
      taps = 0;
      setSecretMode(!body.classList.contains("secret-mode"));
    });
  }
  const sequence = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"];
  let sequenceIndex = 0;
  window.addEventListener("keydown", (event) => {
    if (event.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (key === "escape" && body.classList.contains("secret-mode")) {
      setSecretMode(false);
      secretTrigger?.focus({ preventScroll: true });
      sequenceIndex = 0;
      return;
    }
    sequenceIndex = key === sequence[sequenceIndex] ? sequenceIndex + 1 : (key === sequence[0] ? 1 : 0);
    if (sequenceIndex === sequence.length) {
      sequenceIndex = 0;
      setSecretMode(!body.classList.contains("secret-mode"));
    }
  });
})();
