import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/* ------------------------------------------------------------------
   MAPLIBRE GL v6 WORKER INITIALIZATION FOR VITE
   MapLibre v6 resolves its web worker dynamically relative to
   `import.meta.url`, which 404s under Vite dev (`/.vite/deps/`) and
   production bundles (`/assets/`). Explicitly importing the worker
   via Vite's `?url` suffix guarantees an HTTP 200 worker in dev,
   preview, and Vercel production builds.
------------------------------------------------------------------- */

let workerConfigured = false;

export function ensureMapLibreWorker(): typeof maplibregl {
  if (!workerConfigured && typeof window !== 'undefined') {
    workerConfigured = true;
    try {
      const absoluteUrl = new URL(maplibreWorkerUrl, window.location.origin).href;
      maplibregl.setWorkerUrl(absoluteUrl);
    } catch {
      maplibregl.setWorkerUrl(maplibreWorkerUrl);
    }
  }
  return maplibregl;
}

export { maplibregl };
