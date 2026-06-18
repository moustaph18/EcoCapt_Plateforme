/**
 * statistics.ts — Types TypeScript pour les statistiques de capteurs
 *
 * Source unique de vérité pour tous les types liés aux calculs statistiques.
 * Migré depuis la référence TreeTalker, conçu pour être générique :
 * - Stats, Anomaly et DateRange sont utilisables pour n'importe quel capteur.
 * - DailyStats, HourlyStats, MonthlyDataPoint sont orientés TreeTalker
 *   mais peuvent être étendus pour d'autres types.
 */

// ─── Statistiques génériques ──────────────────────────────────────────────────

/**
 * Statistiques de base pour une série de valeurs numériques.
 * null = série vide ou toutes les valeurs filtrées.
 */
export interface Stats {
  avg: number | null;
  min: number | null;
  max: number | null;
}

// ─── Agrégats temporels TreeTalker ────────────────────────────────────────────

/**
 * Statistiques journalières — un objet par jour dans la vue mensuelle.
 * Contient les agrégats de toutes les mesures du jour.
 */
export interface DailyStats {
  /** Date du jour au format ISO "YYYY-MM-DD" */
  date: string;
  /** Statistiques du flux de sève (cm³/cm²/h) */
  sapFlow: Stats;
  /** Statistiques Tref0 — température de référence aval (°C) */
  tref0: Stats;
  /** Statistiques Theat0 — température de chauffe (°C) */
  theat0: Stats;
  /** Statistiques Tref1 — température de référence amont (°C) */
  tref1: Stats;
  /** Statistiques température de l'air (°C) */
  tAir: Stats;
  /** Statistiques humidité relative (%) */
  humidity: Stats;
  /** Statistiques tension batterie (mV) */
  battery: Stats;
  /** Indique si au moins une anomalie a été détectée dans la journée */
  hasAnomaly: boolean;
  /** Nombre de points de mesure dans la journée */
  dataPointCount: number;
}

/**
 * Statistiques horaires — un objet par heure dans la vue journalière.
 * Contient les agrégats de tous les cycles de l'heure.
 */
export interface HourlyStats {
  /** Heure de la journée (0–23) */
  hour: number;
  /** Statistiques du flux de sève (cm³/cm²/h) */
  sapFlow: Stats;
  /** Statistiques Tref0 (°C) */
  tref0: Stats;
  /** Statistiques Theat0 (°C) */
  theat0: Stats;
  /** Statistiques Tref1 (°C) */
  tref1: Stats;
  /** Indique si au moins une anomalie a été détectée dans l'heure */
  hasAnomaly: boolean;
  /** Nombre de cycles de mesure dans l'heure */
  dataPointCount: number;
}

/**
 * Point de données pour les graphiques d'évolution mensuelle.
 * Un objet par jour, pour une seule grandeur.
 */
export interface MonthlyDataPoint {
  /** Horodatage du point (début de journée) */
  timestamp: Date;
  /** Valeur agrégée (moyenne journalière) — null si données absentes */
  value: number | null;
}

// ─── Anomalies ────────────────────────────────────────────────────────────────

/** Types d'anomalies détectables */
export type AnomalyType =
  | "battery_critical"     // Batterie < seuil critique
  | "battery_low"          // Batterie < seuil faible
  | "temp_out_of_range"    // Température hors plage valide
  | "humidity_out_of_range"; // Humidité hors plage valide

/**
 * Anomalie détectée sur une mesure.
 * Produite par le moteur d'anomalies (engine/anomaly.service.ts).
 */
export interface Anomaly {
  /** Identifiant unique de l'anomalie (généré à la volée) */
  id: string;
  /** Identifiant du capteur concerné */
  sensorId: string;
  /** Horodatage de la mesure anormale */
  timestamp: Date;
  /** Type d'anomalie */
  type: AnomalyType;
  /** Valeur mesurée ayant déclenché l'anomalie */
  value: number;
  /** Seuil qui a été franchi */
  threshold: number;
  /** Grandeur concernée (ex: "battery", "tref0", "humidity") */
  field: string;
}

// ─── Plage de dates ───────────────────────────────────────────────────────────

/**
 * Plage de dates utilisée dans les calculs et l'UI.
 * Également défini dans AdapterResult — utiliser selon le contexte :
 * - AdapterResult.DateRange : en sortie d'adaptateur
 * - statistics.DateRange    : dans le moteur et les composants
 */
export interface DateRange {
  start: Date;
  end: Date;
}
