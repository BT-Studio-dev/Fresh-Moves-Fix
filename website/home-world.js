// Homepage-only scene. Local time is used; no location or network request is needed.
(function () {
  const backdrop = document.getElementById('home-world-background');
  const sky = document.getElementById('home-world-sky');
  const steve = document.getElementById('home-world-steve');
  const greeting = document.getElementById('home-world-greeting');
  if (!backdrop || !sky || !steve || !greeting) return;
  function setSky() {
    const hour = new Date().getHours();
    const period = hour >= 6 && hour < 18 ? 'day' : 'night';
    backdrop.dataset.worldTime = period;
    sky.dataset.worldTime = period;
  }
  setSky();
  const timer = window.setInterval(setSky, 60000);
  steve.disabled = false;
  let waveTimer;
  steve.addEventListener('click', function () {
    greeting.textContent = 'Hello! Welcome to Fresh Moves Fix!';
    steve.classList.remove('is-waving');
    // Restart the animation on subsequent clicks.
    void steve.offsetWidth;
    steve.classList.add('is-waving');
    window.clearTimeout(waveTimer);
    waveTimer = window.setTimeout(function () { steve.classList.remove('is-waving'); }, 1300);
  });
  window.addEventListener('pagehide', function (event) {
    if (!event.persisted) { window.clearInterval(timer); window.clearTimeout(waveTimer); }
  });
  window.addEventListener('pageshow', setSky);
})();
