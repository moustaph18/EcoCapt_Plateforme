/**
 * constants.ts — Constantes globales ECOCAPT
 *
 * Toutes les valeurs magiques de l'application sont définies ici.
 * Ne jamais écrire un nombre ou une chaîne "en dur" dans le code :
 * utiliser une constante nommée depuis ce fichier.
 */

// ─── Réseau / Fetch ──────────────────────────────────────────────────────────

/** Délai maximum pour une requête vers une source distante (en millisecondes) */
export const FETCH_TIMEOUT_MS = 10_000;

// ─── Cache LocalStorage ───────────────────────────────────────────────────────

/** Préfixe commun à toutes les clés de cache (évite les collisions) */
export const CACHE_KEY_PREFIX = "ecocapt_cache_";

/** Durée de validité du cache en millisecondes (1 heure) */
export const CACHE_TTL_MS = 60 * 60 * 1_000;

/** Nombre de périodes adjacentes pré-chargées pour la navigation instantanée */
export const CACHE_PREFETCH_PERIODS = 1;

// ─── Périodes de visualisation ────────────────────────────────────────────────

/** Périodes disponibles pour les graphiques (valeur = nb de jours) */
export const PERIODS = {
  "24h": 1,
  "7j": 7,
  "30j": 30,
  "90j": 90,
} as const;

/** Période affichée par défaut à l'ouverture d'un dashboard */
export const DEFAULT_PERIOD = "7j" as const;

// ─── Base de données ──────────────────────────────────────────────────────────

/** Port MySQL par défaut */
export const DB_DEFAULT_PORT = 3306;

// ─── API ──────────────────────────────────────────────────────────────────────

/** Nombre maximum de capteurs retournés par une requête GET /api/sensors */
export const API_SENSORS_LIMIT = 100;

// ─── Qualité des mesures ──────────────────────────────────────────────────────

/** Seuil d'écart-type au-delà duquel une mesure est considérée anomalie */
export const ANOMALY_STDDEV_THRESHOLD = 3;

// ─── Cache (configuration avancée) ───────────────────────────────────────────

export const CACHE_CONFIG = {
  /** Durée de validité du cache (1 heure) */
  MAX_AGE_MS: 60 * 60 * 1_000,
  /** Intervalle de rafraîchissement automatique par défaut (30 min) */
  AUTO_REFRESH_INTERVAL_MS: 30 * 60 * 1_000,
  /** Délai avant de lancer le préchargement du mois précédent (ms) */
  PRELOAD_INITIAL_DELAY_MS: 2_000,
  /** Délai entre deux préchargements successifs (ms) */
  PRELOAD_BETWEEN_MONTHS_MS: 1_000,
  /** Préfixe des clés localStorage */
  KEY_PREFIX: "ecocapt_cache_",
  /** Nombre maximum de mois en cache simultanément (stratégie LRU) */
  MAX_CACHE_ENTRIES: 5,
} as const;

// ─── API ─────────────────────────────────────────────────────────────────────

export const API_CONFIG = {
  /** Durée maximale d'une route API Next.js (secondes) */
  MAX_DURATION_SECONDS: 60,
  /** Seuil de correspondance temporelle pour les mesures Type 4 (ms) */
  TIME_MATCHING_THRESHOLD_MS: 60_000,
  /** Seuil de correspondance temporelle pour les mesures Type 5 (ms) */
  TYPE5_MATCHING_THRESHOLD_MS: 120_000,
} as const;

// ─── Plages valides TreeTalker ────────────────────────────────────────────────

/** Plages de valeurs acceptables pour chaque grandeur mesurée */
export const VALID_RANGES = {
  tref:     { min: -20, max: 50  },  // Températures de référence (°C)
  theat:    { min: -20, max: 99  },  // Température chauffe (°C)
  tair:     { min: -15, max: 50  },  // Température de l'air (°C)
  humidity: { min: 0,   max: 100 },  // Humidité relative (%)
  battery:  { min: 3750          },  // Tension batterie minimale (mV)
} as const;

/** Seuils de batterie déclenchant des alertes */
export const BATTERY_THRESHOLDS = {
  /** Batterie critique — capteur risque de s'éteindre */
  CRITICAL_MV: 3750,
  /** Batterie faible — planifier un remplacement */
  LOW_MV: 3900,
} as const;

// ─── Graphiques ───────────────────────────────────────────────────────────────

export const CHART_CONFIG = {
  /** Épaisseur maximale des barres dans les graphiques à barres (px) */
  MAX_BAR_THICKNESS: 50,
  /** Ratio d'occupation de l'espace horizontal par chaque barre */
  BAR_PERCENTAGE: 0.8,
} as const;

// ─── Catalogue des types de capteurs connus ──────────────────────────────────

/**
 * Liste exhaustive de tous les types de capteurs supportés ou prévus.
 * Un type présent ici peut être ajouté en base même sans adaptateur.
 * L'adaptateur sera créé ultérieurement — le capteur s'affichera en liste
 * avec le statut "Pas d'adaptateur" jusqu'à ce qu'il soit disponible.
 *
 * Pour ajouter un nouveau type : ajouter une entrée ici, puis créer l'adaptateur.
 */
export const SENSOR_TYPE_CATALOG = [
  { sensorType: "treetalker", displayName: "TreeTalker"    },
  { sensorType: "airquality", displayName: "Qualité d'air" },
  { sensorType: "carbone",    displayName: "Carbone"       },
  { sensorType: "hydrophone", displayName: "Hydrophone"    },
] as const;

/** Type utilitaire pour accéder aux identifiants connus */
export type KnownSensorType = typeof SENSOR_TYPE_CATALOG[number]["sensorType"];

// ─── Calendrier ───────────────────────────────────────────────────────────────

/** Noms des mois en français, indexés de 0 (janvier) à 11 (décembre) */
export const FRENCH_MONTHS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
] as const;
