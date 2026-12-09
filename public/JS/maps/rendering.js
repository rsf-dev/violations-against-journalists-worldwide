export function validateBasemaps(fonds) {
  if (!Array.isArray(fonds) || !fonds.length) throw new Error("Aucun fond de carte configuré.");
  const ids = new Set();
  for (const fond of fonds) {
    if (!fond.id || ids.has(fond.id)) throw new Error("Identifiant de fond manquant ou dupliqué : " + fond.id);
    ids.add(fond.id);
    if (!["maplibre", "raster"].includes(fond.type) || !fond.url) throw new Error("Source de fond invalide : " + fond.id);
    if (!["light", "dark"].includes(fond.theme)) throw new Error("Le thème du fond " + fond.id + " doit être light ou dark.");
  }
  const defaults = fonds.filter(fond => fond.actifParDefaut);
  if (defaults.length !== 1) throw new Error("Un seul fond doit être actif par défaut.");
  for (const lang of ["fr", "en", "es"]) {
    const labels = fonds.map(fond => fond.labels?.[lang] || fond.labels?.fr || fond.id);
    if (new Set(labels).size !== labels.length) throw new Error("Libellés de fonds dupliqués pour " + lang);
  }
  return defaults[0];
}

export function applyBasemapTheme(fond, { document: page = globalThis.document } = {}) {
  const requested = typeof fond === "string" ? fond : fond?.theme;
  const theme = requested === "dark" ? "dark" : "light";
  page.body.classList.toggle("theme-dark", theme === "dark");
  page.body.classList.toggle("theme-light", theme === "light");
  page.body.classList.remove("dark-map-theme");
  page.body.dataset.mapTheme = theme;
  if (typeof fond === "object" && fond?.id) page.body.dataset.basemap = fond.id;
  return theme;
}

export function secureMapRequest(value, baseUrl = globalThis.location.href) {
  const base = new URL(baseUrl);
  const url = new URL(value, base);
  const allowedOrigins = new Set([base.origin, "https://tiles.openfreemap.org", "https://server.arcgisonline.com"]);
  if (!["https:", "http:"].includes(url.protocol) || !allowedOrigins.has(url.origin) || url.username || url.password) {
    throw new Error("Source cartographique non autorisée.");
  }
  // Les requêtes des workers ne reprennent pas toutes la politique du document.
  return { url: url.href, credentials: "omit", referrerPolicy: "no-referrer" };
}

export function createBasemapLayer(fond, { L, settings }) {
  const url = String(fond.url).replaceAll("{apiKey}", encodeURIComponent(settings.cleCarto || ""));
  const attribution = fond.attribution || settings.attribution;
  const options = { ...(fond.options || {}) };
  if (fond.type === "raster") {
    return L.tileLayer(url, { maxZoom: settings.zoomMaximum, attribution, ...options, crossOrigin: "anonymous", referrerPolicy: "no-referrer" });
  }
  if (typeof L.maplibreGL !== "function") throw new Error("Le plugin MapLibre GL Leaflet est requis pour OpenFreeMap.");
  const layer = L.maplibreGL({
    style: url, attribution, interactive: false, updateInterval: 16, fadeDuration: 0, ...options, attributionControl: false, transformRequest: value => secureMapRequest(value)
  });
  layer.getAttribution = () => attribution;
  return layer;
}

export function createBasemapControl({ L, map, entries, lang }) {
  const layers = Object.fromEntries(entries.map(({ config, layer }) => [
    config.labels?.[lang] || config.labels?.fr || config.id, layer
  ]));
  return L.control.layers(layers, null, { position: "bottomright" }).addTo(map);
}

export function observeMapSize(map, { window: viewport = globalThis.window, document: page = globalThis.document } = {}) {
  const container = map.getContainer();
  let frame = null;
  let stopped = false;

  const refresh = () => {
    frame = null;
    if (stopped || page.visibilityState === "hidden" || !container.clientWidth || !container.clientHeight) return;
    // Conserve le centre et le zoom ; Leaflet recalcule les tuiles et MapLibre son canvas.
    map.invalidateSize({ animate: false, debounceMoveend: true });
  };
  const schedule = () => {
    if (!stopped && frame === null) frame = viewport.requestAnimationFrame(refresh);
  };
  const observer = viewport.ResizeObserver ? new viewport.ResizeObserver(schedule) : null;
  observer?.observe(container);
  viewport.addEventListener("resize", schedule);
  viewport.addEventListener("pageshow", schedule);
  page.addEventListener("visibilitychange", schedule);

  const stop = () => {
    if (stopped) return;
    stopped = true;
    observer?.disconnect();
    if (frame !== null) viewport.cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", schedule);
    viewport.removeEventListener("pageshow", schedule);
    page.removeEventListener("visibilitychange", schedule);
    map.off("unload", stop);
  };
  map.on("unload", stop);
  schedule();
  return stop;
}

