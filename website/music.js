// Fresh Moves Fix - optional background music, generated in the browser with Web Audio.
// No audio files: music is generated from notes and is off by default.
// A second song ("Minecraft", soft piano) is 6:00 long (96 bars).
// A third, original upbeat track is called "Fresh Moves Fix".
// Settings are stored in localStorage: fmf-music, fmf-volume and fmf-song.
(function () {
  var on = false, vol = 35, song = "calm";
  var INFO = { calm: { name: "Calm", len: 214, bars: 64 }, minecraft: { name: "Minecraft", len: 360, bars: 96 }, fresh: { name: "Fresh Moves Fix", len: 160, bars: 64 }, night: { name: "Night Sky", len: 192, bars: 48 }, end: { name: "The End", len: 240, bars: 48 }, left: { name: "Player Left", len: 200, bars: 40 }, horizon: { name: "Quiet Horizons", len: 216, bars: 48 }, fading: { name: "Fading Lights", len: 228, bars: 48 }, cherry: { name: "Cherry Night", len: 16 * 240 / 70, bars: 16, loop: true }, parkour: { name: "Pixel Adventure", len: 16 * 240 / 128, bars: 16, loop: true } };
  try { var saved = localStorage.getItem("fmf-song"); if (INFO[saved]) song = saved; } catch (e) {}
  var muted = false;
  // Always require an explicit play action after a full page load; retain track and volume.
  try { var v = parseInt(localStorage.getItem("fmf-volume"), 10); if (v >= 0 && v <= 100) vol = v; muted = localStorage.getItem("fmf-music-muted") === "1"; localStorage.setItem("fmf-music", "off"); } catch (e) {}
  var AC = window.AudioContext || window.webkitAudioContext;
  var audioError = "";
  var ctx = null, master = null, songBus = null, timer = null, step = 0, nextTime = 0, songStart = 0, playhead = 0, voices = new Set();
  // ---- the calm song: 64 bars, exactly 3:34 long ----
  // the "Minecraft" song is 96 bars and exactly 6:00 long (a slower beat)
  var LENGTH = INFO[song].len, BEAT = LENGTH / (INFO[song].bars * 8); // seconds per eighth note (about 0.418; 0.469 for the long song)
  // chords as [root in semitones above A3, third]: Am F C G / Dm Am F G / Am Em F C
  var Am = [0, 3], F = [-4, 4], C = [3, 4], G = [-2, 4], Dm = [5, 3], Em = [-5, 3];
  var MAIN = [Am, F, C, G], LIFT = [Am, Em, F, C], BRIDGE = [Dm, Am, F, G];
  // sections: bars, chords, layers (p pad, b bass, a arpeggio, m melody, s sparkle), level
  var SECTIONS = [
    { bars: 8, chords: MAIN, layers: "pa", arp: 0, level: 0.7 },    // intro
    { bars: 16, chords: MAIN, layers: "pba", arp: 1, level: 0.9 },  // first part
    { bars: 16, chords: LIFT, layers: "pbam", arp: 1, level: 1 },   // tune comes in
    { bars: 8, chords: BRIDGE, layers: "pbs", arp: 0, level: 0.8 }, // quiet middle
    { bars: 8, chords: MAIN, layers: "pbams", arp: 2, level: 1 },   // full
    { bars: 8, chords: MAIN, layers: "pa", arp: 0, level: 0.6 }     // ending
  ];
  var ARPS = [
    [0, -1, 2, -1, 3, -1, 2, -1],  // sparse (−1 = rest)
    [0, 1, 2, 3, 4, 3, 2, 1],      // rolling
    [0, 2, 3, 4, 5, 4, 3, 2],      // higher
    [0, -1, -1, 2, -1, 4, -1, -1], // piano, very sparse
    [0, -1, 2, -1, 4, 3, -1, 2]    // piano, walking
  ];
  var SCALE = [0, 2, 3, 5, 7, 8, 10]; // A natural minor
  // fixed "random" numbers, so the song is the same every time
  var seed = 7;
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  function compose(sections, scale, startSeed) {
    seed = startSeed;
    var out = [], deg = 9; // melody position on the scale (two octaves)
    sections.forEach(function (sec) {
      for (var i = 0; i < sec.bars; i++) {
        var ch = sec.chords[i % sec.chords.length], fifth = ch[2] || 7, tones = [0, ch[1], fifth, 12, 12 + ch[1], 12 + fifth];
        var bar = { root: ch[0], tones: tones, sec: sec, last: i === sec.bars - 1, mel: [], spark: [] };
        if (sec.layers.indexOf("m") >= 0) {
          for (var k = 0; k < 8; k += 2) { // quarter notes, sometimes held
            if (k > 0 && rnd() < 0.3) continue;
            deg += Math.round(rnd() * 4 - 2); deg = Math.max(5, Math.min(13, deg));
            var semi = scale[deg % 7] + 12 * Math.floor(deg / 7);
            bar.mel.push({ at: k, semi: semi, len: rnd() < 0.35 ? 4 : 2 });
          }
        }
        if (sec.layers.indexOf("s") >= 0) bar.spark.push({ at: 2 + 2 * Math.floor(rnd() * 3), tone: Math.floor(rnd() * 3) });
        out.push(bar);
      }
    });
    return out;
  }
  // ---- the "Minecraft" song: slow, soft piano notes with a lot of air, in the mood of the game's quiet music (our own notes, not a copy) ----
  var M_HOME = [C, G, Am, F], M_WALK = [F, C, G, Am], M_DUSK = [Am, Em, F, C];
  var M_SECTIONS = [
    { bars: 8, chords: M_HOME, layers: "a", arp: 3, level: 0.8, piano: true },       // a few single notes
    { bars: 16, chords: M_HOME, layers: "pa", arp: 3, level: 0.9, piano: true },     // morning
    { bars: 16, chords: M_WALK, layers: "pam", arp: 4, level: 1, piano: true },      // the tune
    { bars: 8, chords: M_DUSK, layers: "ps", arp: 0, level: 0.8, piano: true },      // quiet
    { bars: 16, chords: M_HOME, layers: "pbam", arp: 4, level: 1, piano: true },     // fuller
    { bars: 8, chords: M_DUSK, layers: "pas", arp: 3, level: 0.9, piano: true },     // evening
    { bars: 16, chords: M_WALK, layers: "pbams", arp: 4, level: 1, piano: true },    // everything
    { bars: 8, chords: M_HOME, layers: "a", arp: 3, level: 0.7, piano: true }        // the last notes
  ];
  // Original upbeat theme: 64 bars, 2:40, with a light arpeggio and melody.
  var FRESH_MAIN = [C, G, Am, F], FRESH_BRIDGE = [Dm, F, C, G];
  var FRESH_SECTIONS = [
    { bars: 8, chords: FRESH_MAIN, layers: "a", arp: 1, level: 0.65 },
    { bars: 16, chords: FRESH_MAIN, layers: "pba", arp: 1, level: 0.8 },
    { bars: 16, chords: FRESH_MAIN, layers: "pbam", arp: 2, level: 0.85 },
    { bars: 8, chords: FRESH_BRIDGE, layers: "pms", arp: 0, level: 0.7 },
    { bars: 8, chords: FRESH_MAIN, layers: "pbams", arp: 1, level: 0.85 },
    { bars: 8, chords: FRESH_MAIN, layers: "pa", arp: 0, level: 0.6 }
  ];
  // Original gentle night track: 48 bars / 3:12, sparse notes and soft pads.
  var NIGHT_SECTIONS = [
    { bars: 8, chords: [Am, F, C, G], layers: "a", arp: 3, level: 0.6, piano: true },
    { bars: 16, chords: [Am, F, C, G], layers: "pa", arp: 3, level: 0.65, piano: true },
    { bars: 16, chords: [F, C, Em, Am], layers: "pam", arp: 4, level: 0.65, piano: true },
    { bars: 8, chords: [Am, F, C, G], layers: "pas", arp: 3, level: 0.5, piano: true }
  ];
  // The End: original slow, melancholy instrumental, 48 bars / 4:00.
  var END_SECTIONS = [
    { bars: 8, chords: [Am, Em, F, Dm], layers: "a", arp: 3, level: 0.55, piano: true },
    { bars: 16, chords: [Am, Em, F, Dm], layers: "pa", arp: 3, level: 0.6, piano: true },
    { bars: 16, chords: [Dm, Am, F, Em], layers: "pam", arp: 4, level: 0.55, piano: true },
    { bars: 8, chords: [Am, Em, F, Am], layers: "a", arp: 3, level: 0.45, piano: true }
  ];
  // Player Left: original, sparse minor-key instrumental, 40 bars / 3:20.
  var LEFT_SECTIONS = [
    { bars: 8, chords: [Dm, Am, Em, Am], layers: "a", arp: 3, level: 0.48, piano: true },
    { bars: 8, chords: [Dm, Am, F, Em], layers: "pa", arp: 3, level: 0.52, piano: true },
    { bars: 16, chords: [Am, Dm, F, Em], layers: "pam", arp: 3, level: 0.52, piano: true },
    { bars: 8, chords: [Dm, F, Em, Am], layers: "a", arp: 3, level: 0.4, piano: true }
  ];
  // Quiet Horizons: original gentle piano and ambient pads, 48 bars / 3:36.
  var HORIZON_SECTIONS = [
    { bars: 8, chords: [F, Am, C, Em], layers: "a", arp: 3, level: 0.55, piano: true },
    { bars: 8, chords: [F, Am, C, Em], layers: "pa", arp: 3, level: 0.6, piano: true },
    { bars: 16, chords: [Dm, C, G, Am], layers: "pam", arp: 4, level: 0.65, piano: true },
    { bars: 8, chords: [F, Dm, Em, Am], layers: "pas", arp: 3, level: 0.55, piano: true },
    { bars: 8, chords: [F, Am, C, Am], layers: "a", arp: 3, level: 0.45, piano: true }
  ];
  // Fading Lights: original reflective piano and soft pads, 48 bars / 3:48.
  var FADING_SECTIONS = [
    { bars: 8, chords: [Am, Dm, F, Em], layers: "a", arp: 3, level: 0.45, piano: true },
    { bars: 16, chords: [Am, Dm, F, Em], layers: "pa", arp: 3, level: 0.5, piano: true },
    { bars: 8, chords: [Dm, F, Am, Em], layers: "pam", arp: 4, level: 0.53, piano: true },
    { bars: 8, chords: [F, Dm, Am, Em], layers: "pas", arp: 3, level: 0.46, piano: true },
    { bars: 8, chords: [Dm, Em, F, Am], layers: "a", arp: 3, level: 0.38, piano: true }
  ];
  // Original 16-bar 70 BPM loop, built from synthesized piano-like tones,
  // soft pads and quiet bell-like plucks; no samples or third-party audio.
  var CHERRY_SECTIONS = [
    { bars: 16, chords: [C, G, Am, F], layers: "pas", arp: 3, level: 0.55, piano: true }
  ];
  // Original 128 BPM exploration loop: square arpeggios, soft mallet-like
  // melody and synthesized percussion, all produced without audio samples.
  var PARKOUR_SECTIONS = [
    { bars: 16, chords: [C, G, Am, F], layers: "abms", arp: 1, level: 0.7 }
  ];
  var SONGS = { calm: compose(SECTIONS, SCALE, 7), minecraft: compose(M_SECTIONS, SCALE, 21), fresh: compose(FRESH_SECTIONS, SCALE, 31), night: compose(NIGHT_SECTIONS, SCALE, 67), end: compose(END_SECTIONS, SCALE, 103), left: compose(LEFT_SECTIONS, SCALE, 149), horizon: compose(HORIZON_SECTIONS, SCALE, 211), fading: compose(FADING_SECTIONS, SCALE, 283), cherry: compose(CHERRY_SECTIONS, SCALE, 317), parkour: compose(PARKOUR_SECTIONS, SCALE, 467) };
  function freq(semi) { return 220 * Math.pow(2, semi / 12); }
  function tone(f, t, len, peak, type, attack, slideTo) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (attack || 0.03));
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    // The per-song bus fades on switches; every voice still reaches the same master volume.
    o.connect(g); g.connect(songBus);
    voices.add(o);
    o.onended = function () { voices.delete(o); o.disconnect(); g.disconnect(); };
    o.start(t); o.stop(INFO[song].loop ? t + len + 0.05 : Math.min(t + len + 0.05, songStart + LENGTH));
  }
  function createSongBus() {
    songBus = ctx.createGain(); songBus.gain.value = 1; songBus.connect(master);
  }
  function scheduleEnding() {
    if (INFO[song].loop) return;
    var end = songStart + LENGTH;
    songBus.gain.setValueAtTime(1, end - 0.04);
    songBus.gain.linearRampToValueAtTime(0, end);
  }
  function retireSong() {
    if (!songBus) return;
    var oldBus = songBus, end = ctx.currentTime + 0.04;
    if (oldBus.gain.cancelAndHoldAtTime) oldBus.gain.cancelAndHoldAtTime(ctx.currentTime);
    else { oldBus.gain.cancelScheduledValues(ctx.currentTime); oldBus.gain.setValueAtTime(oldBus.gain.value, ctx.currentTime); }
    oldBus.gain.linearRampToValueAtTime(0, end);
    voices.forEach(function (voice) { try { voice.stop(end); } catch (e) {} });
    voices.clear();
    // The bus is silent after its short fade; release its connection afterward.
    setTimeout(function () { oldBus.disconnect(); }, 250);
    songBus = null;
  }
  function schedule() {
    if (!ctx || !on || !timer) return;
    if (!INFO[song].loop && ctx.currentTime >= songStart + LENGTH) { finish(); return; }
    // After a throttled tab, skip missed notes instead of playing a burst of old ones.
    if (nextTime < ctx.currentTime - 0.6) {
      var missed = Math.ceil((ctx.currentTime - nextTime) / BEAT);
      nextTime += missed * BEAT; step += missed;
    }
    while (nextTime < ctx.currentTime + 0.6 && (INFO[song].loop || step < SONGS[song].length * 8)) {
      var SONG = SONGS[song], bar = SONG[Math.floor(step / 8) % SONG.length], i = step % 8, sec = bar.sec, L = sec.layers, lv = sec.level, t = nextTime;
      var has = function (c) { return L.indexOf(c) >= 0; };
      if (i === 0) {
        if (has("p")) [0, 1, 2].forEach(function (n) { tone(freq(bar.root + bar.tones[n]), t, BEAT * 8.5, 0.045 * lv, "sine", 0.6); });
        if (has("b")) tone(freq(bar.root - 12), t, BEAT * 7, 0.15 * lv, "sine");
      }
      if (i === 4 && has("b")) tone(freq(bar.root - 12 + 7), t, BEAT * 3.5, 0.08 * lv, "sine");
      if (has("a")) {
        var n = ARPS[sec.arp][i];
        if (n >= 0 && sec.piano) { var pf = freq(bar.root + bar.tones[n]); tone(pf, t, BEAT * 6, 0.12 * lv, "sine", 0.008); tone(pf * 2, t, BEAT * 2.5, 0.02 * lv, "triangle", 0.008); } // a soft piano note that rings out
        else if (n >= 0 && song === "parkour") tone(freq(bar.root + bar.tones[n]), t, BEAT * 1.6, 0.055 * lv, "square", 0.012);
        else if (n >= 0) tone(freq(bar.root + bar.tones[n]), t, BEAT * 2.4, 0.1 * lv, "triangle");
      }
      bar.mel.forEach(function (m) { if (m.at === i) {
        if (song === "parkour") { var mf = freq(m.semi + 12); tone(mf, t, BEAT * 2.2, 0.08 * lv, "triangle", 0.008); tone(mf * 2, t, BEAT * 0.8, 0.018 * lv, "sine", 0.006); }
        else tone(freq(m.semi + 12), t, BEAT * m.len * (sec.piano ? 2.6 : 1.3), 0.085 * lv, "sine", sec.piano ? 0.008 : 0.02);
      } });
      if (song === "parkour") {
        if (i === 0 || i === 4) tone(120, t, 0.18, 0.11, "sine", 0.005, 45);
        if (i === 2 || i === 6) { tone(185, t, 0.09, 0.055, "triangle", 0.005, 95); tone(1250, t, 0.045, 0.013, "square", 0.004, 700); }
        if (i % 2 === 1) tone(2400, t, 0.025, 0.008, "square", 0.003);
      }
      // Quiet echoes create a little space without loading audio files.
      if (song === "cherry" && has("a")) {
        var en = ARPS[sec.arp][i];
        if (en >= 0) { var ef = freq(bar.root + bar.tones[en]); tone(ef, t + 0.23, BEAT * 3.5, 0.018 * lv, "sine", 0.02); tone(ef, t + 0.46, BEAT * 3, 0.009 * lv, "triangle", 0.02); }
      }
      if (song === "cherry" && i === 6) tone(freq(bar.root + bar.tones[2] + 24), t, BEAT * 2.8, 0.008, "triangle", 0.015);
      bar.spark.forEach(function (sp) { if (sp.at === i) tone(freq(bar.root + bar.tones[sp.tone] + 24), t, BEAT * 4, 0.03, "sine"); });
      nextTime += BEAT; step++;
    }
  }
  function position() {
    if (!timer || !ctx) return playhead;
    if (INFO[song].loop) return Math.max(0, ctx.currentTime - songStart) % LENGTH;
    return Math.min(LENGTH, Math.max(playhead, ctx.currentTime - songStart));
  }
  function setGain() {
    if (!master) return;
    var gain = master.gain, now = ctx.currentTime;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else if (gain.cancelScheduledValues) gain.cancelScheduledValues(now);
    gain.setTargetAtTime(on && !muted ? vol / 100 : 0, now, 0.04);
  }
  function paintVolume() {
    document.querySelectorAll("[data-music-volume]").forEach(function (r) { r.value = vol; r.setAttribute("aria-valuetext", vol + "%"); });
    document.querySelectorAll("[data-music-volume-value]").forEach(function (e) { e.textContent = vol + "%"; });
    document.querySelectorAll("[data-music-mute]").forEach(function (b) { b.setAttribute("aria-pressed", String(muted)); b.textContent = muted ? "Unmute music" : "Mute music"; });
  }
  function changeVolume(input) {
    var value = Number(input.value);
    if (!isFinite(value)) return;
    vol = Math.max(0, Math.min(100, value));
    try { localStorage.setItem("fmf-volume", String(vol)); } catch (err) {}
    setGain(); paintVolume();
  }
  function start() {
    if (!AC) { audioError = "Music is not supported in this browser."; return false; }
    try {
      if (!ctx) { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); }
      if (!songBus) createSongBus();
      if (ctx.state === "suspended") {
        var resumed = ctx.resume();
        if (resumed && resumed.catch) resumed.catch(function () { if (on) { set(false); audioError = "Music could not start. Please try again."; paint(); } });
      }
      if (!timer) {
        songStart = ctx.currentTime + 0.1 - playhead;
        step = Math.ceil(playhead / BEAT); nextTime = songStart + step * BEAT;
        scheduleEnding(); timer = setInterval(schedule, 200); schedule();
      }
      setGain();
      return true;
    } catch (e) { audioError = "Music could not start. Please try again."; return false; }
  }
  function stop() {
    if (timer) { playhead = position(); clearInterval(timer); timer = null; }
    setGain();
    if (ctx) retireSong();
    if (ctx && ctx.state === "running") setTimeout(function () { if (!on && ctx) ctx.suspend(); }, 600);
  }
  function paint() {
    document.querySelectorAll("[data-music-toggle]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on);
      b.removeAttribute("title"); // the card under the button shows this instead
      b.setAttribute("aria-label", on ? "Music: on" : "Music: off");
    });
    document.querySelectorAll("[data-music-state]").forEach(function (e) { e.textContent = audioError || (!AC ? "Music is not supported in this browser." : on ? (timer ? "Music: on" : "Music: waiting for a click") : (playhead ? "Music: paused" : "Music: off")); });
    document.querySelectorAll("[data-music-check]").forEach(function (c) { c.checked = on; c.disabled = !AC; });
    paintVolume();
    document.querySelectorAll("[data-music-song]").forEach(function (r) { r.checked = r.value === song; });
    document.querySelectorAll("[data-music-name]").forEach(function (e) { e.textContent = INFO[song].name; });
  }
  function setSong(next) {
    song = INFO[next] ? next : "calm"; LENGTH = INFO[song].len; BEAT = LENGTH / (INFO[song].bars * 8); try { localStorage.setItem("fmf-song", song); } catch (e) {}
    step = 0; playhead = 0;
    if (ctx) {
      // Fade the old song to zero before starting the new one; never overlap them.
      retireSong();
      createSongBus();
      nextTime = ctx.currentTime + 0.05; songStart = nextTime;
      if (timer) { scheduleEnding(); schedule(); }
    }
    paint(); paintTime();
  }
  function clock(sec) { sec = Math.floor(sec + 1e-7); return Math.floor(sec / 60) + ":" + ("0" + (sec % 60)).slice(-2); }
  function paintTime() {
    if (on && timer && ctx && !INFO[song].loop && ctx.currentTime >= songStart + LENGTH) finish();
    var pos = position(), txt = clock(pos) + " / " + clock(LENGTH);
    document.querySelectorAll("[data-music-time]").forEach(function (e) { if (e.textContent !== txt) e.textContent = txt; });
    document.querySelectorAll("[data-music-seek]").forEach(function (s) { s.max = LENGTH; s.value = Math.floor(pos); s.setAttribute("aria-valuetext", clock(pos) + " of " + clock(LENGTH)); });
  }
  setInterval(paintTime, 500);
  function finish() {
    if (!on) return;
    on = false; try { localStorage.setItem("fmf-music", "off"); } catch (e) {}
    if (timer) { clearInterval(timer); timer = null; }
    if (songBus) { songBus.disconnect(); songBus = null; }
    voices.clear(); step = 0; playhead = 0; setGain();
    if (ctx && ctx.state === "running") setTimeout(function () { if (!on && ctx) ctx.suspend(); }, 600);
    paint();
    paintTime();
  }
  function seek(input) {
    var value = Number(input.value);
    if (!isFinite(value)) return;
    playhead = Math.max(0, Math.min(LENGTH, value));
    if (playhead >= LENGTH) {
      if (INFO[song].loop) playhead = 0;
      else { if (on) finish(); else { playhead = 0; paint(); paintTime(); } return; }
    }
    if (ctx && timer) {
      retireSong(); createSongBus();
      songStart = ctx.currentTime + 0.05 - playhead;
      step = Math.ceil(playhead / BEAT); nextTime = songStart + step * BEAT;
      scheduleEnding(); schedule();
    }
    paintTime();
  }
  function set(next) {
    audioError = "";
    on = next; try { localStorage.setItem("fmf-music", on ? "on" : "off"); } catch (e) {}
    if (on) {
      if (!start()) { on = false; try { localStorage.setItem("fmf-music", "off"); } catch (e) {} stop(); }
    } else stop();
    paint(); paintTime();
  }
  function init() {
    // one set of listeners on the document, so they keep working when the page content is swapped
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-music-toggle]");
      if (b) set(!on);
      var mute = e.target.closest && e.target.closest("[data-music-mute]");
      if (mute) { muted = !muted; try { localStorage.setItem("fmf-music-muted", muted ? "1" : "0"); } catch (err) {} setGain(); paintVolume(); }
      // Selecting a song does not turn on music without the play control.
      if (e.target.matches && e.target.matches("[data-music-song]") && e.target.value !== song) setSong(e.target.value);
    });
    document.addEventListener("change", function (e) {
      if (e.target.matches && e.target.matches("[data-music-volume]")) changeVolume(e.target);
      if (e.target.matches && e.target.matches("[data-music-check]")) set(e.target.checked);
      if (e.target.matches && e.target.matches("[data-music-song]") && e.target.checked && e.target.value !== song) setSong(e.target.value);
    });
    document.addEventListener("input", function (e) {
      if (!e.target.matches) return;
      if (e.target.matches("[data-music-volume]")) changeVolume(e.target);
      if (e.target.matches("[data-music-seek]")) seek(e.target);
    });
    // the music waits while a video on the page is playing
    var held = false;
    function release() { if (held) { held = false; if (on && ctx) ctx.resume(); } }
    document.addEventListener("play", function (e) {
      if (e.target.tagName === "VIDEO" && !e.target.hasAttribute("data-music-ignore") && on && ctx && ctx.state === "running") { held = true; ctx.suspend(); }
    }, true);
    document.addEventListener("pause", function (e) { if (e.target.tagName === "VIDEO" && !e.target.hasAttribute("data-music-ignore")) release(); }, true);
    document.addEventListener("ended", function (e) { if (e.target.tagName === "VIDEO" && !e.target.hasAttribute("data-music-ignore")) release(); }, true);
    document.addEventListener("fmf-nav", release);
    document.addEventListener("fmf-nav", paint);
    if (!AC) document.querySelectorAll("[data-music-toggle]").forEach(function (b) { b.hidden = true; });
    paint();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
