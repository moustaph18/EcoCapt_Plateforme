/**
 * sensor.ts — Types TypeScript centralisés pour les capteurs
 *
 * Source unique de vérité pour tous les types liés aux capteurs.
 * Migré depuis la référence TreeTalker, étendu pour ECOCAPT multi-capteurs :
 * - Ajout de sensor_type (identifie l'adaptateur à utiliser)
 * - Ajout de params (configuration spécifique à chaque type, stockée en JSON)
 */

// ─── Capteur individuel ───────────────────────────────────────────────────────

/**
 * Informations d'un capteur stockées en base de données.
 * Correspond à une ligne de la table `sensors`.
 */
export interface SensorInfo {
  /** Identifiant auto-incrémenté en base */
  id: number;
  /** Identifiant physique du capteur (ex: numéro de série TreeTalker) */
  sensorId: string;
  /**
   * Type de capteur — détermine l'adaptateur utilisé.
   * Exemples : "treetalker", "airquality"
   */
  sensorType: string;
  /** Nom humain du capteur (ex: "Capteur Chêne A") */
  name: string;
  /** URL vers la source de données distante */
  dataUrl: string;
  /** Emplacement physique du capteur */
  location?: string;
  /**
   * Paramètres spécifiques au type de capteur (stockés en JSON en base).
   * Exemples TreeTalker : { method: "HRM", treeSpecies: "Chêne" }
   * Exemples AirQuality  : { deviceEUI: "abc123", localFilePath: "/..." }
   */
  params: Record<string, unknown>;
  /** Notes libres */
  notes?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

// ─── Données en cache ─────────────────────────────────────────────────────────

/**
 * Structure des données stockées dans le cache localStorage.
 * Contient les données au format propre à chaque adaptateur +
 * les métadonnées de cache.
 */
export interface CachedSensorData {
  /** Horodatage de la dernière mise à jour du cache (ms epoch) */
  lastUpdated: number;
  /** Données brutes retournées par l'adaptateur (typées par l'adaptateur) */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
}

// ─── Types de mesures TreeTalker ──────────────────────────────────────────────

/**
 * Point de mesure thermique TreeTalker (données Type 4 ou Type 5).
 * Contient les 3 températures brutes d'un cycle de mesure.
 */
export interface ThermalPoint {
  timestamp: Date;
  /** Température de référence en aval (°C) */
  tref0: number;
  /** Température de chauffe (°C) */
  theat0: number;
  /** Température de référence en amont (°C) */
  tref1: number;
  /** Type de mesure : 4 (premières 5) ou 5 (dernières 5) */
  measureType: 4 | 5;
  /** Numéro de cycle dans l'heure */
  cycleIndex?: number;
}

/**
 * Point de mesure environnementale TreeTalker (données Type 8).
 *
 * Structure du message Type 8 (après le header date;id;8;cycle) :
 *   data[0-5] = x, std_x, y, std_y, z, std_z  (accéléromètre)
 *   data[6]   = vbat_mV   (batterie)
 *   data[7]   = v_stepup
 *   data[8]   = airt_raw  (÷100 → Tair °C)
 *   data[9]   = RH_raw    (÷100 → humidité %)
 *   data[10]  = growth_dn (croissance)
 */
export interface EnvironmentalPoint {
  timestamp: Date;
  /** Température de l'air (°C) = airt_raw / 100 */
  tAir: number;
  /** Humidité relative (%) = RH_raw / 100 */
  humidity: number;
  /** Tension de la batterie (mV) = vbat_mV */
  battery: number;
  /** Valeur brute de croissance (DN) = growth_dn */
  growth?: number;
  /** Accéléromètre X (stabilité mécanique) */
  x?: number;
  /** Accéléromètre Y */
  y?: number;
  /** Accéléromètre Z */
  z?: number;
}
