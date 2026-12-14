// @ts-check
/**
 * Ads + consent loader (SPEC §5). Enqueued by inc/ads.php only when a publisher id is set.
 *
 * 1. Loads the AdSense tag on the first interaction, or 3 s after the page has loaded.
 *    The tag also brings Google's certified CMP (Privacy & messaging, IAB TCF v2.2), and
 *    AdSense reads that consent itself before it serves anything.
 * 2. Fills each ad unit (<ins class="adsbygoogle">) only when it is shown (hidden slots, e.g. the
 *    sidebar on phones, are skipped) and close to the viewport.
 * 3. Loads GA4 only after the CMP reports consent (see analyticsAllowed), never before.
 * 4. "Preferenze privacy" buttons re-open the consent message.
 */

/** IAB TCF vendor id of Google (Google Advertising Products, also used for Analytics). */
export const TCF_GOOGLE_VENDOR = 755;

/** Wait after the load event before loading ads when the visitor does nothing. */
export const IDLE_MS = 3000;

/**
 * @typedef {object} TcData Subset of the IAB TCF v2.2 TCData object.
 * @property {boolean} [gdprApplies]
 * @property {string} [eventStatus] tcloaded | cmpuishown | useractioncomplete
 * @property {{consents?: Record<string, boolean>}} [purpose]
 * @property {{consents?: Record<string, boolean>}} [vendor]
 */

/**
 * May GA4 run? true = yes, false = no (refused or withdrawn), null = no decision yet.
 * Needs consent to purpose 1 (store/access information on a device) and to Google (vendor 755),
 * unless GDPR does not apply to this visitor.
 *
 * @param {TcData | null | undefined} tc
 * @returns {boolean | null}
 */
export function analyticsAllowed(tc) {
  if (!tc || typeof tc !== 'object') {
    return null;
  }
  if (tc.gdprApplies === false) {
    return true;
  }
  if (tc.eventStatus !== 'tcloaded' && tc.eventStatus !== 'useractioncomplete') {
    return null;
  }
  return Boolean(tc.purpose?.consents?.['1'] && tc.vendor?.consents?.[String(TCF_GOOGLE_VENDOR)]);
}

/**
 * Valid ids only (the settings come from the page, but never build a URL from junk).
 *
 * @param {unknown} raw
 * @returns {{client: string, ga4: string} | null}
 */
export function readSettings(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const { client, ga4 } = /** @type {{client?: unknown, ga4?: unknown}} */ (raw);
  if (typeof client !== 'string' || !/^ca-pub-\d{16}$/.test(client)) {
    return null;
  }
  return { client, ga4: typeof ga4 === 'string' && /^G-[A-Z0-9]{4,12}$/.test(ga4) ? ga4 : '' };
}

/**
 * @param {string} src
 * @param {boolean} [anonymous] crossorigin="anonymous" (the AdSense snippet uses it).
 */
function addScript(src, anonymous = false) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  if (anonymous) {
    s.crossOrigin = 'anonymous';
  }
  document.head.appendChild(s);
}

/**
 * @param {{client: string, ga4: string}} settings
 */
function start(settings) {
  const w = /** @type {any} */ (window);
  w.googlefc = w.googlefc || {};
  w.googlefc.callbackQueue = w.googlefc.callbackQueue || [];
  w.adsbygoogle = w.adsbygoogle || [];

  /* ---- AdSense tag (+ CMP): first interaction or idle ---- */
  const triggers = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
  let loaded = false;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  const load = () => {
    if (loaded) {
      return;
    }
    loaded = true;
    clearTimeout(timer);
    triggers.forEach((t) => removeEventListener(t, load));
    addScript('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + settings.client, true);
    fillUnits();
  };
  triggers.forEach((t) => addEventListener(t, load, { once: true, passive: true }));
  const startTimer = () => {
    timer = setTimeout(load, IDLE_MS);
  };
  if (document.readyState === 'complete') {
    startTimer();
  } else {
    addEventListener('load', startTimer, { once: true });
  }

  /* ---- Ad units: only shown slots, near the viewport ---- */
  function fillUnits() {
    const units = Array.from(document.querySelectorAll('ins.adsbygoogle:not([data-qm-pushed])'));
    if (!units.length) {
      return;
    }
    const push = (/** @type {Element} */ el) => {
      if (el.getClientRects().length === 0 || el.hasAttribute('data-qm-pushed')) {
        return false;
      }
      el.setAttribute('data-qm-pushed', '');
      w.adsbygoogle.push({});
      return true;
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && push(e.target)) {
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '600px 0px' }
    );
    units.forEach((u) => io.observe(u));
  }

  /* ---- "Preferenze privacy" ---- */
  document.querySelectorAll('[data-qm-privacy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      load();
      w.googlefc.callbackQueue.push(() => w.googlefc.showRevocationMessage());
    });
  });

  /* ---- GA4 after consent ---- */
  if (settings.ga4) {
    let gaStarted = false;
    let granted = false;
    /** @param {boolean} allowed */
    const apply = (allowed) => {
      if (allowed && !gaStarted) {
        gaStarted = true;
        granted = true;
        w.dataLayer = w.dataLayer || [];
        w.gtag = function () {
          // gtag.js reads the arguments object, not an array.
          w.dataLayer.push(arguments);
        };
        w.gtag('consent', 'default', {
          analytics_storage: 'granted',
          ad_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied',
        });
        w.gtag('js', new Date());
        w.gtag('config', settings.ga4, { allow_google_signals: false, allow_ad_personalization_signals: false });
        addScript('https://www.googletagmanager.com/gtag/js?id=' + settings.ga4);
      } else if (gaStarted && allowed !== granted) {
        granted = allowed;
        w.gtag('consent', 'update', { analytics_storage: allowed ? 'granted' : 'denied' });
      }
    };
    w.googlefc.callbackQueue.push({
      CONSENT_API_READY: () =>
        w.__tcfapi('addEventListener', 2.2, (/** @type {TcData} */ tc, /** @type {boolean} */ ok) => {
          const allowed = ok ? analyticsAllowed(tc) : null;
          if (allowed !== null) {
            apply(allowed);
          }
        }),
    });
  }
}

if (typeof document !== 'undefined') {
  const el = document.getElementById('qm-ads-config');
  let settings = null;
  try {
    settings = readSettings(el ? JSON.parse(el.textContent || '') : null);
  } catch {
    settings = null;
  }
  if (settings) {
    start(settings);
  }
}
