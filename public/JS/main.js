/// === CONSTANTES & ÉTAT GLOBAL === ///

console.log("main.js loaded", import.meta.url);
window.addEventListener("error", (e) => console.error("window.error", e.error || e.message));
window.addEventListener("unhandledrejection", (e) => console.error("unhandledrejection", e.reason));

const ASSET_VERSION = new URL(import.meta.url).searchParams.get("v") || "dev";
const V = `?v=${encodeURIComponent(ASSET_VERSION)}`;

function withV(url) {
  return url.includes("?") ? `${url}&v=${encodeURIComponent(ASSET_VERSION)}` : `${url}${V}`;
}

async function importV(path) {
  return import(`${path}?v=${encodeURIComponent(ASSET_VERSION)}`);
}

const { fetchResponse: fetch, validateEvents, parseCoordinate } = await importV("./utils/data.js");
const [
  settingsModule,
  dates,
  stringsUtils,
  security,
  bottomChart,
  i18n,
  tutorialModule,
  shell
] = await Promise.all([
  importV("./reglages.js"),
  importV("./utils/dates.js"),
  importV("./utils/strings.js"),
  importV("./utils/security.js"),
  importV("./charts/bottomChart.js"),
  importV("./i18n/i18n.js"),
  importV("./tutorial/tutorial.js"),
  importV("./ui/shell.js")
]);

const { REGLAGES, validerReglages } = settingsModule;
validerReglages();
const { initUtilityMenu } = await importV(REGLAGES.fichiers.modules.menu);
const FEATURES = REGLAGES.fonctionnalites;
const FILES = REGLAGES.fichiers;
const geojsonLevels = await importV(FILES.modules.geojsonLevels);
const { createNearbyNavigator } = await importV(FILES.modules.nearbyNavigation);
const { createBasemapLayer, createGeojsonRenderer, waitForBasemapReady, applyBasemapTheme, createBasemapControl, validateBasemaps, observeMapSize } = await importV(FILES.modules.mapRendering);
const MAP_SETTINGS = REGLAGES.carte;
const MAP_CRS = { mercator: L.CRS.EPSG3857 }[MAP_SETTINGS.projection];
if (!MAP_CRS) throw new Error(`Projection non prise en charge : ${MAP_SETTINGS.projection}`);

const { normalizeType } = stringsUtils;
const { getEventTime, formatDateFR, startOfDayUTC, endOfDay } = dates;
const { escapeAttribute, escapeHtml, getSafeHttpUrl } = security;
const { BottomChart } = bottomChart;
const {
  UI_STRINGS,
  getInitialLanguage,
  writeLanguageToUrl,
  syncLanguageButtons,
  normalizeEventsForLang,
  getDisplayLabelForType: getLocalizedTypeLabel,
  applyStaticTextsForLang
} = i18n;
const { createTutorial } = tutorialModule;
const { initHarmonizedShell } = shell;
const { createGeojsonLevelsController } = geojsonLevels;

let map;
let nearbyNavigator = null;
let activeBasemap = null;
let basemapEntries = [];
let basemapControl = null;
let geojsonRenderer = null;
let geojsonLevelsController = null;
let allEvents = [];
let clusterGroup;
let selectedTypes = new Set();
let selectedLieu = null;        // <- filtre de lieu actuel (null = tous)
let selectedArea = null;
let lieuxDisponibles = [];      // <- liste des lieux uniques
let currentCountryLayer = null;
let countryGeojsonMapping = null;
let lastHighlightedCountry = null;
let eventMarkers = new Map();   // id d'événement -> marker Leaflet
let currentLang = getInitialLanguage(REGLAGES.projet.langueParDefaut);
let tutorialController = null;
let choroplethLayer = null;
let choroplethControl = null;
let choroplethLoadPromise = null;
let choroplethActive = Boolean(FEATURES.choropleth?.enabled && FEATURES.choropleth?.actifParDefaut);
let timelineMinTime = null;
let timelineMaxTime = null;
let playbackWindowStartTime = null;
let playbackCutoffTime = null;

const dataByLang = {
  fr: null,
  en: null
};
let sourceEventsPromise = null;




const countryGeojsonCache = Object.create(null);
const INITIAL_CENTER = MAP_SETTINGS.centreInitial;
const INITIAL_ZOOM = MAP_SETTINGS.zoomInitial;
const MIN_ZOOM = MAP_SETTINGS.zoomMinimum;
const MAX_ZOOM = MAP_SETTINGS.zoomMaximum;
function setTheme(fond) {
  applyBasemapTheme(fond);
  if (allEvents.length) updateBottomChart(true);
}

function refreshBasemapControl() {
  if (basemapControl) { map.removeControl(basemapControl); basemapControl = null; }
  if (!map || basemapEntries.length < 2) return;
  basemapControl = createBasemapControl({ L, map, entries: basemapEntries, lang: currentLang });
}

const ICON_BASE_URL = FILES.assets.dossierIcones;
const iconUrl = (file) => withV(`${ICON_BASE_URL}${file}`);
const DEFAULT_ICON_URL = iconUrl(FILES.assets.iconeParDefaut);

const TYPE_CONFIG = Object.assign(Object.create(null), Object.fromEntries(REGLAGES.categories.map(category => [category.cle, {
  slug: category.slug,
  file: category.icone
}])));
const TYPE_COLORS = Object.assign(Object.create(null), Object.fromEntries(REGLAGES.categories.map(category => [category.cle, category.couleur])));

const AREA_OPTIONS = [
  { id: "mena", labels: { fr: "Moyen-Orient et Afrique du Nord", en: "Middle-East and North-Africa" }, values: ["mena", "moyen orient", "middle east", "maghreb", "Moyen-Orient et Afrique du Nord", "Middle-East and North-Africa"] },
  { id: "eeac", labels: { fr: "Europe de l'Est et Asie Centrale", en: "Eastern Europe and Central Asia" }, values: ["eeac", "eeca", "europe asie centrale", "europe central asia", "Europe de l'est et Asie centrale", "Eastern Europe and Central Asia"] },
  { id: "eu_balkans", labels: { fr: "Union européenne et Balkans", en: "European Union and Balkans" }, values: ["Union Européenne et Balkans"] },
  { id: "americas", labels: { fr: "Amériques", en: "Americas" }, values: ["ameriques", "americas"] },
  { id: "sub_saharan_africa", labels: { fr: "Afrique sub saharienne", en: "Sub-Saharan Africa" }, values: ["afrique", "afrique sub saharienne", "afrique subsaharienne", "sub saharan africa"] },
  // { id: "south_asia", labels: { fr: "Asie du Sud", en: "South Asia" }, values: ["asie du sud", "south asia"] },
  { id: "asia_pacific", labels: { fr: "Asie-Pacifique", en: "Asia-Pacific" }, values: ["asie", "asie pacifique", "asia", "asia pacific"] }
];

const AREA_LABEL_BY_ID = Object.fromEntries(AREA_OPTIONS.map(option => [option.id, option.labels]));
const AREA_ID_BY_VALUE = new Map(AREA_OPTIONS.flatMap(option => (
  [option.id, ...(option.values || []), option.labels.fr, option.labels.en]
    .filter(Boolean)
    .map(value => [normalizeAreaValue(value), option.id])
)));

// === LOADING OVERLAY ===

let loadingProgress = 0;
let loadingOverlayDone = false;

function setLoadingProgress(pct) {
  const bar = document.getElementById("loading-bar-fill");
  if (!bar) return;

  // on ne redescend jamais la progression
  loadingProgress = Math.max(loadingProgress, Math.min(100, pct));
  bar.style.width = loadingProgress + "%";
}

function hideLoadingOverlay() {
  if (loadingOverlayDone) return;
  loadingOverlayDone = true;

  const overlay = document.getElementById("loading-overlay");
  if (!overlay) return;

  overlay.classList.add("hidden");

  // optionnel : retirer complètement du DOM après la transition
  setTimeout(() => {
    if (overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }
  }, 500);
}

function showLoadingError(error) {
  console.error("Impossible de terminer le chargement de la carte", error);
  const strings = UI_STRINGS[currentLang].loader;
  const subtext = document.querySelector(".loading-subtext");
  if (subtext) subtext.textContent = strings.error;
  const retry = document.getElementById("loading-retry");
  if (retry) retry.hidden = false;
}


/// === UTILS === ///


async function loadEventsForLang(lang) {
  if (dataByLang[lang]) {
    return dataByLang[lang];
  }

  if (!sourceEventsPromise) {
    sourceEventsPromise = fetch(withV(FILES.donnees)).then(resp => {
      if (!resp.ok) throw new Error(`Données ${FILES.donnees}: HTTP ${resp.status}`);
      return resp.json().then(rows => validateEvents(rows, REGLAGES.champsDonnees));
    });
  }
  const data = normalizeEventsForLang(await sourceEventsPromise, lang, REGLAGES);

  dataByLang[lang] = data;
  return data;
}

function getDisplayLabelForType(type) {
  return getLocalizedTypeLabel(type, currentLang);
}

function getTypeSlugFromCategory(category) {
  const cfg = TYPE_CONFIG[category];
  if (cfg && cfg.slug) {
    // disparu, tue, otage, detention
    return cfg.slug;
  }
  // fallback au cas où un type ne serait pas dans TYPE_CONFIG
  return normalizeType(category);
}

/**
 * Construit un ID unique pour un événement.
 * Basé sur lieu + journaliste + compteur (plus de date).
 */
function buildEventId(ev) {
  return `event-${normalizeType(ev.lieu_geojson)}-${normalizeType(ev.journaliste)}-${ev.compteur_evenements}`;
}

function getCountryNameFromEvent(ev) {
  return ev?.lieu || null;
}

