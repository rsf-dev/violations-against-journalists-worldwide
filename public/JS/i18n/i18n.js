import { parseCoordinate } from "../utils/data.js";
import { getEventTime, formatDateFR } from "../utils/dates.js";
import { normalizeType } from "../utils/strings.js";

export const SUPPORTED_LANGUAGES = ["fr", "en"];

export const TYPE_MAP_EN_TO_FR = {
  "Killed": "Tués",
  "Missing": "Disparus",
  "Detained": "Détenus",
  "Hostages": "Otages"
};

export const TYPE_LABELS = {
  fr: {
    "Disparus": "Disparus",
    "Tués": "Tués",
    "Otages": "Otages",
    "Détenus": "Détenus"
  },
  en: {
    "Disparus": "Missing",
    "Tués": "Killed",
    "Otages": "Hostage",
    "Détenus": "Detained"
  }
};

export const UI_STRINGS = {
  fr: {
    documentTitle: "Bilan 2026 des journalistes tués, emprisonnés, disparus et otages dans le monde",
    loader: {
      subtitle: "Bilan 2026 des exactions contre les journalistes dans le monde",
      subtext: "Chargement de la carte...",
      error: "Impossible de charger la carte. Vérifiez votre connexion puis réessayez.",
      retry: "Réessayer"
    },
    tutorial: {
      step1: {
        title: "Bienvenue sur la carte 2026 du Bilan de RSF",
        body: "Pour plus de confort, ouvrez cette carte sur votre ordinateur ou tournez l'écran de votre téléphone à l'horizontale. Cette carte recense les données de RSF sur les journalistes détenus, otages ou disparus au 1er décembre 2026, ainsi que les journalistes tués entre le 1er décembre 2025 et le 1er décembre 2026.",
        nextLabel: "Montrez-moi"
      },
      step2: {
        title: "Filtres de la carte",
        body: "Le composant titre regroupe le filtre pays et les catégories d'exactions. Le bouton \"Supprimer les filtres\" rétablit la vue complète.",
        nextLabel: "Suivant"
      },
      step3: {
        title: "Menu de navigation",
        body: "Le menu burger rassemble le changement de langue, le tutoriel, la liste des cas et les statistiques pays. Le bouton actif passe au rouge lorsque son panneau est ouvert.",
        nextLabel: "Suivant"
      },
      step4: {
        title: "Liste des cas",
        body: "La liste des cas s'ouvre dans le panneau de droite. Cliquez sur un cas pour centrer la carte sur le pays concerné, puis utilisez \"Fermer\" pour replier le panneau.",
        nextLabel: "Suivant"
      },
      step5: {
        title: "Statistiques par pays",
        body: "Le panneau statistiques affiche le pays sélectionné, son rang et son score au Classement mondial de la liberté de la presse, ainsi que les graphiques de synthèse. Le tutoriel peut être rejoué depuis le menu burger.",
        nextLabel: "Terminer"
      },
      skipLabel: "Passer"
    },
    ui: {
      mapTitle: "Bilan 2026 des exactions contre les journalistes dans le monde",
      selectCountry: "Sélectionne un pays",
      statisticsTitle: "Statistiques",
      statsScrollLabel: "Défilement des statistiques",
      casesScrollLabel: "Défilement de la liste des cas",
      allCountries: "Tous les pays",
      allAreas: "Toutes les régions",
      calendarStart: "Début",
      calendarEnd: "Fin",
      eventPanelTitle: "Liste des cas",
      closeButton: "Fermer",
      clearFilters: "Supprimer les filtres",
      chartWhenCountry: "Le graphique des catégories apparaîtra ici dès qu'un pays sera choisi.",
      chartNoEvents: "Ce pays n'a pas d'événements sur les catégories disponibles.",
      chartNoFilteredEvents: "Aucun événement pour les filtres sélectionnés.",
      chartNoEventsCategory: "Aucun événement pour cette catégorie.",
      chartSearchCountry: "Cherchez un pays en particulier pour afficher les graphiques.",
      countryRankLabel: "Rang dans le Classement mondial de la liberté de la presse :",
      countryScoreLabel: "Score global :",
      countryNoDescription: "Aucune description disponible pour ce pays.",
      countryCTA: "Voir la fiche complète du pays",
      searchPlaceholder: " ",
      tutoButton: "Tutoriel",
      tutorialLangButton: "Switch to English",
      menuLanguage: "Langue",
      menuEvents: "Liste des cas",
      menuCountryStats: "Statistiques pays",
      menuTimeline: "Chronologie",
      menuOpen: "Ouvrir le menu",
      navigationProche: { evenement: "Rejoindre l’événement le plus proche", groupe: "Rejoindre le groupe le plus proche ({count} événements)" },
      rsfCartography: "RSF cartographie",
      bottomChartTitle: "Chronologie"
    },
    cartography: {
      title: "RSF cartographie",
      close: "Fermer",
      cards: [
        "Violences contre les journalistes dans le monde (édition 2026)",
        "Surveillance des violences contre les journalistes en Ukraine",
        "Surveillance des violences contre les journalistes dans la région des Grands Lacs africains",
        "Les journalistes sur les routes de l'exil (édition 2021 à 2025)",
        "Surveillance des assassinats de journalistes au Mexique",
        "Surveillance des violations envers les journalistes au Liban, en Palestine et en Israël"
      ]
    }
  },

  en: {
    documentTitle: "2026 Round-up of journalists killed, imprisoned, missing and held hostage worldwide",
    loader: {
      subtitle: "2026 Round-up of abuses against journalists worldwide",
      subtext: "Loading the map...",
      error: "Unable to load the map. Check your connection and try again.",
      retry: "Try again"
    },
    tutorial: {
      step1: {
        title: "Welcome to RSF's 2026 Round-up map",
        body: "For a better experience, open this map on your computer or rotate your phone horizontally. This map shows RSF data concerning journalists detained, missing and held hostage as of 1 December 2026, and journalists killed between 1 December 2025 and 1 December 2026.",
        nextLabel: "Show me"
      },
      step2: {
        title: "Map filters",
        body: "The map legend groups the country filter and abuse categories. The \"Clear filters\" button restores the full map view.",
        nextLabel: "Next"
      },
      step3: {
        title: "Navigation menu",
        body: "The button with three stripes is a menu where you can find language options, the tutorial, the list of cases and filters for country statistics. The button turns red when the panel is open.",
        nextLabel: "Next"
      },
      step4: {
        title: "List of cases",
        body: "The list of cases opens in the right-hand panel. Click a case to center the map on the relevant country, then use \"Close\" to fold the panel away.",
        nextLabel: "Next"
      },
      step5: {
        title: "Country statistics",
        body: "The statistics panel shows the selected country, its rank and score in the World Press Freedom Index, plus summary charts. You can replay this tutorial from the menu from the button with three stripes.",
        nextLabel: "Finish"
      },
      skipLabel: "Skip"
    },
    ui: {
      mapTitle: "2026 Round-up of abuses against journalists worldwide",
      selectCountry: "Select a country",
      statisticsTitle: "Statistics",
      statsScrollLabel: "Scroll statistics",
      casesScrollLabel: "Scroll list of cases",
      allCountries: "All countries",
      allAreas: "All regions",
      calendarStart: "Start",
      calendarEnd: "End",
      eventPanelTitle: "List of cases",
      closeButton: "Close",
      clearFilters: "Clear filters",
      chartWhenCountry: "The category chart will appear here as soon as a country is selected.",
      chartNoEvents: "This country has no events in the available categories.",
      chartNoFilteredEvents: "No events match the selected filters.",
      chartNoEventsCategory: "No events for this category.",
      chartSearchCountry: "Search for a country to display charts.",
      countryRankLabel: "Rank in the World Press Freedom Index:",
      countryScoreLabel: "Global score:",
      countryNoDescription: "No description available for this country.",
      countryCTA: "Read full country profile",
      searchPlaceholder: " ",
      tutoButton: "Tutorial",
      tutorialLangButton: "Voir en Français",
      menuLanguage: "Language",
      menuEvents: "List of cases",
      menuCountryStats: "Country statistics",
      menuTimeline: "Timeline",
      menuOpen: "Open menu",
      navigationProche: { evenement: "Go to the nearest event", groupe: "Go to the nearest group ({count} events)" },
      rsfCartography: "RSF Maps",
      bottomChartTitle: "Timeline"
    },
    cartography: {
      title: "RSF Maps",
      close: "Close",
      cards: [
        "Violence against journalists worldwide (2026 edition)",
        "Monitoring violence against journalists in Ukraine",
        "Monitoring violence against journalists in Africa's Great Lakes region",
        "Journalists on the routes of exile (2021 to 2025 edition)",
        "Monitoring murders of journalists in Mexico",
        "Monitoring violations against journalists in Lebanon, Palestine and Israel"
      ]
    }
  }
};

