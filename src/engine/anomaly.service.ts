/**
 * anomaly.service.ts — Détection d'anomalies dans les mesures capteurs
 *
 * Analyse les données brutes TreeTalker et identifie les valeurs hors plage.
 * Migré et extrait depuis lib/sensor-statistics.ts de la référence TreeTalker.
 * La logique de détection est inchangée ; les constantes sont centralisées
 * dans lib/constants.ts (VALID_RANGES, BATTERY_THRESHOLDS).
 *
 * BACKEND UNIQUEMENT — ne jamais importer dans un composant React.
 */

import type { ThermalPoint, EnvironmentalPoint } from "@/types/sensor";
import type { Anomaly, AnomalyType } from "@/types/statistics";
import { VALID_RANGES, BATTERY_THRESHOLDS } from "@/lib/constants";

/**
 * Génère un identifiant unique pour une anomalie.
 * Format : "{sensorId}_{timestamp}_{type}"
 */
function makeAnomalyId(sensorId: string, timestamp: Date, type: AnomalyType): string {
  return `${sensorId}_${timestamp.getTime()}_${type}`;
}

/**
 * Détecte les anomalies dans les données thermiques (Tref, Theat).
 *
 * @param thermalData Points thermiques du capteur
 * @param sensorId    Identifiant du capteur
 * @returns           Liste des anomalies détectées
 */
export function detectThermalAnomalies(
  thermalData: ThermalPoint[],
  sensorId: string
): Anomaly[] {
  const anomalies: Anomaly[] = [];

  for (const point of thermalData) {
    // Vérification Tref0
    if (
      point.tref0 < VALID_RANGES.tref.min ||
      point.tref0 > VALID_RANGES.tref.max
    ) {
      anomalies.push({
        id: makeAnomalyId(sensorId, point.timestamp, "temp_out_of_range"),
        sensorId,
        timestamp: point.timestamp,
        type: "temp_out_of_range",
        value: point.tref0,
        threshold: point.tref0 < VALID_RANGES.tref.min
          ? VALID_RANGES.tref.min
          : VALID_RANGES.tref.max,
        field: "tref0",
      });
    }

    // Vérification Theat0
    if (
      point.theat0 < VALID_RANGES.theat.min ||
      point.theat0 > VALID_RANGES.theat.max
    ) {
      anomalies.push({
        id: makeAnomalyId(sensorId, point.timestamp, "temp_out_of_range"),
        sensorId,
        timestamp: point.timestamp,
        type: "temp_out_of_range",
        value: point.theat0,
        threshold: point.theat0 < VALID_RANGES.theat.min
          ? VALID_RANGES.theat.min
          : VALID_RANGES.theat.max,
        field: "theat0",
      });
    }

    // Vérification Tref1
    if (
      point.tref1 < VALID_RANGES.tref.min ||
      point.tref1 > VALID_RANGES.tref.max
    ) {
      anomalies.push({
        id: makeAnomalyId(sensorId, point.timestamp, "temp_out_of_range"),
        sensorId,
        timestamp: point.timestamp,
        type: "temp_out_of_range",
        value: point.tref1,
        threshold: point.tref1 < VALID_RANGES.tref.min
          ? VALID_RANGES.tref.min
          : VALID_RANGES.tref.max,
        field: "tref1",
      });
    }
  }

  return anomalies;
}

/**
 * Détecte les anomalies dans les données environnementales (batterie, humidité, tAir).
 *
 * @param environmentalData Points environnementaux du capteur
 * @param sensorId          Identifiant du capteur
 * @returns                 Liste des anomalies détectées
 */
export function detectEnvironmentalAnomalies(
  environmentalData: EnvironmentalPoint[],
  sensorId: string
): Anomaly[] {
  const anomalies: Anomaly[] = [];

  for (const point of environmentalData) {
    // Batterie critique
    if (point.battery < BATTERY_THRESHOLDS.CRITICAL_MV) {
      anomalies.push({
        id: makeAnomalyId(sensorId, point.timestamp, "battery_critical"),
        sensorId,
        timestamp: point.timestamp,
        type: "battery_critical",
        value: point.battery,
        threshold: BATTERY_THRESHOLDS.CRITICAL_MV,
        field: "battery",
      });
    // Batterie faible (seulement si pas déjà critique)
    } else if (point.battery < BATTERY_THRESHOLDS.LOW_MV) {
      anomalies.push({
        id: makeAnomalyId(sensorId, point.timestamp, "battery_low"),
        sensorId,
        timestamp: point.timestamp,
        type: "battery_low",
        value: point.battery,
        threshold: BATTERY_THRESHOLDS.LOW_MV,
        field: "battery",
      });
    }

    // Humidité hors plage
    if (
      point.humidity < VALID_RANGES.humidity.min ||
      point.humidity > VALID_RANGES.humidity.max
    ) {
      anomalies.push({
        id: makeAnomalyId(sensorId, point.timestamp, "humidity_out_of_range"),
        sensorId,
        timestamp: point.timestamp,
        type: "humidity_out_of_range",
        value: point.humidity,
        threshold: point.humidity < VALID_RANGES.humidity.min
          ? VALID_RANGES.humidity.min
          : VALID_RANGES.humidity.max,
        field: "humidity",
      });
    }

    // Température air hors plage
    if (
      point.tAir < VALID_RANGES.tair.min ||
      point.tAir > VALID_RANGES.tair.max
    ) {
      anomalies.push({
        id: makeAnomalyId(sensorId, point.timestamp, "temp_out_of_range"),
        sensorId,
        timestamp: point.timestamp,
        type: "temp_out_of_range",
        value: point.tAir,
        threshold: point.tAir < VALID_RANGES.tair.min
          ? VALID_RANGES.tair.min
          : VALID_RANGES.tair.max,
        field: "tAir",
      });
    }
  }

  return anomalies;
}

/**
 * Détecte toutes les anomalies (thermiques + environnementales) pour un capteur.
 * Point d'entrée principal appelé par les adaptateurs ou les routes API.
 *
 * @param thermalData       Points thermiques
 * @param environmentalData Points environnementaux
 * @param sensorId          Identifiant du capteur
 * @returns                 Liste consolidée de toutes les anomalies
 */
export function detectAllAnomalies(
  thermalData: ThermalPoint[],
  environmentalData: EnvironmentalPoint[],
  sensorId: string
): Anomaly[] {
  return [
    ...detectThermalAnomalies(thermalData, sensorId),
    ...detectEnvironmentalAnomalies(environmentalData, sensorId),
  ];
}

/**
 * Construit un Set des jours (format "YYYY-MM-DD") contenant au moins une anomalie.
 * Utilisé par statistics.service pour marquer les jours dans la vue mensuelle.
 */
export function buildAnomalousDaysSet(anomalies: Anomaly[]): Set<string> {
  const days = new Set<string>();
  for (const a of anomalies) {
    const day = a.timestamp.toISOString().slice(0, 10);
    days.add(day);
  }
  return days;
}

/**
 * Construit un Set des heures (0–23) contenant au moins une anomalie.
 * Utilisé par statistics.service pour marquer les heures dans la vue journalière.
 */
export function buildAnomalousHoursSet(anomalies: Anomaly[]): Set<number> {
  const hours = new Set<number>();
  for (const a of anomalies) {
    hours.add(a.timestamp.getHours());
  }
  return hours;
}