function getEventCountry(ev) {
  // clé principale de tri
  return (getCountryNameFromEvent(ev) || "").toString();
}

function normalizeAreaValue(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function getRawAreaFromEvent(ev) {
  return ev?.area || "";
}

function getEventAreaId(ev) {
  const raw = getRawAreaFromEvent(ev);
  const normalized = normalizeAreaValue(raw);
  return AREA_ID_BY_VALUE.get(normalized) || null;
}

function getAreaLabel(areaId, lang = currentLang) {
  return AREA_LABEL_BY_ID[areaId]?.[lang] || AREA_LABEL_BY_ID[areaId]?.fr || areaId;
}

/**
 * Renvoie un timestamp pour trier par date.
 * Adapte les noms de champs à ton JSON :
 *  - ev.date
 *  - ev.date_evenement
 * etc.
 */
function getEventDateValue(ev) {
  return getEventTime(ev) || 0;
}

function getConfiguredTimelineStart() {
  const configured = getEventTime({ date: REGLAGES.chronologie?.dateDebut });
  return Number.isFinite(configured) && configured > 0 ? startOfDayUTC(configured) : null;
}

function getConfiguredTimelineEnd() {
  const configured = getEventTime({ date: REGLAGES.chronologie?.dateFin });
  return Number.isFinite(configured) && configured > 0 ? endOfDay(configured) : null;
}

function getDatedEventTimes() {
  return allEvents
    .map(event => getEventTime(event))
    .filter(time => Number.isFinite(time) && time > 0);
}

function initializeTimelineRange({ preserveWindow = false } = {}) {
  const times = getDatedEventTimes();
  const dataMin = times.length ? startOfDayUTC(Math.min(...times)) : null;
  const dataMax = times.length ? endOfDay(Math.max(...times)) : null;
  const configuredMin = getConfiguredTimelineStart();
  const configuredMax = getConfiguredTimelineEnd();

  timelineMinTime = dataMin ?? configuredMin ?? Date.UTC(2024, 11, 1);
  timelineMaxTime = dataMax ?? configuredMax ?? endOfDay(Date.UTC(2025, 11, 1));

  if (!preserveWindow || !Number.isFinite(playbackWindowStartTime)) {
    playbackWindowStartTime = timelineMinTime;
  }
  if (!preserveWindow || !Number.isFinite(playbackCutoffTime)) {
    playbackCutoffTime = timelineMaxTime;
  }

  playbackWindowStartTime = Math.max(timelineMinTime, Math.min(playbackWindowStartTime, timelineMaxTime));
  playbackCutoffTime = Math.max(playbackWindowStartTime, Math.min(playbackCutoffTime, timelineMaxTime));
}

function getPlaybackWindowStartTime() {
  return Number.isFinite(playbackWindowStartTime) ? playbackWindowStartTime : timelineMinTime;
}

function getPlaybackTimelineMaxTime() {
  return Number.isFinite(timelineMaxTime) ? timelineMaxTime : getConfiguredTimelineEnd();
}

function getPlaybackWindowEndTime() {
  return Number.isFinite(playbackCutoffTime) ? playbackCutoffTime : getPlaybackTimelineMaxTime();
}

function isPlaybackWindowDefault() {
  const startTime = getPlaybackWindowStartTime();
  const endTime = getPlaybackWindowEndTime();
  return Number.isFinite(startTime) &&
    Number.isFinite(endTime) &&
    startOfDayUTC(startTime) <= startOfDayUTC(timelineMinTime) &&
    startOfDayUTC(endTime) >= startOfDayUTC(timelineMaxTime);
}

function eventPassesDateWindow(ev) {
  if (isPlaybackWindowDefault()) return true;
  const time = getEventTime(ev);
  if (!Number.isFinite(time) || time <= 0) return false;
  const startTime = getPlaybackWindowStartTime();
  const endTime = getPlaybackWindowEndTime();
  return (!Number.isFinite(startTime) || time >= startTime) &&
    (!Number.isFinite(endTime) || time <= endTime);
}

function eventPassesActiveFilters(ev, { ignore = [] } = {}) {
  const ignored = new Set(Array.isArray(ignore) ? ignore : [ignore]);
  const typeOK = ignored.has("type") || selectedTypes.size === 0 || selectedTypes.has(ev.type_violence);
  const countryOK = ignored.has("country") || !selectedLieu || getCountryNameFromEvent(ev) === selectedLieu;
  const areaOK = ignored.has("area") || !selectedArea || getEventAreaId(ev) === selectedArea;
  const dateOK = ignored.has("date") || eventPassesDateWindow(ev);
  return typeOK && countryOK && areaOK && dateOK;
}

function clearCountryHighlight() {
  if (currentCountryLayer && map) {
    map.removeLayer(currentCountryLayer);
    currentCountryLayer = null;
  }
}

async function loadCountryGeojsonMapping() {
  if (countryGeojsonMapping) return countryGeojsonMapping; // déjà chargé

  const resp = await fetch(withV(FILES.geojson.mappingPays));
  countryGeojsonMapping = await resp.json();
  return countryGeojsonMapping;
}

function getCountryGeojsonFile(mapping, countryName) {
  const sourceCountry = allEvents.find(event => event.lieu === countryName)?.lieu_geojson;
  for (const candidate of [countryName, sourceCountry].filter(Boolean)) {
    if (Object.prototype.hasOwnProperty.call(mapping, candidate)) return mapping[candidate];
    const key = Object.keys(mapping).find(name => normalizeType(name) === normalizeType(candidate));
    if (key) return mapping[key];
  }
  return null;
}

/**
 * Charge et affiche le GeoJSON du pays lié à l'événement.
 * Les fichiers sont supposés être dans /geojson/
 * et nommés comme le pays, ex : "France.geojson".
 */
async function highlightCountryByName(countryName) {
  if (!countryName || !map) return;
  if (choroplethActive) {
    updateCountryPanel(countryName);
    return;
  }

  // si c’est déjà le même pays → on met juste à jour le panel
  if (lastHighlightedCountry === countryName) {
    updateCountryPanel(countryName);
    return;
  }
  lastHighlightedCountry = countryName;

  clearCountryHighlight();

  const mapping = await loadCountryGeojsonMapping();
  const geoFile = getCountryGeojsonFile(mapping, countryName);
  if (!geoFile) {
    console.warn("Pas de fichier GeoJSON pour", countryName);
    return;
  }

  const url = withV(FILES.geojson.dossierPays + geoFile);

  // 🔹 CAS 1 : déjà en cache
  if (countryGeojsonCache[geoFile]) {
    currentCountryLayer = addCountryLayer(countryGeojsonCache[geoFile]);
    updateCountryPanel(countryName);
    return;
  }

  // 🔹 CAS 2 : fetch
  try {
    const resp = await fetch(url);
    if (!resp.ok) {
      console.warn("Erreur HTTP pour", url, resp.status);
      return;
    }
    const data = await resp.json();
    countryGeojsonCache[geoFile] = data;
    currentCountryLayer = addCountryLayer(data);

    updateCountryPanel(countryName);
  } catch (err) {
    console.warn("Erreur chargement", url, err);
  }
}

/**
 * Wrapper pour les événements : déduit le pays depuis l'objet ev
 */
async function highlightCountryForEvent(ev) {
  const countryName = getCountryNameFromEvent(ev);
  if (!countryName) return;
  return highlightCountryByName(countryName);
}

function addCountryLayer(data) {
  return geojsonRenderer.createLayer(data, {
    style: {
      ...(REGLAGES.stylesGeojson?.selection || { color: "#e40046", weight: 2, fillColor: "#e40046", fillOpacity: 0.15 }),
    },
    interactive: false,
    className: "country-highlight"
  }).addTo(map);
}

function getChoroplethCounts() {
  const counts = new Map();
  allEvents.forEach(event => {
    if (!eventPassesActiveFilters(event, { ignore: ["country"] })) return;
    const country = getCountryNameFromEvent(event);
    if (country) counts.set(country, (counts.get(country) || 0) + 1);
  });
  return counts;
}

function mixChoroplethColor(startHex, endHex, ratio) {
  const start = startHex.replace("#", "");
  const end = endHex.replace("#", "");
  const channels = [0, 2, 4].map(offset => {
    const a = parseInt(start.slice(offset, offset + 2), 16);
    const b = parseInt(end.slice(offset, offset + 2), 16);
    return Math.round(a + (b - a) * ratio).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

function updateChoroplethStyle() {
  if (!choroplethLayer) return;
  const counts = getChoroplethCounts();
  const maxCount = Math.max(1, ...counts.values());
  choroplethLayer.setStyle(feature => {
    const country = feature?.properties?.__rsfCountryName;
    const count = counts.get(country) || 0;
    const ratio = count ? Math.log1p(count) / Math.log1p(maxCount) : 0;
    return {
      color: REGLAGES.choropleth.contour,
      weight: 0.6,
      fillColor: count
        ? mixChoroplethColor(REGLAGES.choropleth.couleurMinimum, REGLAGES.choropleth.couleurMaximum, ratio)
        : REGLAGES.choropleth.couleurSansCas,
      fillOpacity: count ? REGLAGES.choropleth.opaciteAvecCas : 0.42
    };
  });
  if (choroplethControl?._container) {
    const minLabel = currentLang === "en" ? "Few cases" : "Peu de cas";
    const maxLabel = currentLang === "en" ? "Many cases" : "Nombreux cas";
    choroplethControl._container.innerHTML = `<span>${escapeHtml(minLabel)}</span><i></i><span>${escapeHtml(maxLabel)}</span>`;
  }
}

async function loadChoroplethFeatures() {
  const mapping = await loadCountryGeojsonMapping();
  const countries = Array.from(new Set(allEvents.map(getCountryNameFromEvent).filter(Boolean)));
  const featuresByCountry = await Promise.all(countries.map(async country => {
    const file = getCountryGeojsonFile(mapping, country);
    if (!file) return [];
    if (!countryGeojsonCache[file]) {
      const response = await fetch(withV(FILES.geojson.dossierPays + file));
      if (!response.ok) throw new Error(`GeoJSON ${file}: HTTP ${response.status}`);
      countryGeojsonCache[file] = await response.json();
    }
    return (countryGeojsonCache[file].features || []).map(feature => ({
      ...feature,
      properties: { ...feature.properties, __rsfCountryName: country }
    }));
  }));
  return { type: "FeatureCollection", features: featuresByCountry.flat() };
}

function selectChoroplethCountry(country, layer) {
  if (!country) return;
  selectedLieu = country;
  lastHighlightedCountry = country;
  clearCountryHighlight();
  const select = document.getElementById("title-country-select");
  if (select) select.value = country;
  updateCountryPanel(country);
  setCountryPanelExpanded(true);
  afficherEvenements();
  playCountryCaseHighlight(country);
  // Le centrage utilise le même point JSON que les marqueurs du pays.
  if (!centerMapOnLieu(country, { zoom: map.getZoom() })) {
    const bounds = layer.getBounds?.();
    if (bounds?.isValid?.() && bounds.isValid()) {
      map.panTo(bounds.getCenter(), { animate: true });
    }
  }
}

async function setChoroplethMode(active) {
  const nextActive = Boolean(active && FEATURES.choropleth?.enabled);
  if (nextActive === choroplethActive && (!nextActive || choroplethLayer)) return;
  choroplethActive = nextActive;
  const button = document.getElementById("utility-choropleth-toggle");
  button?.classList.toggle("active", choroplethActive);
  button?.setAttribute("aria-pressed", String(choroplethActive));
  clearCountryHighlight();
  lastHighlightedCountry = null;
  if (!choroplethActive) {
    if (choroplethLayer && map) map.removeLayer(choroplethLayer);
    choroplethLayer = null;
    if (choroplethControl && map) map.removeControl(choroplethControl);
    choroplethControl = null;
    if (clusterGroup && map && !map.hasLayer(clusterGroup)) map.addLayer(clusterGroup);
    if (selectedLieu) highlightCountryByName(selectedLieu);
    return;
  }

  if (clusterGroup && map?.hasLayer(clusterGroup)) map.removeLayer(clusterGroup);

  try {
    if (!choroplethLoadPromise) choroplethLoadPromise = loadChoroplethFeatures();
    const data = await choroplethLoadPromise;
    if (!choroplethActive || !map) return;
    choroplethLayer = geojsonRenderer.createLayer(data, {
      style: () => ({}),
      onEachFeature: (feature, layer) => {
        const country = feature?.properties?.__rsfCountryName;
        layer.on("click", () => selectChoroplethCountry(country, layer));
        layer.bindTooltip("", { sticky: true, className: "bilan-choropleth-tooltip" });
        layer.on("tooltipopen", event => {
          const count = getChoroplethCounts().get(country) || 0;
          const countLabel = currentLang === "en" ? "cases" : "cas";
          event.tooltip.setContent(`${escapeHtml(country)} · ${count} ${countLabel}`);
        });
      }
    }).addTo(map);
    choroplethLayer.bringToBack();
    if (FEATURES.choropleth?.afficherLegende !== false) {
      choroplethControl = L.control({ position: "bottomleft" });
      choroplethControl.onAdd = () => L.DomUtil.create("div", "bilan-choropleth-legend");
      choroplethControl.addTo(map);
    }
    updateChoroplethStyle();
  } catch (error) {
    console.error("Impossible de charger les frontières du choropleth", error);
    choroplethLoadPromise = null;
    choroplethActive = false;
    if (clusterGroup && map && !map.hasLayer(clusterGroup)) map.addLayer(clusterGroup);
    button?.classList.remove("active");
    button?.setAttribute("aria-pressed", "false");
  }
}



/// === GESTION DES ICONES === ///

/**
 * Icône de marqueur pour la carte.
 * - Pour les types connus : divIcon avec classes CSS (radar, etc.)
 * - Pour les types inconnus : icône Leaflet classique avec une image générique.
 */
function createMarkerIcon(type) {
  const cfg = TYPE_CONFIG[type];
  if (!cfg) {
    return L.icon({
      iconUrl: DEFAULT_ICON_URL,
      iconSize: [24, 24]
    });
  }

  const element = document.createElement("div");
  element.className = "marker-icon marker-" + normalizeType(cfg.slug);
  return L.divIcon({
    html: element,
    className: "",
    iconSize: [24, 24],
    popupAnchor: [0, -12]
  });
}

/**
 * Icône Leaflet (image) pour la légende et la liste d'événements.
 */
function createLegendIcon(type) {
  const cfg = TYPE_CONFIG[type];
  const url = cfg ? iconUrl(cfg.file) : DEFAULT_ICON_URL;

  return L.icon({
    iconUrl: url,
    iconSize: [32, 32]
  });
}

/**
 * Renvoie uniquement l'URL d'icône pour la légende et les cartes.
 */
function getLegendIconUrl(type) {
  return createLegendIcon(type).options.iconUrl;
}


/// === UI HELPERS : PANNEAU LATERAL & FOCUS EVENEMENT === ///

/**
 * Gère l'état du panneau latéral (ouvert/fermé).
 * @param {"toggle" | boolean} expanded - true, false ou "toggle"
 */
function syncUtilityMenuState() {
  const eventPanelOpen = document.getElementById("event-panel")?.classList.contains("expanded");
  const countryPanelOpen = document.getElementById("country-panel")?.classList.contains("expanded");
  const chartOpen = document.getElementById("bottom-chart-panel")?.classList.contains("open");

  document.getElementById("utility-events-toggle")?.classList.toggle("active", !!eventPanelOpen);
  document.getElementById("utility-country-toggle")?.classList.toggle("active", !!countryPanelOpen);
  document.getElementById("utility-choropleth-toggle")?.classList.toggle("active", choroplethActive);
  document.getElementById("utility-chart-toggle")?.classList.toggle("active", !!chartOpen);
}

function setPanelExpanded(expanded) {
  const panel = document.getElementById("event-panel");
  if (!panel) return;

  const shouldExpand = expanded === "toggle"
    ? !panel.classList.contains("expanded")
    : !!expanded;
  const countryPanel = document.getElementById("country-panel");

  panel.classList.toggle("expanded", shouldExpand);
  panel.classList.toggle("collapsed", !shouldExpand);

  if (shouldExpand) {
    countryPanel?.classList.remove("expanded");
    countryPanel?.classList.add("collapsed");
  }

  syncUtilityMenuState();
}

function setCountryPanelExpanded(expanded) {
  const panel = document.getElementById("country-panel");
  if (!panel) return;

  const shouldExpand = expanded === "toggle"
    ? !panel.classList.contains("expanded")
    : !!expanded;
  const eventPanel = document.getElementById("event-panel");

  panel.classList.toggle("expanded", shouldExpand);
  panel.classList.toggle("collapsed", !shouldExpand);

  if (shouldExpand) {
    eventPanel?.classList.remove("expanded");
    eventPanel?.classList.add("collapsed");
  }

  syncUtilityMenuState();
}


/**
 * Met en avant l'événement dans la liste (scroll + highlight).
 */
function highlightEventInList(ev) {
  const targetId = buildEventId(ev);
  const target = document.getElementById(targetId);

  if (!target) return;

  setTimeout(() => {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    target.classList.add("highlighted");
    setTimeout(() => target.classList.remove("highlighted"), 1500);
  }, 150);
}

function spiderfyIfClustered(clusterGroup, marker, { zoom = null } = {}) {
  if (!clusterGroup || !marker || !map?.hasLayer(clusterGroup)) return;

  if (Number.isFinite(zoom) && map.getZoom() < zoom) {
    map.setZoom(zoom, { animate: true });
  }

  clusterGroup.zoomToShowLayer(marker, () => {
    const parent = clusterGroup.getVisibleParent(marker);
    if (parent && parent !== marker && typeof parent.spiderfy === "function") parent.spiderfy();
    if (marker.getLatLng) map.panTo(marker.getLatLng(), { animate: true });
  });
}

/**
 * Concentre l'interface sur un événement :
 * - ouvre le panneau,
 * - surligne l'élément dans la liste,
 * - et éventuellement recentre la carte sur le marqueur.
 */
function focusEvent(ev, marker = null) {
  setPanelExpanded(true);
  highlightEventInList(ev);

  if (marker?.getLatLng) {
    map.setView(marker.getLatLng(), map.getZoom(), { animate: true });
    spiderfyIfClustered(clusterGroup, marker);
  } else if (Number.isFinite(ev?.lat) && Number.isFinite(ev?.lng)) {
    map.setView([ev.lat, ev.lng], map.getZoom(), { animate: true });
  }
}

function playCountryCaseHighlight(countryName) {
  if (!countryName || !clusterGroup) return;

  requestAnimationFrame(() => {
    const highlightedIcons = new Set();

    allEvents
      .filter(ev => getCountryNameFromEvent(ev) === countryName)
      .filter(ev => eventPassesActiveFilters(ev))
      .forEach(ev => {
        const marker = eventMarkers.get(buildEventId(ev));
        if (!marker) return;
        const parent = clusterGroup.getVisibleParent?.(marker) || marker;
        const iconEl = parent?._icon?.querySelector?.(".marker-icon, .custom-cluster");
        if (!iconEl || highlightedIcons.has(iconEl)) return;

        highlightedIcons.add(iconEl);
        const className = iconEl.classList.contains("custom-cluster") ? "cluster-radar" : "radar-once";
        iconEl.classList.remove(className);
        void iconEl.offsetWidth;
        iconEl.classList.add(className);
        setTimeout(() => iconEl.classList.remove(className), 2600);
      });
  });
}


/// === CLUSTERING === ///

function getClusterIconSize(count) {
  return Math.min(20 + count, 80);
}

function createClusterGroup() {
  return L.markerClusterGroup({
    spiderfyDistanceMultiplier: 1,
    spiderfyOnEveryZoom: false,
    zoomToBoundsOnClick: true,
    spiderfyOnClick: true,
    maxClusterRadius: 80,
    iconCreateFunction: cluster => {
      const count = cluster.getChildCount();
      const size = getClusterIconSize(count);

      return L.divIcon({
        html: `<div class="custom-cluster" style="width:${size}px;height:${size}px;">${count}</div>`,
        className: "cluster-icon",
        iconSize: [size, size]
      });
    }
  });
}



/// === LEGENDE === ///

/**
 * Construit la légende dans le header (#header-legend) avec
 * une ligne par type + un compteur par type.
 */
function initHeaderLegend() {
  const headerLegend = document.getElementById("header-legend");
  if (!headerLegend) return;

  headerLegend.innerHTML = "";

  const types = Array.from(new Set(allEvents.map(ev => ev.type_violence)));

  types.forEach(type => {
    const iconUrl = getLegendIconUrl(type);
    const slug = normalizeType(type);
    const countId = `header-count-${slug}`;
    const label = getDisplayLabelForType(type);   // 👈 libellé selon la langue

    const item = document.createElement("div");
    item.className = `header-legend-item header-legend-${slug}`;
    item.dataset.type = type; // on garde la valeur FR ici pour les filtres

    item.innerHTML = `
      <span class="header-legend-count" id="${escapeAttribute(countId)}">0</span>
      <img class="header-legend-icon" src="${escapeAttribute(iconUrl)}" alt="${escapeAttribute(label)}">
      <span class="header-legend-label">${escapeHtml(label)}</span>
    `;

    // (le reste ne change pas)
    item.addEventListener("click", () => {
      const clickedType = item.dataset.type;

      if (selectedTypes.size === 0) {
        const allTypes = new Set(allEvents.map(ev => ev.type_violence));
        selectedTypes = new Set(allTypes);
      }

      if (selectedTypes.has(clickedType)) {
        selectedTypes.delete(clickedType);
      } else {
        selectedTypes.add(clickedType);
      }

      syncHeaderLegendSelection();
      syncMenuLegendFromSelection();
      afficherEvenements();
      updateCountryPanel(selectedLieu);
      updateBottomChart(true);
    });

    headerLegend.appendChild(item);
  });

  syncHeaderLegendSelection();
}


/**
 * Met à jour les compteurs de la légende du header
 * en fonction de la liste d'événements visibles (après filtrage).
 * @param {Array} visibleEvents - événements après filtres type + lieu
 */
function updateHeaderLegendCounts(visibleEvents) {
  const types = Array.from(new Set(allEvents.map(ev => ev.type_violence)));

  const counts = Object.create(null);
  visibleEvents.forEach(ev => {
    const t = ev.type_violence;
    counts[t] = (counts[t] || 0) + 1;
  });

  types.forEach(type => {
    const spanId = "header-count-" + normalizeType(type);
    const span = document.getElementById(spanId);
    if (span) {
      span.textContent = counts[type] || 0;
    }
  });
}

/**
 * Met à jour l'état visuel (on/off) des items de légende du header
 * en fonction de selectedTypes.
 */
function syncHeaderLegendSelection() {
  const types = Array.from(new Set(allEvents.map(ev => ev.type_violence)));
  const allSelected = (selectedTypes.size === 0); // semantics "0 = tous"

  types.forEach(type => {
    const slug = normalizeType(type);
    const item = document.querySelector(`.header-legend-${slug}`);
    if (!item) return;

    const isOn = allSelected || selectedTypes.has(type);
    item.classList.toggle("is-off", !isOn);
  });
}

/**
 * Met à jour les checkboxes de la légende "menu" (#legend)
 * pour rester synchro avec selectedTypes (tant que #legend existe).
 */
function syncMenuLegendFromSelection() {
  const legendDiv = document.getElementById("legend");
  if (!legendDiv) return;

  const allSelected = (selectedTypes.size === 0);

  legendDiv.querySelectorAll("input[type=checkbox]").forEach(chk => {
    const type = chk.dataset.type;
    const checked = allSelected || selectedTypes.has(type);
    chk.checked = checked;
  });
}




function construireLegende() {
  const legendDiv = document.getElementById("legend");
  if (!legendDiv) return;

  legendDiv.replaceChildren();

  const types = Array.from(new Set(allEvents.map(ev => ev.type_violence)));

  types.forEach(type => {
    const id = "chk_" + normalizeType(type);
    const iconUrl = getLegendIconUrl(type);
    const label = getDisplayLabelForType(type); // 👈

    const div = document.createElement("div");
    div.innerHTML = `
      <label for="${escapeAttribute(id)}">
        <input type="checkbox" id="${escapeAttribute(id)}" checked data-type="${escapeAttribute(type)}">
        <img src="${escapeAttribute(iconUrl)}" alt="${escapeAttribute(label)}"> ${escapeHtml(label)}
      </label>`;
    legendDiv.appendChild(div);
  });

  legendDiv.querySelectorAll("input[type=checkbox]").forEach(chk => {
    chk.addEventListener("change", e => {
      const type = e.target.dataset.type;
      if (e.target.checked) {
        selectedTypes.add(type);
      } else {
        selectedTypes.delete(type);
        // on garde la sémantique "selectedTypes vide = tous"
      }

      // Sync header + recalc événements
      syncHeaderLegendSelection();
      afficherEvenements();
      updateCountryPanel(selectedLieu);
      updateBottomChart(true);
    });
  });

  // sync initial (au cas où selectedTypes ait été modifié avant)
  syncHeaderLegendSelection();
}



/// === FILTRE PAR LIEU === ///

function initLieuFilter() {
  const input = document.getElementById("lieu-filter");
  const dropdown = document.getElementById("lieu-dropdown");
  const resetBtn = document.getElementById("lieu-reset");
  if (!input || !dropdown) return;

  // Liste des lieux uniques, triés
  lieuxDisponibles = Array.from(new Set(allEvents.map(ev => ev.lieu)))
    .filter(lieu => lieu && lieu.trim().length > 0)
    .sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));

  function showDropdown() {
    dropdown.classList.remove("hidden");
  }

  function hideDropdown() {
    dropdown.classList.add("hidden");
  }

  function setSelectedLieu(lieu) {
    selectedLieu = lieu;        // string ou null
    input.value = lieu ?? "";   // reflète la sélection dans l’input
    hideDropdown();
    afficherEvenements();

    if (lieu) {
      centerMapOnLieu(lieu);
      // highlight du pays lié au lieu sélectionné
      highlightCountryByName(lieu);
    } else {
      // si jamais on repasse à "tous"
      clearCountryHighlight();
    }
  }


  // --- Bouton reset (croix) : efface le filtre + recentre la carte ---
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      selectedLieu = null;      // comportement "Tous"
      input.value = "";
      hideDropdown();
      afficherEvenements();

      clearCountryHighlight();
      lastHighlightedCountry = null;

      if (window.resetMapView) {
        window.resetMapView();  // revient à la vue initiale
      }
    });
  }

  function renderSuggestions(filterText = "") {
    const text = filterText.toLowerCase();
    dropdown.innerHTML = "";

    // On ne propose des suggestions qu'à partir de 3 caractères
    if (text.length < 1) {
      hideDropdown();
      return;
    }

    const filtered = lieuxDisponibles.filter(lieu =>
      lieu.toLowerCase().includes(text)
    );

    if (filtered.length === 0) {
      hideDropdown();
      return;
    }

    filtered.forEach(lieu => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lieu-option";
      btn.textContent = lieu;

      // mousedown pour que ça se produise avant le blur de l'input
      btn.addEventListener("mousedown", e => {
        e.preventDefault();
        setSelectedLieu(lieu);
      });

      dropdown.appendChild(btn);
    });

    showDropdown();
  }

  // --- ÉVÈNEMENTS SUR L’INPUT --- //

  input.addEventListener("input", () => {
    const value = input.value.trim();

    // Moins de 1 caractères : pas de filtre lieu + pas de dropdown
    if (value.length < 1) {
      selectedLieu = null;      // comportement "Tous"
      hideDropdown();
      afficherEvenements();
      return;
    }

    // À partir de 1 caractères, on affiche des suggestions
    // mais on n'applique le filtre lieu que quand l'utilisateur choisit.
    selectedLieu = null;
    renderSuggestions(value);
    afficherEvenements();
  });

  input.addEventListener("focus", () => {
    const value = input.value.trim();
    if (value.length >= 1) {
      renderSuggestions(value);
    }
  });

  // Entrée : sélectionner la première suggestion, recentrer carte
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      const firstOption = dropdown.querySelector(".lieu-option");
      if (firstOption) {
        setSelectedLieu(firstOption.textContent);
      } else {
        // aucune suggestion correspondante -> pas de filtre lieu
        setSelectedLieu(null);
        if (window.resetMapView) {
          window.resetMapView();
        }
      }
    } else if (e.key === "Escape") {
      hideDropdown();
    }
  });

  input.addEventListener("blur", () => {
    // délai pour permettre le clic sur une option
    setTimeout(hideDropdown, 150);
  });

  // --- Entrée globale : ouvrir le panel + focus champ de recherche --- //
  document.addEventListener("keydown", e => {
    // On évite de casser Enter dans les formulaires/inputs existants
    if (e.key === "Enter" && !["INPUT", "TEXTAREA"].includes(e.target.tagName)) {
      e.preventDefault();
      const panel = document.getElementById("event-panel");
      if (panel && !panel.classList.contains("expanded")) {
        setPanelExpanded(true);
      }
      input.focus();
    }
  });
}