export function getSafeLanguage(lang, fallback = "fr") {
  const value = String(lang || "").toLowerCase();
  return SUPPORTED_LANGUAGES.includes(value) ? value : fallback;
}

export function getInitialLanguage(fallback = "fr") {
  const requested = new URLSearchParams(window.location.search).get("lang");
  return getSafeLanguage(requested, fallback);
}

export function writeLanguageToUrl(lang) {
  const safeLang = getSafeLanguage(lang);
  const url = new URL(window.location.href);
  url.searchParams.set("lang", safeLang);
  window.history.replaceState(null, "", url);
}

export function syncLanguageButtons(lang) {
  document.querySelectorAll(".lang-btn").forEach(button => {
    const active = button.dataset.lang === lang;
    button.classList.toggle("lang-active", active);
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

const CASE_DESCRIPTION_PREFIXES = {
  fr: { "Tués": "Tué le", "Détenus": "Détenu depuis le", "Disparus": "Disparu depuis le", "Otages": "Retenu en otage depuis le" },
  en: { "Tués": "Killed on", "Détenus": "Detained since", "Disparus": "Disappeared since", "Otages": "Held hostage since" }
};

function readEventField(event, field, lang, fields) {
  const configured = fields[field];
  const keys = Array.isArray(configured) ? configured : [
    ...(configured?.[lang] || []),
    ...(lang === "fr" ? [] : (configured?.fr || []))
  ];
  return keys.map(key => event[key]).find(value => value != null && value !== "");
}

export function getCaseDescription(event, lang) {
  const safeLang = getSafeLanguage(lang);
  const prefix = CASE_DESCRIPTION_PREFIXES[safeLang][event.type_violence];
  const time = getEventTime(event);
  if (!prefix || !time) return getDisplayLabelForType(event.type_violence, safeLang);
  const date = safeLang === "en"
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(time)
    : formatDateFR(time);
  return `${prefix} ${date}`;
}

export function normalizeEventsForLang(data, lang, { champsDonnees, categories }) {
  const safeLang = getSafeLanguage(lang);
  const categoryByValue = new Map(categories.flatMap(category => (
    [category.cle, ...(category.valeursEntree || []), ...Object.values(category.labels || {})]
      .map(value => [normalizeType(value), category.cle])
  )));

  // Chaque langue a sa propre vue ; le JSON source reste intact lors des changements de langue.
  return data.map(source => {
    const read = (field, language = safeLang) => readEventField(source, field, language, champsDonnees);
    const rawType = read("categorie") || "";
    const event = {
      ...source,
      date: read("date"),
      lieu: read("emplacement") || "",
      lieu_geojson: read("emplacement", "fr") || "",
      area: read("area") || "",
      journaliste: read("personne") || "",
      type_violence: categoryByValue.get(normalizeType(rawType)) || rawType,
      lat: parseCoordinate(read("latitude"), 90),
      lng: parseCoordinate(read("longitude"), 180),
      compteur_evenements: read("identifiant"),
      lien: read("lien") || "",
      rang_classement: read("rang"),
      score_global: read("score"),
      description_pays: read("descriptionPays") || ""
    };
    event.description = getCaseDescription(event, safeLang);
    return event;
  });
}

export function getDisplayLabelForType(type, lang) {
  const dict = TYPE_LABELS[lang] || TYPE_LABELS.fr;
  return Object.prototype.hasOwnProperty.call(dict, type) ? dict[type] : type;
}

export function applyStaticTextsForLang(lang, { hasCountrySelection = false } = {}) {
  const strings = UI_STRINGS[lang] || UI_STRINGS.fr;
  const ui = strings.ui;

  document.documentElement.lang = lang;
  document.title = strings.documentTitle;

  const titleText = document.querySelector(".map-title-text");
  if (titleText) titleText.textContent = ui.mapTitle;

  const tutoBtn = document.getElementById("tutorial-replay-btn");
  if (tutoBtn) tutoBtn.textContent = ui.tutoButton;

  const menuLanguageLabel = document.querySelector(".utility-menu-field > span");
  if (menuLanguageLabel) menuLanguageLabel.textContent = ui.menuLanguage;

  const languageToggle = document.querySelector(".utility-menu .language-toggle");
  if (languageToggle) languageToggle.setAttribute("aria-label", ui.menuLanguage);

  const utilityToggle = document.getElementById("utility-menu-toggle");
  if (utilityToggle) utilityToggle.setAttribute("aria-label", ui.menuOpen);

  [
    ["utility-events-toggle", ui.menuEvents],
    ["utility-country-toggle", ui.menuCountryStats],
    ["utility-chart-toggle", ui.menuTimeline],
    ["rsf-cartography-toggle", ui.rsfCartography]
  ].forEach(([id, label]) => {
    const btn = document.getElementById(id);
    if (btn && label) btn.textContent = label;
  });

  const skipBtn = document.getElementById("tutorial-skip-btn");
  if (skipBtn) skipBtn.textContent = strings.tutorial.skipLabel;

  const tutLangBtn = document.getElementById("tutorial-lang-btn");
  if (tutLangBtn) tutLangBtn.textContent = ui.tutorialLangButton;

  const eventPanelTitle = document.querySelector(".panel-list-title");
  if (eventPanelTitle) eventPanelTitle.textContent = ui.eventPanelTitle;

  const clearFilters = document.getElementById("title-clear-filters");
  if (clearFilters) clearFilters.textContent = ui.clearFilters;

  const startLabel = document.getElementById("title-calendar-start-label");
  const endLabel = document.getElementById("title-calendar-end-label");
  if (startLabel) startLabel.textContent = ui.calendarStart;
  if (endLabel) endLabel.textContent = ui.calendarEnd;

  const bottomTitle = document.querySelector(".bottom-chart-title");
  if (bottomTitle) bottomTitle.textContent = ui.bottomChartTitle;

  document.querySelectorAll(".panel-close-button").forEach(btn => {
    btn.textContent = ui.closeButton;
    btn.setAttribute("aria-label", ui.closeButton);
  });

  const loaderSubtitle = document.querySelector(".loading-subtitle");
  const loaderSubtext = document.querySelector(".loading-subtext");
  if (loaderSubtitle) loaderSubtitle.textContent = strings.loader.subtitle;
  if (loaderSubtext) loaderSubtext.textContent = strings.loader.subtext;
  const loaderRetry = document.getElementById("loading-retry");
  if (loaderRetry) loaderRetry.textContent = strings.loader.retry;

  const rankLabel = document.getElementById("country-rank-label");
  const scoreLabel = document.getElementById("country-score-label");
  if (rankLabel) rankLabel.textContent = ui.countryRankLabel;
  if (scoreLabel) scoreLabel.textContent = ui.countryScoreLabel;

  const countryName = document.getElementById("country-name");
  if (countryName && !hasCountrySelection) countryName.textContent = ui.statisticsTitle;
  document.querySelector('.panel-scroll-progress[aria-controls="country-content"]')?.setAttribute("aria-label", ui.statsScrollLabel);
  document.querySelector('.panel-scroll-progress[aria-controls="event-list"]')?.setAttribute("aria-label", ui.casesScrollLabel);

  const cta = document.getElementById("country-cta");
  if (cta) cta.textContent = ui.countryCTA;

  const lieuInput = document.getElementById("lieu-filter");
  if (lieuInput) lieuInput.placeholder = ui.searchPlaceholder;

  const cartographyTitle = document.getElementById("rsf-cartography-title");
  if (cartographyTitle) cartographyTitle.textContent = strings.cartography.title;

  const cartographyClose = document.getElementById("rsf-cartography-close");
  if (cartographyClose) cartographyClose.setAttribute("aria-label", strings.cartography.close);

  document.querySelectorAll("#rsf-cartography-modal .rsf-cartography-link span").forEach((span, index) => {
    if (strings.cartography.cards[index]) span.textContent = strings.cartography.cards[index];
  });

  syncLanguageButtons(lang);
}
