/* Small UI sounds made in the browser with the Web Audio API (no audio files). Load after app.js and transition.js. */
(function () {
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  var KEY = 'gw-sound', ctx = null, on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) {}

  function tone(freq, start, dur, vol, type, endFreq) {
    var t = ctx.currentTime + start, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  var SOUNDS = {
    tap: function () { tone(520, 0, 0.09, 0.05, 'sine', 380); },
        open: function () {
      noise(0.04, 0.12, 6000, 0.07);   // four snips while the scissors cross the screen
      noise(0.04, 0.12, 6500, 0.21);
      noise(0.04, 0.12, 6000, 0.35);
      noise(0.04, 0.12, 6500, 0.49);
      noise(0.6, 0.06, 1400, 0.55);    // then the cloth opens
    },
    done: function () { tone(660, 0, 0.12, 0.05); tone(880, 0.1, 0.18, 0.05); }
  };

  function uiSound(name) {
    if (!on || !SOUNDS[name]) return;
    try {
      ctx = ctx || new AC();
      if (ctx.state === 'suspended') ctx.resume();
      SOUNDS[name]();
    } catch (e) {}
  }

  // 1. tap on the Send button
  var send = document.getElementById('f-submit');
  if (send) send.addEventListener('click', function () { if (!send.disabled) uiSound('tap'); });

  // 2. slow whoosh when a different page opens
  if (typeof showPage === 'function') {
    var orig = showPage;
    window.showPage = function (name) {
      var el = document.getElementById('page-' + name);
      if (el && !el.classList.contains('active')) uiSound('open');
      return orig.apply(this, arguments);
    };
  }

  // 3. soft chime each time new outfits arrive (including follow-up changes)
  var out = document.getElementById('stylist-out');
  if (out && window.MutationObserver) {
    new MutationObserver(function (muts) {
      var fresh = muts.some(function (m) {
        return Array.prototype.some.call(m.addedNodes, function (n) { return n.classList && n.classList.contains('outfit-result'); });
      });
      if (fresh) uiSound('done');
    }).observe(out, { childList: true });
  }

  // sound on/off switch in the footer, remembered between visits
  var tg = document.getElementById('sound-toggle');
  if (tg) {
    var paint = function () { tg.textContent = 'Sound: ' + (on ? 'on' : 'off'); tg.setAttribute('aria-pressed', on ? 'true' : 'false'); };
    paint();
    tg.addEventListener('click', function () {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
      paint();
      uiSound('tap');
    });
  }
})();