function getAllEventTypes() {
  return Array.from(new Set(allEvents.map(ev => ev.type_violence)));
}

function hasActiveTitleFilters() {
  const allTypeCount = getAllEventTypes().length;
  const allTypesSelected = selectedTypes.size === 0 || selectedTypes.size === allTypeCount;
  return Boolean(selectedLieu || selectedArea) || !allTypesSelected || !isPlaybackWindowDefault();
}

function centerMapOnLieu(lieu, { zoom = MAP_SETTINGS.zoomSurPays } = {}) {
  if (!map || !lieu) return false;

  const event = allEvents.find(ev =>
    getCountryNameFromEvent(ev) === lieu &&
    Number.isFinite(ev.lat) &&
    Number.isFinite(ev.lng)
  );

  if (!event) return false;
  map.setView([event.lat, event.lng], zoom, { animate: true });
  return true;
}

function centerMapOnArea(area) {
  if (!map) return;
  if (!area) {
    map.setView(INITIAL_CENTER, INITIAL_ZOOM, { animate: true });
    return;
  }

  const points = allEvents
    .filter(ev => getEventAreaId(ev) === area && Number.isFinite(ev.lat) && Number.isFinite(ev.lng))
    .map(ev => [ev.lat, ev.lng]);
  if (!points.length) return;

  const chartOpen = BottomChart.isOpen();
  const titlePanel = document.getElementById("map-title-panel")?.getBoundingClientRect();
  const bottomPadding = titlePanel?.width >= map.getSize().x * 0.65
    ? titlePanel.height + 24
    : 48;
  map.fitBounds(L.latLngBounds(points).pad(0.15), {
    paddingTopLeft: [48, chartOpen ? 102 : 48],
    paddingBottomRight: [48, bottomPadding],
    maxZoom: 5,
    animate: true
  });
}