export function waitForBasemapReady(layer, { timeoutMs = 30000 } = {}) {
  const gl = layer.getMaplibreMap?.();
  const target = gl || layer;
  const readyEvent = gl ? "idle" : "load";
  const errorEvent = gl ? "error" : "tileerror";
  const isReady = gl
    ? () => gl.loaded() && gl.areTilesLoaded() && !gl.isMoving()
    : () => !layer.isLoading();

  return new Promise((resolve, reject) => {
    const finish = error => {
      clearTimeout(timer);
      target.off(readyEvent, check);
      target.off(errorEvent, fail);
      if (error) reject(error);
      else resolve();
    };
    const check = () => { if (isReady()) finish(); };
    const fail = event => finish(event.error || new Error("Impossible de charger le fond de carte."));
    const timer = setTimeout(() => finish(new Error("Délai de chargement du fond de carte dépassé.")), timeoutMs);
    target.on(readyEvent, check);
    target.on(errorEvent, fail);
    check();
  });
}

export function createGeojsonRenderer({ L, getMaplibreMap }) {
  const activeLayers = new Set();
  let nextId = 0;

  function createLayer(data, options = {}) {
    const layer = L.geoJSON(data, options);
    const sourceId = `rsf-geojson-${++nextId}`;
    const fillId = `${sourceId}-fill`;
    const lineId = `${sourceId}-line`;
    const setLeafletStyle = layer.setStyle.bind(layer);
    let style = options.style || {};
    let gl = null;
    let nativeVisible = false;

    const featureStyle = feature => ({
      color: "#3388ff", weight: 3, opacity: 1, fillOpacity: 0.2,
      ...(typeof style === "function" ? style(feature) : style)
    });

    function updateLeafletStyle() {
      // Leaflet garde les zones cliquables ; MapLibre dessine les contours avec le fond.
      setLeafletStyle(feature => nativeVisible
        ? { stroke: false, fill: true, fillOpacity: 0, opacity: 0 }
        : { stroke: true, fill: true, ...featureStyle(feature) });
    }

    function detach() {
      if (gl) {
        gl.off("style.load", draw);
        if (gl.getStyle()) {
          if (gl.getLayer(lineId)) gl.removeLayer(lineId);
          if (gl.getLayer(fillId)) gl.removeLayer(fillId);
          if (gl.getSource(sourceId)) gl.removeSource(sourceId);
        }
      }
      gl = null;
      nativeVisible = false;
    }

    function draw() {
      if (!gl?.getStyle()) return;
      const collection = layer.toGeoJSON();
      const styled = {
        ...collection,
        features: collection.features.map(feature => {
          const appearance = featureStyle(feature);
          return {
            ...feature,
            properties: {
              ...feature.properties,
              __rsfFillColor: appearance.fillColor || appearance.color,
              __rsfFillOpacity: appearance.fill === false ? 0 : appearance.fillOpacity,
              __rsfLineColor: appearance.color,
              __rsfLineOpacity: appearance.stroke === false ? 0 : appearance.opacity,
              __rsfLineWidth: appearance.weight
            }
          };
        })
      };
      const source = gl.getSource(sourceId);
      if (source) source.setData(styled);
      else {
        gl.addSource(sourceId, { type: "geojson", data: styled, tolerance: 0 });
        gl.addLayer({
          id: fillId, type: "fill", source: sourceId,
          paint: { "fill-color": ["get", "__rsfFillColor"], "fill-opacity": ["get", "__rsfFillOpacity"] }
        });
        gl.addLayer({
          id: lineId, type: "line", source: sourceId,
          paint: {
            "line-color": ["get", "__rsfLineColor"],
            "line-opacity": ["get", "__rsfLineOpacity"],
            "line-width": ["get", "__rsfLineWidth"]
          }
        });
      }
      nativeVisible = true;
      updateLeafletStyle();
    }

    function refresh() {
      const nextMap = getMaplibreMap();
      if (nextMap !== gl) {
        detach();
        gl = nextMap;
        gl?.on("style.load", draw);
      }
      updateLeafletStyle();
      draw();
    }

    layer.setStyle = nextStyle => {
      style = nextStyle;
      updateLeafletStyle();
      draw();
      return layer;
    };
    layer.on("add", () => {
      activeLayers.add(refresh);
      refresh();
    });
    layer.on("remove", () => {
      activeLayers.delete(refresh);
      detach();
    });
    return layer;
  }

  return { createLayer, refresh: () => activeLayers.forEach(refresh => refresh()) };
}
