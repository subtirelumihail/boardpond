/* boardpond.com: cookie consent, the right download for your computer, and the hero demos. */
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ------------------------------ consent ------------------------------ */
  // Optional scripts only load after consent. Add an analytics loader here if one is ever used,
  // and list it in the privacy policy first.
  const KEY = 'bp-consent';
  const YEAR = 365 * 24 * 3600 * 1000;
  const OPTIONAL = {
    analytics: () => {
      /* No analytics is configured. */
    },
  };

  const read = () => {
    try {
      const c = JSON.parse(localStorage.getItem(KEY) || 'null');
      return c && Date.now() - c.at < YEAR ? c : null;
    } catch {
      return null;
    }
  };
  const apply = (c) => Object.keys(OPTIONAL).forEach((k) => c[k] && OPTIONAL[k]());

  const banner = $('#cookie');
  const prefs = $('#cookie-prefs');
  const analytics = $('#cookie-analytics');
  const showPrefs = (on) => {
    prefs.hidden = !on;
    $('#cookie-customize').hidden = on;
    $('#cookie-save').hidden = !on;
  };
  const open = (customize) => {
    const c = read();
    analytics.checked = !!c?.analytics;
    showPrefs(customize);
    banner.hidden = false;
  };
  const save = (choice) => {
    const c = { analytics: !!choice.analytics, at: Date.now() };
    try {
      localStorage.setItem(KEY, JSON.stringify(c));
    } catch {}
    banner.hidden = true;
    apply(c);
  };

  if (banner) {
    banner.addEventListener('click', (e) => {
      const action = e.target.closest('[data-cookie]')?.dataset.cookie;
      if (action === 'accept') save({ analytics: true });
      else if (action === 'reject') save({ analytics: false });
      else if (action === 'customize') showPrefs(true);
      else if (action === 'save') save({ analytics: analytics.checked });
    });
    $$('[data-cookie-settings]').forEach((b) => b.addEventListener('click', () => open(true)));
    const c = read();
    if (c) apply(c);
    else open(false);
  }

  /* ------------------------------ download ----------------------------- */
  const ua = navigator.userAgent;
  const platform = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
  const os = /win/.test(platform) || /Windows/.test(ua) ? 'windows' : /linux|x11/.test(platform) && !/Android/.test(ua) ? 'linux' : 'mac';
  const repo = 'https://github.com/subtirelumihail/boardpond/releases/latest/download/';
  const files = { windows: ['Boardpond-Windows-setup.exe', 'Download for Windows'], linux: ['Boardpond-Linux.AppImage', 'Download for Linux'] };
  if (files[os]) {
    $$('[data-os-primary]').forEach((a) => {
      a.href = repo + files[os][0];
      a.querySelector('span').textContent = files[os][1];
      a.querySelector('svg')?.remove();
      const alt = a.nextElementSibling;
      if (alt) alt.textContent = 'Mac and other downloads';
    });
  }
  $(`.dl-card[data-os="${os}"]`)?.classList.add('is-current');

  /* -------------------------------- demo ------------------------------- */
  const demo = $('[data-demo]');
  if (demo) {
    const video = $('[data-demo-video]', demo);
    const tabs = $$('[role=tab]', demo);
    const pause = $('[data-demo-pause]', demo);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let current = 0;
    let userPaused = still; // what the user chose; scrolling away pauses without changing it

    const select = (i, play) => {
      current = (i + tabs.length) % tabs.length;
      tabs.forEach((t, j) => {
        t.setAttribute('aria-selected', String(j === current));
        t.style.setProperty('--progress', '0%');
      });
      const t = tabs[current];
      video.poster = t.dataset.poster;
      video.src = t.dataset.src;
      video.setAttribute('aria-label', `Boardpond demo: ${t.dataset.label}`);
      if (play) video.play().catch(() => {});
    };
    const label = () => {
      const text = video.paused && !video.ended ? 'Play' : 'Pause';
      pause.textContent = text;
      pause.setAttribute('aria-label', text);
    };
    tabs.forEach((t, i) =>
      t.addEventListener('click', () => {
        userPaused = false;
        select(i, true);
      }),
    );
    video.addEventListener('ended', () => select(current + 1, !userPaused));
    video.addEventListener('timeupdate', () => {
      if (video.duration) tabs[current].style.setProperty('--progress', `${(video.currentTime / video.duration) * 100}%`);
    });
    video.addEventListener('play', label);
    video.addEventListener('pause', label);
    pause.addEventListener('click', () => {
      userPaused = !video.paused;
      userPaused ? video.pause() : video.play().catch(() => {});
    });
    if (still) {
      video.removeAttribute('autoplay');
      video.pause();
      label();
    }
    // Save data and battery: only play while it's on screen.
    new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) video.pause();
      else if (!userPaused) video.play().catch(() => {});
    }).observe(video);
  }
})();