function populateTitleCountrySelect() {
  const select = document.getElementById("title-country-select");
  if (!select) return;

  const previous = selectedLieu || "";
  const countries = Array.from(new Set(
    allEvents
      .filter(ev => eventPassesActiveFilters(ev, { ignore: ["country"] }))
      .map(ev => getCountryNameFromEvent(ev))
  ))
    .filter(lieu => lieu && String(lieu).trim().length > 0)
    .sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));

  select.innerHTML = "";

  const optAll = document.createElement("option");
  optAll.value = "";
  optAll.textContent = UI_STRINGS[currentLang]?.ui?.allCountries || (currentLang === "en" ? "All countries" : "Tous les pays");
  select.appendChild(optAll);

  countries.forEach(country => {
    const opt = document.createElement("option");
    opt.value = country;
    opt.textContent = country;
    select.appendChild(opt);
  });

  select.value = countries.includes(previous) ? previous : "";
}

function populateTitleAreaSelect() {
  const select = document.getElementById("title-area-select");
  if (!select) return;

  const previous = selectedArea || "";
  select.innerHTML = "";

  const optAll = document.createElement("option");
  optAll.value = "";
  optAll.textContent = UI_STRINGS[currentLang]?.ui?.allAreas || (currentLang === "en" ? "All regions" : "Toutes les régions");
  select.appendChild(optAll);

  AREA_OPTIONS.forEach(area => {
    const opt = document.createElement("option");
    opt.value = area.id;
    opt.textContent = getAreaLabel(area.id);
    select.appendChild(opt);
  });

  select.value = AREA_OPTIONS.some(area => area.id === previous) ? previous : "";
}

