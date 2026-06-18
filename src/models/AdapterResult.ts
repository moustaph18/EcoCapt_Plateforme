/**
 * AdapterResult.ts — Ce que tout adaptateur retourne
 *
 * Enveloppe produite par fetchAndParse() de chaque adaptateur.
 * Contient les mesures au format commun + un résumé pour l'UI.
 */

import type { SensorReading } from "./SensorReading";

/**
 * Plage de dates couverte par un jeu de données.
 */
export interface DateRange {
  start: Date;
  end: Date;
}

/**
 * Résumé statistique retourné avec les données.
 * Permet à l'UI d'afficher des informations rapides sans recalculer.
 */
export interface AdapterSummary {
  /** Nombre total de mesures dans le tableau readings */
  totalReadings: number;

  /**
   * Plage de dates de TOUTES les données disponibles pour ce capteur
   * (sert à la navigation calendrier : on sait jusqu'où l'utilisateur peut aller).
   */
  globalDateRange: DateRange;

  /**
   * Plage de dates des données effectivement retournées
   * (peut être restreinte par startDate/endDate passés à fetchAndParse).
   */
  filteredDateRange: DateRange;

  /** Métadonnées libres propres à chaque adaptateur (ex: méthode HRM/TTD) */
  meta?: Record<string, unknown>;
}

/**
 * Résultat complet retourné par tout adaptateur via fetchAndParse().
 * Le moteur et l'UI travaillent uniquement sur ce type.
 */
export interface AdapterResult {
  /** Mesures au format commun — un objet par grandeur physique par horodatage */
  readings: SensorReading[];

  /** Résumé pour l'UI */
  summary: AdapterSummary;

  /**
   * Données structurées supplémentaires pour les dashboards dédiés.
   * Seuls les adaptateurs avec dashboardType "dedicated" renseignent ce champ.
   * L'UI dédiée le caste vers le type attendu pour son type de capteur.
   * Non utilisé par les dashboards génériques.
   */
  rawData?: Record<string, unknown>;
}
