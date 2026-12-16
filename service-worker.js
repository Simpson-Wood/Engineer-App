// Simpson & Wood Engineer Apps — app-shell service worker.
//
// This only caches the app's OWN files (HTML/manifest/icons/logos), so the
// apps can at least open with zero signal. It deliberately does not touch
// Firestore, Firebase Auth, or any CDN traffic (Google Fonts, jsPDF, Tabler
// icons) - those already have their own correct network/caching behaviour,
// and Firestore's own persistent local cache (already used by every app)
// handles data offline separately from this. This service worker is purely
// about the page being able to open at all with no connection - not a
// backend or a sync mechanism.
//
// *** BUMP THIS EVERY TIME ANY FILE IN APP_SHELL BELOW CHANGES ***
// Forgetting this means engineers get silently served a stale cached copy
// of the app after an update ships - see engineer-apps-standards.md,
// Versioning section. This is a single shared cache version covering every
// app in the family, separate from each individual app's own version
// number shown in its header.
const CACHE_NAME = 'sw-engineer-apps-shell-v38';

const APP_SHELL = [
  './',
  'index.html',
  'management.html',
  'fire-toolkit.html',
  'isolator-interlock-test.html',
  'isolator-interlock-report.html',
  'aov-test.html',
  'aov-report.html',
  'aov-shared.js',
  'gate-test.html',
  'gate-report.html',
  'gate-shared.js',
  'gate-diagrams/horizontal-gate-test-heights-and-extensions.png',
  'gate-diagrams/sliding-gate-tester-position.png',
  'gate-diagrams/opposing-leaves-with-and-without-delay.png',
  'gate-diagrams/folding-gate-tester-position.png',
  'gate-diagrams/vertical-door-test-positions.png',
  'gate-diagrams/traffic-barrier-tester-position.png',
  'timesheet.html',
  'timesheet-report.html',
  'leave.html',
  'sw-design.css',
  'sw-shared.js',
  'manifest.json',
  'sw-logo.png',
  'sw-logo-white.png',
  'icon-192.png',
  'icon-512.png',
  'icon-512-maskable.png'
];

// v25 (27 Oct 2026): each file is saved on its own. cache.addAll() gives up
// on the whole list if a single file is missing (as happened when
// sw-timesheet.html was deleted on 23 Oct but was still listed here), which
// would quietly leave phones with nothing saved for offline use. Now a missing
// file is skipped and logged, and everything else is still saved.
// Every file listed here must exist on the site.
// v26 (27 Oct 2026): adds the shared files sw-design.css and sw-shared.js.
// v27 (28 Oct 2026): timesheet v5.0, Timesheets & leave v4.0, management v4.1, sw-shared.js v1.1.
// v28 (28 Oct 2026): isolator test v19.0, isolator reports v18.0, management v4.2, home page v4.1.
// v33 (15 Nov 2026): AOV v1.1 (equipment as a list + one item, power per riser), gate v1.3 and management v4.4 (Approver tick, positions in order).
// v34 (25 Nov 2026): timesheet v6.0 and Timesheets & leave v5.0 ("received another way", ask before replacing a sent day), merged with the v33 release.
// v35 (25 Nov 2026): home page v4.4 ("Install the S&W app" card on phones and tablets).
// v36 (25 Nov 2026): home page v4.5 (marked days not missing, shared Sign in), management v4.5 (Errors: not-ours summary), sw-shared.js v1.2.
// v38 (16 Dec 2026): AOV testing v2.0 and AOV reports v2.0 (aov-shared.js v2.0): faster visit screens, device tick lists, full reports with fails (Unsatisfactory), spreadsheet import.
// v37 (7 Dec 2026): Timesheets & leave v5.1 (past rota 12 months, Off in cover lists, Directors approve their own holiday).
// v32 (15 Nov 2026): AOV testing v1.0 (aov-test.html, aov-report.html, aov-shared.js), home page v4.3.
// v31 (13 Nov 2026): gate app v1.2 (one screen at a time, DHF diagrams saved for offline in gate-diagrams/, operate-the-controls checks). Every file in gate-diagrams/ must be uploaded.
// v30 (10 Nov 2026): gate app v1.1, checklist built from the devices fitted with pass/fail answers in plain words; unfinished inspections can be deleted.
// v29 (9 Nov 2026): gate and door app v1.0 (gate-test.html, gate-report.html, gate-shared.js), management v4.3, home page v4.2.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(APP_SHELL.map((url) =>
        cache.add(new Request(url, { cache: 'reload' }))
          .catch((err) => console.error('Service worker: could not save ' + url + ' for offline use', err))
      ))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Only ever handle same-origin GET requests for the app shell itself.
  // Anything cross-origin (Firestore, Auth, Google Fonts, jsPDF, Tabler
  // icons CDN) passes straight through untouched.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      // Stale-while-revalidate: serve the cached copy immediately if we
      // have one (this is what makes offline opening instant), while also
      // fetching a fresh copy in the background to keep the cache current
      // for next time. The real freshness guarantee for a genuine update
      // is bumping CACHE_NAME above, not this background fetch - that's
      // what forces every client to fully re-fetch everything rather than
      // trickle-update piecemeal.
      const networkFetch = fetch(req).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return response;
      }).catch(() => cached);

      return cached || networkFetch;
    })
  );
});