function reconcileSelectedCountryWithFilters() {
  if (!selectedLieu) return;
  const stillAvailable = allEvents.some(ev =>
    getCountryNameFromEvent(ev) === selectedLieu &&
    eventPassesActiveFilters(ev, { ignore: ["country"] })
  );
  if (stillAvailable) return;
  selectedLieu = null;
  clearCountryHighlight();
  lastHighlightedCountry = null;
  updateCountryPanel(null);
}

function syncTitleFiltersUI() {
  reconcileSelectedCountryWithFilters();
  populateTitleCountrySelect();
  populateTitleAreaSelect();
  syncTitleCalendarControls();

  const clearBtn = document.getElementById("title-clear-filters");
  if (clearBtn) clearBtn.hidden = !hasActiveTitleFilters();

  const select = document.getElementById("title-country-select");
  if (select && select.value !== (selectedLieu || "")) {
    select.value = selectedLieu || "";
  }

  const areaSelect = document.getElementById("title-area-select");
  if (areaSelect && areaSelect.value !== (selectedArea || "")) {
    areaSelect.value = selectedArea || "";
  }
}

function applyTitleCountryFilter(country) {
  selectedLieu = country || null;

  if (selectedLieu) {
    centerMapOnLieu(selectedLieu);
    highlightCountryByName(selectedLieu);
    updateCountryPanel(selectedLieu);
  } else {
    clearCountryHighlight();
    lastHighlightedCountry = null;
    updateCountryPanel(null);
  }

  afficherEvenements();
  updateBottomChart(true);
}

function applyTitleAreaFilter(area) {
  selectedArea = area || null;
  reconcileSelectedCountryWithFilters();
  afficherEvenements();
  updateCountryPanel(selectedLieu);
  updateBottomChart(true);
  centerMapOnArea(selectedArea);
}

function formatDateInputValue(ts) {
  if (!Number.isFinite(ts)) return "";
  const d = new Date(ts);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function parseDateInputValue(value, { endOfDayValue = false } = {}) {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const ts = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return endOfDayValue ? endOfDay(ts) : ts;
}

function syncTitleCalendarControls() {
  const startInput = document.getElementById("title-calendar-start");
  const endInput = document.getElementById("title-calendar-end");
  const startControl = document.getElementById("title-calendar-start-button");
  const endControl = document.getElementById("title-calendar-end-button");
  const startLabel = document.getElementById("title-calendar-start-label");
  const endLabel = document.getElementById("title-calendar-end-label");
  if (!startInput && !endInput && !startControl && !endControl) return;

  const ui = UI_STRINGS[currentLang]?.ui || UI_STRINGS.fr.ui;
  const startTime = getPlaybackWindowStartTime();
  const endTime = getPlaybackWindowEndTime();
  const minValue = formatDateInputValue(timelineMinTime);
  const maxValue = formatDateInputValue(timelineMaxTime);
  const startValue = formatDateInputValue(startTime);
  const endValue = formatDateInputValue(endTime);
  const startIsDefault = Number.isFinite(startTime) && startOfDayUTC(startTime) <= startOfDayUTC(timelineMinTime);
  const endIsDefault = Number.isFinite(endTime) && startOfDayUTC(endTime) >= startOfDayUTC(timelineMaxTime);

  if (startLabel) startLabel.textContent = ui.calendarStart;
  if (endLabel) endLabel.textContent = ui.calendarEnd;

  if (startInput) {
    startInput.min = minValue;
    startInput.max = endValue || maxValue;
    startInput.value = startValue;
    startInput.title = formatDateFR(startTime);
  }

  if (startControl) {
    startControl.title = formatDateFR(startTime);
    startControl.setAttribute("aria-label", `${ui.calendarStart} ${formatDateFR(startTime)}`);
    startControl.classList.toggle("active", !startIsDefault);
  }

  if (endInput) {
    endInput.min = startValue || minValue;
    endInput.max = maxValue;
    endInput.value = endValue;
    endInput.title = formatDateFR(endTime);
  }

  if (endControl) {
    endControl.title = formatDateFR(endTime);
    endControl.setAttribute("aria-label", `${ui.calendarEnd} ${formatDateFR(endTime)}`);
    endControl.classList.toggle("active", !endIsDefault);
  }
}

function openTitleDateInput(input) {
  if (!input) return;
  input.focus({ preventScroll: true });
  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();
      return;
    } catch (_) { }
  }
  input.click();
}

function setPlaybackWindowStartFromTimeline(ts, { allowBeforeMin = false, allowBeyondMax = false, ignoreCurrentEnd = false } = {}) {
  const dayStart = startOfDayUTC(ts);
  if (!Number.isFinite(dayStart)) return;

  const minStart = allowBeforeMin ? Math.min(timelineMinTime, dayStart) : timelineMinTime;
  const maxStart = allowBeyondMax ? Math.max(timelineMaxTime, dayStart) : timelineMaxTime;
  const endDay = !ignoreCurrentEnd && Number.isFinite(playbackCutoffTime) ? startOfDayUTC(playbackCutoffTime) : null;
  const upperBound = Number.isFinite(endDay) ? Math.min(endDay, maxStart) : maxStart;
  playbackWindowStartTime = Math.min(Math.max(dayStart, minStart), upperBound);
  syncTitleCalendarControls();
}

function setPlaybackCutoffFromTimeline(ts, { allowBeforeMin = false, allowBeyondMax = false } = {}) {
  if (!Number.isFinite(ts)) return;
  const startTime = getPlaybackWindowStartTime();
  const minEnd = Number.isFinite(startTime) ? endOfDay(startTime) : timelineMinTime;
  const maxEnd = allowBeyondMax ? Math.max(timelineMaxTime, endOfDay(ts)) : timelineMaxTime;
  const minBound = allowBeforeMin ? Math.min(timelineMinTime, ts) : minEnd;
  playbackCutoffTime = Math.min(Math.max(ts, minBound), maxEnd);
  syncTitleCalendarControls();
}

