// Configuration administrateur de la carte Bilan.
export const REGLAGES = {
  projet: {
    titreHtml: "Bilan 2026 des journalistes tués, emprisonnés, disparus et otages dans le monde",
    langueParDefaut: "fr",
    langues: ["fr", "en"],
    indexationMoteurs: false
  },
  fichiers: {
    donnees: "evenements.json",
    geojson: {
      mappingPays: "geojson/mapping_pays_geojson.json",
      dossierPays: "geojson/",
      niveauxAdministratifs: []
    },
    assets: {
      feuilleDeStyle: "css/style.css",
      logo: "logo.svg",
      favicon: "logo.svg",
      dossierIcones: "icons/",
      iconeParDefaut: "autre.png"
    },
    modules: {
      dates: "./utils/dates.js",
      strings: "./utils/strings.js",
      security: "./utils/security.js",
      bottomChart: "./charts/bottomChart.js",
      i18n: "./i18n/i18n.js",
      tutorial: "./tutorial/tutorial.js",
      shell: "./ui/shell.js",
      menu: "./ui/menu.js",
      nearbyNavigation: "./maps/nearbyNavigation.js",
      mapRendering: "./maps/rendering.js",
      geojsonLevels: "./maps/geojsonLevels.js"
    }
  },
  champsDonnees: {
    date: ["date", "date_evenement", "date_event", "date_iso"],
    // Les champs traduits sont lus dans la langue active ; les autres sont partagés.
    emplacement: { fr: ["lieu", "country", "location"], en: ["lieu_EN", "country", "location"] },
    area: { fr: ["Zone", "area", "zone", "region", "région"], en: ["Area_en", "area", "zone", "region"] },
    personne: ["journalist", "journaliste", "name", "nom"],
    categorie: { fr: ["type_violence_FR", "type_violence", "type", "category"], en: ["type_violence_EN", "type_violence", "type", "category"] },
    latitude: ["lat", "latitude"],
    longitude: ["lng", "lon", "longitude"],
    identifiant: ["compteur_evenements", "id"],
    lien: { fr: ["lien_FR", "lien", "link"], en: ["lien_EN", "lien", "link"] },
    rang: ["Rang_classement", "rang_classement"],
    score: ["Score_global", "score_global"],
    descriptionPays: { fr: ["description_pays_FR", "description_pays", "country_description"], en: ["description_pays_EN", "description_pays", "country_description"] }
  },
  carte: {
    // Projections : "mercator" (EPSG:3857, compatible avec les fonds actuels) ; "naturalEarth2" (Proj4Leaflet et fonds compatibles requis).
    projection: "mercator",
    centreInitial: [20, 0],
    zoomInitial: 3,
    zoomMinimum: 3,
    // Autorise les rues et bâtiments détaillés des styles OpenFreeMap.
    zoomMaximum: 15,
    zoomSurPays: 7,
    zoomSurCas: 8,
    zoomDelta: 0.5,
    zoomSnap: 0.1,
    wheelPxPerZoomLevel: 60,
    scrollWheelZoom: true,
    // Attente maximale des tuiles et du rendu, en millisecondes, avant de proposer de réessayer.
    delaiChargementMaximum: 30000,
    attribution: '<a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    cleCarto: "",
    // Tous les fonds sont configurés ici : "maplibre" pour un style vectoriel, "raster" pour des tuiles image.
    // Fond initial : garder une seule entrée avec actifParDefaut: true.
    // Pour changer le fond initial, mettre son actifParDefaut à true et les autres à false.
    // theme : "light" ou "dark" ; une seule entrée actifParDefaut: true.
    // maxNativeZoom évite de demander au fournisseur des tuiles inexistantes.
    fonds: [
      {
        id: "positron",
        labels: {
          fr: "Clair",
          en: "Light",
          es: "Claro"
        },
        type: "maplibre",
        url: "https://tiles.openfreemap.org/styles/positron",
        options: {
          attributionControl: false
        },
        theme: "light",
        actifParDefaut: false
      },
      {
        id: "dark",
        labels: {
          fr: "Sombre",
          en: "Dark",
          es: "Oscuro"
        },
        type: "maplibre",
        url: "https://tiles.openfreemap.org/styles/dark",
        options: {
          attributionControl: false
        },
        theme: "dark",
        actifParDefaut: false
      },
      {
        id: "fiord",
        labels: {
          fr: "Fiord",
          en: "Fiord",
          es: "Fiord"
        },
        type: "maplibre",
        url: "https://tiles.openfreemap.org/styles/fiord",
        options: {
          attributionControl: false
        },
        theme: "dark",
        actifParDefaut: false
      },
      {
        id: "liberty",
        labels: {
          fr: "Liberty",
          en: "Liberty",
          es: "Liberty"
        },
        type: "maplibre",
        url: "https://tiles.openfreemap.org/styles/liberty",
        options: {
          attributionControl: false
        },
        theme: "light",
        actifParDefaut: false
      },
      {
        id: "bright",
        labels: {
          fr: "Bright",
          en: "Bright",
          es: "Bright"
        },
        type: "maplibre",
        url: "https://tiles.openfreemap.org/styles/bright",
        options: {
          attributionControl: false
        },
        theme: "light",
        actifParDefaut: false
      },
      {
        id: "satellite",
        labels: {
          fr: "Satellite",
          en: "Satellite",
          es: "Satélite"
        },
        type: "raster",
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        options: {
          maxNativeZoom: 23
        },
        theme: "dark",
        attribution: "Tiles &copy; Esri",
        actifParDefaut: true
      },
      {
        id: "relief",
        labels: {
          fr: "Relief",
          en: "Relief",
          es: "Relieve"
        },
        type: "raster",
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}",
        options: {
          maxNativeZoom: 13
        },
        theme: "light",
        attribution: "Tiles &copy; Esri",
        actifParDefaut: false
      }
    ]
  },
  listeCas: { champsSupplementaires: [] },
  stylesGeojson: {
    selection: { color: "#e40046", weight: 2, fillColor: "#e40046", fillOpacity: 0.15 },
    fallbackColor: "#999",
    niveauxAdministratifs: { color: "#64748b", weight: 1, opacity: 0.8, fillOpacity: 0 }
  },
  categories: [
    { cle: "Disparus", slug: "disparu", icone: "disparu.png", couleur: "#2196F3", labels: { fr: "Disparus", en: "Missing" }, valeursEntree: ["Disparus", "Missing"] },
    { cle: "Tués", slug: "tue", icone: "assassinat.png", couleur: "#dc143c", labels: { fr: "Tués", en: "Killed" }, valeursEntree: ["Tués", "Killed"] },
    { cle: "Otages", slug: "otage", icone: "tentative.png", couleur: "#9C27B0", labels: { fr: "Otages", en: "Hostages" }, valeursEntree: ["Otages", "Hostages"] },
    { cle: "Détenus", slug: "detention", icone: "arrestation.png", couleur: "#00A5B5", labels: { fr: "Détenus", en: "Detained" }, valeursEntree: ["Détenus", "Detained"] }
  ],
  choropleth: {
    couleurSansCas: "#7890a0",
    couleurMinimum: "#f7d457",
    couleurMaximum: "#76001f",
    contour: "rgba(255,255,255,0.82)",
    opaciteAvecCas: 0.9
  },
  fonctionnalites: {
    navigationProche: {
      enabled: true, // Navigation vers le groupe ou événement hors écran le plus proche.
      zoomMinimum: 11,
      maximumVisibles: 1, // Afficher le bouton avec 0 ou 1 groupe/événement visible.
      margeDesktop: 56, // Pixels ; le placement évite aussi les panneaux et commandes.
      margeMobile: 20,
      espacementComposants: 12,
      seuilMobile: 768,
      dureeDeplacement: 0.65 // Secondes ; le zoom final reste inchangé.
    },
    listeCas: { enabled: true },
    statistiquesPays: { enabled: true },
    choropleth: { enabled: true, actifParDefaut: true, afficherLegende: false },
    chronologie: { enabled: true },
    tutoriel: { enabled: true },
    langues: { enabled: true },
    rsfCartographie: { enabled: true }
  },
  controles: {
    libellesBoutons: { choropleth: { fr: "Mode choropleth", en: "Choropleth mode" } },
    menu: { ordre: ["langues", "tutoriel", "listeCas", "choropleth", "statistiquesPays", "chronologie", "rsfCartographie"] }
  },
  chronologie: {
    dateDebut: "2025-12-01",
    dateFin: "2026-12-01"
  }
};

export function validerReglages(reglages = REGLAGES) {
  const erreurs = [];
  if (!reglages.projet?.langues?.includes(reglages.projet.langueParDefaut)) erreurs.push("langue par défaut absente de la liste des langues");
  if (typeof reglages.fichiers?.donnees !== "string" || !reglages.fichiers.donnees.trim()) erreurs.push("fichier de données partagé manquant");
  if (!reglages.fichiers?.geojson?.mappingPays) erreurs.push("mapping GeoJSON des pays manquant");
  if (!reglages.categories?.length) erreurs.push("aucune catégorie configurée");
  if (erreurs.length) throw new Error(`[reglages.js] ${erreurs.join(" ; ")}`);
  return true;
}
