(() => {
  "use strict";
  const video = document.getElementById("background");
  const toggle = document.getElementById("background-toggle");
  if (!video || !toggle) return;

  const caption = toggle.querySelector("span");
  const text = toggle.dataset;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const connection = navigator.connection;
  let userPaused = false;
  let unavailable = false;
  let attempt = 0;
  const limited = () => reducedMotion.matches || Boolean(connection?.saveData);
  const canPlay = () => !userPaused && !limited() && !document.hidden && !unavailable;

  function render(playing) {
    const pausedBySystem = limited();
    toggle.disabled = unavailable || pausedBySystem;
    toggle.dataset.state = playing ? "playing" : "paused";
    toggle.setAttribute("aria-pressed", String(playing));
    caption.textContent = unavailable ? text.textError
      : pausedBySystem ? text.textLimited
      : playing ? text.textPause : text.textPlay;
  }

  function sync() {
    const currentAttempt = ++attempt;
    if (!canPlay()) {
      video.pause();
      render(false);
      return;
    }
    if (!video.hasAttribute("src")) {
      video.src = window.matchMedia("(max-width:600px)").matches ? video.dataset.mobile : video.dataset.desktop;
      video.muted = true;
    }
    render(true);
    video.play().catch(() => {
      if (currentAttempt !== attempt) return;
      userPaused = true;
      render(false);
    });
  }

  toggle.addEventListener("click", () => {
    userPaused = !userPaused;
    sync();
  });
  video.addEventListener("playing", () => {
    if (canPlay()) video.classList.add("ready");
    else video.pause();
  });
  video.addEventListener("error", () => {
    unavailable = true;
    video.classList.remove("ready");
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  reducedMotion.addEventListener("change", sync);
  connection?.addEventListener?.("change", sync);
  toggle.hidden = false;
  sync();
})();