function applyTitleCalendarInputs() {
  const startInput = document.getElementById("title-calendar-start");
  const endInput = document.getElementById("title-calendar-end");
  const nextStart = parseDateInputValue(startInput?.value);
  const nextEnd = parseDateInputValue(endInput?.value, { endOfDayValue: true });

  if (Number.isFinite(nextStart)) setPlaybackWindowStartFromTimeline(nextStart);
  if (Number.isFinite(nextEnd)) setPlaybackCutoffFromTimeline(nextEnd);

  afficherEvenements();
  updateCountryPanel(selectedLieu);
  updateBottomChart(true);
}

function resetPlaybackWindowToDefault() {
  playbackWindowStartTime = timelineMinTime;
  playbackCutoffTime = timelineMaxTime;
  BottomChart.resetZoom?.({ resetPlaybackWindow: false });
  syncTitleCalendarControls();
}

function clearTitleFilters({ resetZoom = false } = {}) {
  selectedLieu = null;
  selectedArea = null;
  selectedTypes = new Set(allEvents.map(ev => ev.type_violence));
  resetPlaybackWindowToDefault();

  clearCountryHighlight();
  lastHighlightedCountry = null;
  updateCountryPanel(null);
  syncHeaderLegendSelection();
  syncMenuLegendFromSelection();

  if (resetZoom && map) {
    map.flyTo(INITIAL_CENTER, INITIAL_ZOOM, { animate: true, duration: 0.8 });
  }

  afficherEvenements();
  updateBottomChart(true);
}

/// === RENDU DES EVENEMENTS (CARTE + LISTE) === ///

function afficherEvenements() {
  // Nettoyage du cluster existant
  if (clusterGroup) {
    map.removeLayer(clusterGroup);
  }
  clusterGroup = createClusterGroup();

  // 🔹 reset l’index des markers
  eventMarkers.clear();

  // Liste latérale
  const list = document.getElementById("event-list");
  if (list) {
    list.replaceChildren();
  }

  // Filtrage des événements visibles selon :
  // - types sélectionnés
  // - lieu sélectionné (substring insensible à la casse)
  const visible = allEvents.filter(ev => eventPassesActiveFilters(ev));

  // 🔽 TRI : par pays, puis par catégorie, puis par date (plus récent d'abord)
  visible.sort((a, b) => {
    // 1) Pays
    const countryA = getEventCountry(a).localeCompare(
      getEventCountry(b),
      "fr",
      { sensitivity: "base" }
    );
    if (countryA !== 0) return countryA;

    // 2) Catégorie (type_violence)
    const typeA = (a.type_violence || "").toString();
    const typeB = (b.type_violence || "").toString();
    const typeCmp = typeA.localeCompare(typeB, "fr", { sensitivity: "base" });
    if (typeCmp !== 0) return typeCmp;

    // 3) Date : plus récent en premier
    const dateA = getEventDateValue(a);
    const dateB = getEventDateValue(b);
    return dateB - dateA; // desc
  });
  updateHeaderLegendCounts(visible);
  syncTitleFiltersUI();


  visible.forEach(ev => {
    const coordsValid = Number.isFinite(ev.lat) && Number.isFinite(ev.lng);
    let marker = null;

    // --- MARQUEUR SUR LA CARTE --- //
    if (coordsValid) {
      const icon = createMarkerIcon(ev.type_violence);
      marker = L.marker([ev.lat, ev.lng], { icon, rsfNavigation: { iconUrl: getLegendIconUrl(ev.type_violence), label: ev.journaliste || "" } });

      // Animation radar au moment où l'icône est ajoutée au DOM
      marker.on("add", () => {
        const el = marker._icon?.querySelector(".marker-icon");
        if (el) {
          el.classList.add("radar-once");
          setTimeout(() => el.classList.remove("radar-once"), 4000);
        }
      });

      marker.on("click", () => {
        focusEvent(ev, marker);
        highlightCountryForEvent(ev);
      });


      clusterGroup.addLayer(marker);
    } else {
      console.warn("Événement sans coordonnées, non affiché sur la carte :", ev);
    }
    // Index used to focus a case from the list or tutorial.
    eventMarkers.set(buildEventId(ev), marker);

    // --- ITEM DANS LA LISTE LATERALE --- //
    if (list) {
      const iconSrc = getLegendIconUrl(ev.type_violence);
      const id = buildEventId(ev);
      const labelType = getDisplayLabelForType(ev.type_violence); // 👈 ICI
      const extraFieldsHtml = (REGLAGES.listeCas?.champsSupplementaires || [])
        .filter(field => field?.enabled !== false)
        .map(field => {
          const names = [field.field, ...(field.aliases || [])].filter(Boolean);
          const keys = Object.keys(ev);
          const key = names.find(name => Object.prototype.hasOwnProperty.call(ev, name)) ||
            keys.find(candidate => names.some(name => candidate.toLowerCase() === name.toLowerCase()));
          const value = key ? ev[key] : "";
          if (value == null || value === "" || typeof value === "object") return "";
          const label = field.labels?.[currentLang] || field.labels?.fr || field.field;
          return `<div class="event-meta-row"><span class="event-meta-label">${escapeHtml(label)}</span><span class="event-meta-separator">:</span><span class="event-meta-value">${escapeHtml(value)}</span></div>`;
        })
        .filter(Boolean)
        .join("");


      const item = document.createElement("div");
      item.className = `event-item event-${normalizeType(ev.type_violence)}`;
      item.id = id;


      item.innerHTML = `
        <div class="event-card">
          <img class="event-icon" src="${escapeAttribute(iconSrc)}" alt="${escapeAttribute(labelType)}">
          <div class="event-content">
            <h4>${escapeHtml(ev.lieu)} - ${escapeHtml(ev.journaliste)}</h4>
            <p><b>${escapeHtml(labelType)}</b> — ${escapeHtml(ev.description)}</p>
            ${extraFieldsHtml}
          </div>
        </div>`;

      item.addEventListener("click", () => {
        focusEvent(ev, marker);
        highlightCountryForEvent(ev);
      });

      list.appendChild(item);
    }
  });

  // Ajout du cluster sur la carte
  if (!choroplethActive || selectedLieu) map.addLayer(clusterGroup);
  updateChoroplethStyle();

  // Compteurs
  const totalCountEl = document.getElementById("total-count");
  if (totalCountEl) {
    totalCountEl.textContent = allEvents.length;
  }

  const currentCountEl = document.getElementById("current-count");
  if (currentCountEl) {
    currentCountEl.textContent = visible.length;
  }
  updateCountryPanel(selectedLieu);
  nearbyNavigator?.refresh();
}


function updateCountryPanel(countryName) {
  const nameEl = document.getElementById("country-name");
  const placeholderEl = document.getElementById("country-placeholder");

  const metaEl = document.getElementById("country-meta");
  const rankEl = document.getElementById("country-rank");
  const scoreEl = document.getElementById("country-score");

  const descWrapperEl = document.getElementById("country-description-wrapper");
  const descEl = document.getElementById("country-description");
  const ctaEl = document.getElementById("country-cta");

  const chartTabsEl = document.getElementById("country-chart-tabs");
  const chartContainerEl = document.getElementById("country-chart-container");

  if (!nameEl) return;
  const ui = UI_STRINGS[currentLang].ui;
  const events = allEvents.filter(ev =>
    (!countryName || getCountryNameFromEvent(ev) === countryName) &&
    eventPassesActiveFilters(ev, { ignore: ["country"] })
  );
  const ref = countryName ? (allEvents.find(ev => getCountryNameFromEvent(ev) === countryName) || {}) : {};

  const rangBrut = ref.rang_classement ?? null;
  const scoreBrut = ref.score_global ?? null;

  const descPays = ref.description_pays || "";
  const lienPays = ref.lien || "";
  const safeLienPays = getSafeHttpUrl(lienPays);

  nameEl.textContent = countryName || (selectedArea ? getAreaLabel(selectedArea) : ui.statisticsTitle);
  if (metaEl) metaEl.style.display = countryName ? "flex" : "none";

  if (rankEl) {
    rankEl.textContent = rangBrut != null && rangBrut !== "" ? String(rangBrut) : "–";
  }

  if (scoreEl) {
    scoreEl.textContent = scoreBrut != null && scoreBrut !== "" ? String(scoreBrut) : "–";
  }

  if (placeholderEl) placeholderEl.style.display = "none";

  if (descWrapperEl) {
    descWrapperEl.style.display = descPays ? "block" : "none";
  }
  if (descEl) {
    const ui = UI_STRINGS[currentLang].ui;
    descEl.textContent = descPays || ui.countryNoDescription;
  }

  if (ctaEl) {
    if (safeLienPays) {
      ctaEl.href = safeLienPays;
      ctaEl.rel = "noopener noreferrer";
      ctaEl.style.display = "inline-flex";
    } else {
      ctaEl.style.display = "none";
      ctaEl.removeAttribute("href");
    }
  }

  let nbDisp = 0, nbTue = 0, nbOtage = 0, nbDet = 0;

  events.forEach(ev => {
    switch (ev.type_violence) {
      case "Disparus": nbDisp++; break;
      case "Tués": nbTue++; break;
      case "Otages": nbOtage++; break;
      case "Détenus": nbDet++; break;
    }
  });

  const typeStats = [
    { type: "Disparus", label: getDisplayLabelForType("Disparus"), count: nbDisp },
    { type: "Tués", label: getDisplayLabelForType("Tués"), count: nbTue },
    { type: "Otages", label: getDisplayLabelForType("Otages"), count: nbOtage },
    { type: "Détenus", label: getDisplayLabelForType("Détenus"), count: nbDet }
  ];

  let defaultType = null;
  let defaultCount = 0;
  typeStats.forEach(stat => {
    if (stat.count > defaultCount) {
      defaultCount = stat.count;
      defaultType = stat.type;
    }
  });

  const activeType = chartTabsEl?.querySelector(".chart-tab-btn.active")?.dataset.type;
  if (typeStats.some(stat => stat.type === activeType && stat.count > 0)) {
    defaultType = activeType;
  }

  if (chartTabsEl) {
    buildCountryChartTabs(countryName, typeStats, defaultType);
  }

  if (chartContainerEl) {
    const ui = UI_STRINGS[currentLang].ui;
    if (!defaultType || defaultCount === 0) {
      chartContainerEl.innerHTML =
        `<p class="chart-placeholder">${countryName ? ui.chartNoEvents : ui.chartNoFilteredEvents}</p>`;
    } else {
      renderCountryCategoryChart(countryName, defaultType);
    }
  }
}



