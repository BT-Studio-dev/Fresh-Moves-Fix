// Homepage-only scene. Local time is used; no location or network request is needed.
(function () {
  const backdrop = document.getElementById('home-world-background');
  const sky = document.getElementById('home-world-sky');
  if (!backdrop || !sky) return;
  function setSky() {
    const hour = new Date().getHours();
    const period = hour >= 6 && hour < 18 ? 'day' : 'night';
    backdrop.dataset.worldTime = period;
    sky.dataset.worldTime = period;
  }
  setSky();
  const timer = window.setInterval(setSky, 60000);
  window.addEventListener('pagehide', function (event) {
    if (!event.persisted) { window.clearInterval(timer); }
  });
  window.addEventListener('pageshow', setSky);
})();