///BUILD DES CHARTS ///

function applyConfiguredShellSettings() {
  document.title = REGLAGES.projet.titreHtml;
  document.querySelector('meta[name="robots"]')?.setAttribute("content", REGLAGES.projet.indexationMoteurs ? "index, follow" : "noindex, nofollow");
  document.querySelectorAll(".map-title-logo").forEach(image => { image.src = withV(FILES.assets.logo); });
  const favicon = document.querySelector('link[rel="icon"]');
  if (favicon) favicon.href = withV(FILES.assets.favicon);
  const stylesheet = document.getElementById("app-stylesheet");
  if (stylesheet) stylesheet.href = withV(FILES.assets.feuilleDeStyle);
  const choroplethButton = document.getElementById("utility-choropleth-toggle");
  if (choroplethButton) choroplethButton.textContent = REGLAGES.controles.libellesBoutons.choropleth[currentLang];

  const visibility = {
    ".language-toggle": FEATURES.langues?.enabled,
    "#tutorial-replay-btn": FEATURES.tutoriel?.enabled,
    "#utility-events-toggle": FEATURES.listeCas?.enabled,
    "#utility-choropleth-toggle": FEATURES.choropleth?.enabled,
    "#utility-country-toggle": FEATURES.statistiquesPays?.enabled,
    "#utility-chart-toggle": FEATURES.chronologie?.enabled,
    "#bottom-chart-panel": FEATURES.chronologie?.enabled,
    "#rsf-cartography-toggle": FEATURES.rsfCartographie?.enabled
  };
  Object.entries(visibility).forEach(([selector, enabled]) => {
    const element = document.querySelector(selector);
    if (element) element.hidden = !enabled;
  });

  const panel = document.getElementById("utility-menu-panel");
  const controls = {
    langues: ".utility-menu-field",
    tutoriel: "#tutorial-replay-btn",
    listeCas: "#utility-events-toggle",
    choropleth: "#utility-choropleth-toggle",
    statistiquesPays: "#utility-country-toggle",
    chronologie: "#utility-chart-toggle",
    rsfCartographie: "#rsf-cartography-toggle"
  };
  if (panel) {
    const items = REGLAGES.controles.menu.ordre.map(key => panel.querySelector(controls[key])).filter(Boolean);
    panel.replaceChildren(...items);
  }
  document.getElementById("utility-choropleth-toggle")?.setAttribute("aria-pressed", String(choroplethActive));
}

function buildCountryChartTabs(countryName, typeStats, defaultType) {
  const tabsEl = document.getElementById("country-chart-tabs");
  if (!tabsEl) return;

  tabsEl.innerHTML = "";

  typeStats.forEach(stat => {
    const btn = document.createElement("button");
    btn.className = "chart-tab-btn";
    btn.type = "button";
    btn.dataset.type = stat.type;
    btn.textContent = stat.label;
    btn.setAttribute("aria-pressed", stat.type === defaultType && stat.count > 0 ? "true" : "false");

    // Disable categories with no events in the current selection.
    if (stat.count === 0) {
      btn.classList.add("disabled");
      btn.disabled = true;
    } else {
      // Clic = affiche le chart de cette catégorie
      btn.addEventListener("click", () => {
        document
          .querySelectorAll("#country-chart-tabs .chart-tab-btn")
          .forEach(b => {
            b.classList.remove("active");
            b.setAttribute("aria-pressed", "false");
          });

        btn.classList.add("active");
        btn.setAttribute("aria-pressed", "true");
        renderCountryCategoryChart(countryName, stat.type);
      });
    }

    // Onglet sélectionné par défaut
    if (stat.type === defaultType && stat.count > 0) {
      btn.classList.add("active");
    }

    tabsEl.appendChild(btn);
  });
}


/// DESSINS DES CHARTS /// 

function renderCountryCategoryChart(countryName, typeName) {
  const container = document.getElementById("country-chart-container");
  if (!container) return;

  // Agrégation : nb d'événements par pays pour cette catégorie
  const countsByCountry = Object.create(null);

  allEvents.forEach(ev => {
    if (ev.type_violence !== typeName) return;
    if (!eventPassesActiveFilters(ev, { ignore: ["country", "type"] })) return;
    const cName = getCountryNameFromEvent(ev);
    if (!cName) return;
    countsByCountry[cName] = (countsByCountry[cName] || 0) + 1;
  });

  const entries = Object.entries(countsByCountry);
  if (entries.length === 0) {
    const ui = UI_STRINGS[currentLang].ui;
    container.innerHTML =
      `<p class="chart-placeholder">${ui.chartNoEventsCategory}</p>`;
    return;
  }


  // Tri : pays avec le plus d'événements en haut
  entries.sort((a, b) => b[1] - a[1]);
  const maxCount = entries[0][1] || 1;

  // Construction du graphique (barres horizontales simples)
  container.innerHTML = "";

  const chartWrapper = document.createElement("div");
  chartWrapper.className = "chart-bars";

  // 🔸 slug de la catégorie pour la couleur (disparu, tue, otage, detention)
  const slug = getTypeSlugFromCategory(typeName);

  entries.forEach(([cName, count]) => {
    const row = document.createElement("div");
    row.className = "chart-bar-row";
    if (cName === countryName) {
      row.classList.add("is-current-country");
    }

    const label = document.createElement("button");
    label.className = "chart-bar-label";
    label.type = "button";
    label.textContent = cName;
    label.title = cName;
    label.setAttribute("aria-pressed", String(cName === countryName));
    label.addEventListener("click", () => applyTitleCountryFilter(cName));

    const barOuter = document.createElement("div");
    barOuter.className = "chart-bar";

    const barInner = document.createElement("div");
    // 👉 couleur dépend de la catégorie
    barInner.className = `chart-bar-fill chart-bar-fill-${slug}`;
    barInner.style.width = (count / maxCount * 100) + "%";

    const value = document.createElement("span");
    value.className = "chart-bar-value";
    value.textContent = count.toString();

    barOuter.appendChild(barInner);
    row.appendChild(label);
    row.appendChild(barOuter);
    row.appendChild(value);

    chartWrapper.appendChild(row);
  });

  container.appendChild(chartWrapper);
}

function updateBottomChart(force = false) {
  if (!FEATURES.chronologie?.enabled) return;

  BottomChart.update({
    force,
    getState: () => ({
      allEvents,
      selectedTypes,
      selectedOblast: selectedArea ? getAreaLabel(selectedArea) : null,
      selectedVille: selectedLieu,
      playbackWindowStartTime: getPlaybackWindowStartTime(),
      playbackCutoffTime: getPlaybackWindowEndTime(),
      currentLang,
      getEventOblast: ev => getAreaLabel(getEventAreaId(ev)) || getRawAreaFromEvent(ev),
      eventPassesPanelFilters: ev => {
        const countryOK = !selectedLieu || getCountryNameFromEvent(ev) === selectedLieu;
        const areaOK = !selectedArea || getEventAreaId(ev) === selectedArea;
        return countryOK && areaOK;
      }
    }),
    pausePlayback: () => { },
    render: () => {
      afficherEvenements();
      updateCountryPanel(selectedLieu);
    },
    setPlaybackWindowStartTime: setPlaybackWindowStartFromTimeline,
    setPlaybackCutoffTime: setPlaybackCutoffFromTimeline,
    getDisplayLabelForType,
    typeConfigKeys: Object.keys(TYPE_CONFIG),
    typeColors: TYPE_COLORS,
    formatDayLabelUTC: formatDateFR,
    getEventTime,
    startOfDayUTC,
    playbackStartTime: timelineMinTime,
    playbackMaxTime: timelineMaxTime
  });
}

function toggleBottomChart() {
  BottomChart.toggle(updateBottomChart);
  syncUtilityMenuState();
}

function hideBottomChart() {
  BottomChart.hide();
  syncUtilityMenuState();
}



/// === SELECTION DE LA LANGUE === ///

let languageChangeSequence = 0;
async function setLanguage(lang, { updateUrl = false } = {}) {
  const sequence = ++languageChangeSequence;
  const nextLang = lang === "en" ? "en" : "fr";
  if (nextLang === currentLang) {
    if (updateUrl) writeLanguageToUrl(currentLang);
    syncLanguageButtons(currentLang);
    return;
  }

  let nextEvents;
  try { nextEvents = await loadEventsForLang(nextLang); }
  catch (error) { console.error("Changement de langue impossible", error); return; }
  if (sequence !== languageChangeSequence) return;
  const restoreChoropleth = choroplethActive;
  if (restoreChoropleth) {
    choroplethActive = false;
    if (choroplethLayer && map) map.removeLayer(choroplethLayer);
    choroplethLayer = null;
    if (choroplethControl && map) map.removeControl(choroplethControl);
    choroplethControl = null;
    choroplethLoadPromise = null;
  }
  currentLang = nextLang;
  geojsonLevelsController?.setLanguage(currentLang);
  if (updateUrl) writeLanguageToUrl(currentLang);
  allEvents = nextEvents;

  // on réinitialise quelques états
  selectedTypes = new Set(allEvents.map(ev => ev.type_violence));
  selectedLieu = null;
  selectedArea = null;
  lieuxDisponibles = [];
  lastHighlightedCountry = null;
  clearCountryHighlight();
  updateCountryPanel(null);
  initializeTimelineRange({ preserveWindow: false });
  BottomChart.computeGlobalDays(allEvents, timelineMinTime, getEventTime, startOfDayUTC, timelineMaxTime);

  // on reconstruit les UI dépendantes des données
  initLieuFilter();
  construireLegende();
  initHeaderLegend();
  populateTitleCountrySelect();
  populateTitleAreaSelect();
  afficherEvenements();
  updateBottomChart(true);

  // on mettra ici plus tard la traduction des textes d'UI
  applyStaticTextsForLang(currentLang, { hasCountrySelection: Boolean(lastHighlightedCountry) });
  applyConfiguredShellSettings();
  refreshBasemapControl();
  if (restoreChoropleth) await setChoroplethMode(true);
}

/// === INITIALISATION DE LA CARTE === ///

async function initMap() {
  const initialBasemap = validateBasemaps(MAP_SETTINGS.fonds);
  setTheme(initialBasemap);
  // 🔴 au tout début
  setLoadingProgress(10);

  map = L.map("map", {
    crs: MAP_CRS,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    zoomSnap: MAP_SETTINGS.zoomSnap,
    zoomDelta: MAP_SETTINGS.zoomDelta,
    wheelPxPerZoomLevel: MAP_SETTINGS.wheelPxPerZoomLevel,
    scrollWheelZoom: MAP_SETTINGS.scrollWheelZoom,
    zoomControl: false
  }).setView(INITIAL_CENTER, INITIAL_ZOOM);
  observeMapSize(map);
  geojsonRenderer = createGeojsonRenderer({ L, getMaplibreMap: () => activeBasemap?.getMaplibreMap?.() || null });
  geojsonLevelsController = createGeojsonLevelsController({
    map, L, createGeojsonLayer: geojsonRenderer.createLayer, levels: FILES.geojson.niveauxAdministratifs, defaultStyle: REGLAGES.stylesGeojson?.niveauxAdministratifs, loadGeoJSON: async file => {
      const response = await fetch(withV(file));
      if (!response.ok) throw new Error(`GeoJSON ${file}: HTTP ${response.status}`);
      return response.json();
    }, lang: currentLang
  });
  L.control.zoom({ position: "topleft" }).addTo(map);
  if (FEATURES.navigationProche?.enabled !== false) {
    nearbyNavigator = createNearbyNavigator({
      L, map, settings: FEATURES.navigationProche,
      getClusterGroup: () => clusterGroup,
      getClusterIconRadius: count => getClusterIconSize(count) / 2,
      isEnabled: () => !choroplethActive,
      getLang: () => currentLang,
      getStrings: () => UI_STRINGS[currentLang]?.ui?.navigationProche || {}
    });
  }

  // 🔴 carte créée
  setLoadingProgress(20);

  // Valeurs exposées éventuellement pour d'autres scripts
  window.initialMapCenter = INITIAL_CENTER;
  window.initialMapZoom = INITIAL_ZOOM;
  window.minMapZoom = MIN_ZOOM;
  window.maxMapZoom = MAX_ZOOM;

  window.resetMapView = function () {
    selectedLieu = null;
    selectedArea = null;
    selectedTypes = new Set(allEvents.map(ev => ev.type_violence));
    resetPlaybackWindowToDefault();
    BottomChart.hide();
    map.flyTo(INITIAL_CENTER, INITIAL_ZOOM, {
      animate: true,
      duration: 0.8
    });
    clearCountryHighlight();
    lastHighlightedCountry = null;
    updateCountryPanel(null);
    syncHeaderLegendSelection();
    syncTitleFiltersUI();
    afficherEvenements();
    updateBottomChart(true);
    syncUtilityMenuState();
    setChoroplethMode(Boolean(FEATURES.choropleth?.enabled && FEATURES.choropleth?.actifParDefaut));
  };

  document.addEventListener("keydown", e => {
    if (e.code === "Escape") {
      window.resetMapView();
    }
  });

  const fonds = Object.fromEntries(MAP_SETTINGS.fonds.map(fond => [fond.id, createBasemapLayer(fond, { L, settings: MAP_SETTINGS })]));
  basemapEntries = MAP_SETTINGS.fonds.map(config => ({ config, layer: fonds[config.id] }));
  for (const { config, layer } of basemapEntries) {
    layer.on("add", () => {
      activeBasemap = layer;
      geojsonRenderer.refresh();
      setTheme(config);
    });
    layer.on("remove", () => {
      if (activeBasemap !== layer) return;
      activeBasemap = null;
      queueMicrotask(() => { if (!activeBasemap) geojsonRenderer.refresh(); });
    });
  }
  const defaultBasemap = MAP_SETTINGS.fonds.find(fond => fond.actifParDefaut) || MAP_SETTINGS.fonds[0];

  const defaultLayer = fonds[defaultBasemap.id];
  defaultLayer.addTo(map);
  refreshBasemapControl();
  const basemapReady = waitForBasemapReady(defaultLayer, { timeoutMs: MAP_SETTINGS.delaiChargementMaximum });

  // 🔴 avant le fetch
  setLoadingProgress(50);

  [allEvents] = await Promise.all([loadEventsForLang(currentLang), basemapReady]);
  applyStaticTextsForLang(currentLang, { hasCountrySelection: false });
  initializeTimelineRange({ preserveWindow: false });
  BottomChart.computeGlobalDays(allEvents, timelineMinTime, getEventTime, startOfDayUTC, timelineMaxTime);

  // 🔴 après la réponse réseau
  setLoadingProgress(65);


  // 🔴 après parsing JSON
  setLoadingProgress(75);

  const allTypes = new Set(allEvents.map(ev => ev.type_violence));
  selectedTypes = new Set(allTypes);

  initLieuFilter();
  construireLegende();
  initHeaderLegend();
  populateTitleAreaSelect();
  syncTitleCalendarControls();

  // 🔴 rendu des événements
  afficherEvenements();
  populateTitleCountrySelect();
  if (FEATURES.choropleth?.enabled && FEATURES.choropleth?.actifParDefaut) {
    await setChoroplethMode(true);
  }
  setLoadingProgress(90);
  // Attend aussi le rendu des sources GeoJSON ajoutées après les premières tuiles.
  await waitForBasemapReady(defaultLayer, { timeoutMs: MAP_SETTINGS.delaiChargementMaximum });
  setLoadingProgress(100);

  // 🔴 on masque l’overlay
  hideLoadingOverlay();

  const seen = tutorialController?.hasSeen();
  if (!seen) {
    setTimeout(() => {
      tutorialController?.start();
    }, 600); // laisse au loader le temps de fade-out
  }


}







/// === LANCEMENT GLOBAL === ///

let appBooted = false;

function bootBilanApp() {
  if (appBooted) return;
  appBooted = true;
  initUtilityMenu();

  initHarmonizedShell({
    applyTitleCountryFilter,
    applyTitleAreaFilter,
    applyTitleCalendarInputs,
    openTitleDateInput,
    clearTitleFilters,
    setPanelExpanded,
    setCountryPanelExpanded,
    toggleBottomChart,
    hideBottomChart
  });
  applyConfiguredShellSettings();
  applyStaticTextsForLang(currentLang, { hasCountrySelection: false });
  document.getElementById("utility-choropleth-toggle")?.addEventListener("click", () => {
    setChoroplethMode(!choroplethActive);
  });

  tutorialController = createTutorial({
    getLang: () => currentLang,
    getEvents: () => allEvents,
    getUIStrings: () => UI_STRINGS,
    resetMapView: () => window.resetMapView?.(),
    setPanelExpanded,
    setCountryPanelExpanded,
    clearCountryHighlight: () => {
      clearCountryHighlight();
      lastHighlightedCountry = null;
    },
    updateCountryPanel,
    highlightCountryByName,
    getCountryNameFromEvent,
    clearTutorialFilters: () => {
      selectedLieu = null;
      const input = document.getElementById("lieu-filter");
      if (input) input.value = "";
      afficherEvenements();
      lastHighlightedCountry = null;
    }
  });

  // 🔹 Boutons du tutoriel
  const tutNext = document.getElementById("tutorial-next-btn");
  const tutSkip = document.getElementById("tutorial-skip-btn");
  if (tutNext) tutNext.addEventListener("click", () => tutorialController?.next());
  if (tutSkip) tutSkip.addEventListener("click", () => tutorialController?.skip());

  const tutLangBtn = document.getElementById("tutorial-lang-btn");
  if (tutLangBtn) {
    tutLangBtn.addEventListener("click", async () => {
      // Si tu veux *forcément* passer à l'anglais :
      const newLang = (currentLang === "fr") ? "en" : "fr";
      await setLanguage(newLang, { updateUrl: true });

      // Si le tuto est en cours, on garde l’étape et on recharge les textes
      if (tutorialController?.isActive() && tutorialController.getStep() > 0) {
        tutorialController.goToStep(tutorialController.getStep());
      }
    });
  }

  // 🔹 Bouton pour rejouer le tuto
  const tutReplay = document.getElementById("tutorial-replay-btn");
  if (tutReplay) {
    tutReplay.addEventListener("click", () => {
      tutorialController?.start();
    });
  }

  // 🔹 Switch de langue FR / EN
  document.querySelectorAll(".lang-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const lang = btn.dataset.lang;
      await setLanguage(lang, { updateUrl: true });
    });
  });

  document.getElementById("loading-retry")?.addEventListener("click", () => window.location.reload());
  initMap().catch(showLoadingError);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootBilanApp, { once: true });
} else {
  bootBilanApp();
}




