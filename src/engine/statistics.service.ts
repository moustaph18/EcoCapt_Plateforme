/**
 * statistics.service.ts — Moteur de calcul statistique universel
 *
 * Calcule les agrégats temporels (journaliers) à partir du format commun
 * SensorReading[]. Fonctionne pour n'importe quel type de capteur.
 *
 * Principe :
 *   - Reçoit SensorReading[] (format commun produit par tout adaptateur)
 *   - Groupe les mesures par date (YYYY-MM-DD) puis par type de grandeur
 *   - Calcule avg/min/max pour chaque (date × type)
 *   - Retourne GenericDailyStats[] consommable par le dashboard générique
 *     et convertible en DailyStats[] par les adaptateurs à dashboard dédié
 *
 * BACKEND UNIQUEMENT — ne jamais importer dans un composant React.
 */

import { DateTime } from "luxon";
import type { SensorReading } from "@/models/SensorReading";
import type { GenericDailyStats, GenericHourlyStats, Stats } from "@/types/statistics";
import { calculateStats } from "./calculations.service";

// ─── Fonction principale (universelle) ───────────────────────────────────────

/**
 * Calcule les statistiques journalières pour n'importe quel type de capteur.
 *
 * Pour chaque jour présent dans les readings, produit un GenericDailyStats
 * contenant les statistiques avg/min/max de chaque grandeur (type).
 *
 * Exemple pour un capteur qualité d'air :
 *   { date: "2026-06-17", byType: { pm1: {…}, pm2_5: {…}, temp: {…} }, … }
 *
 * Exemple pour TreeTalker :
 *   { date: "2025-01-01", byType: { sapFlow: {…}, tref0: {…}, tAir: {…} }, … }
 *
 * @param readings  Mesures au format commun (produites par un adaptateur)
 * @returns         Statistiques journalières triées par date croissante
 */
export function computeDailyStats(readings: SensorReading[]): GenericDailyStats[] {
  // ── 1. Grouper les readings par date ───────────────────────────────────────
  const byDate = new Map<string, SensorReading[]>();

  for (const r of readings) {
    const day = DateTime.fromJSDate(new Date(r.timestamp)).toFormat("yyyy-MM-dd");
    if (!byDate.has(day)) byDate.set(day, []);
    byDate.get(day)!.push(r);
  }

  // ── 2. Calculer les stats pour chaque jour ─────────────────────────────────
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dayReadings]): GenericDailyStats => {
      // Regrouper les valeurs par type de grandeur
      const valuesByType = new Map<string, number[]>();
      for (const r of dayReadings) {
        if (!valuesByType.has(r.type)) valuesByType.set(r.type, []);
        valuesByType.get(r.type)!.push(r.value);
      }

      // Calculer avg/min/max pour chaque type
      const byType: Record<string, Stats> = {};
      valuesByType.forEach((values, type) => {
        byType[type] = calculateStats(values);
      });

      // Une anomalie existe si au moins un reading du jour a quality === "error"
      const hasAnomaly = dayReadings.some((r) => r.quality === "error");

      return {
        date,
        byType,
        hasAnomaly,
        dataPointCount: dayReadings.length,
      };
    });
}

// ─── Statistiques horaires (capteurs haute fréquence) ────────────────────────

/**
 * Calcule les statistiques horaires pour n'importe quel type de capteur.
 *
 * Pour chaque heure présente dans les readings, produit un GenericHourlyStats
 * contenant les statistiques avg/min/max de chaque grandeur (type).
 * Utile pour les graphiques intra-journaliers à haute fréquence (ex : 10 s).
 *
 * Exemple pour un capteur qualité d'air :
 *   { date: "2026-06-17", hour: 10, byType: { pm1: {…}, pm2_5: {…} }, … }
 *
 * @param readings  Mesures au format commun (produites par un adaptateur)
 * @returns         Statistiques horaires triées par date+heure croissante
 */
export function computeHourlyStats(readings: SensorReading[]): GenericHourlyStats[] {
  // Grouper les readings par clé "YYYY-MM-DD_HH" (zéro-padé pour tri lexicographique)
  const byDateHour = new Map<string, SensorReading[]>();

  for (const r of readings) {
    const dt  = DateTime.fromJSDate(new Date(r.timestamp));
    const key = `${dt.toFormat("yyyy-MM-dd")}_${String(dt.hour).padStart(2, "0")}`;
    if (!byDateHour.has(key)) byDateHour.set(key, []);
    byDateHour.get(key)!.push(r);
  }

  return Array.from(byDateHour.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, hourReadings]): GenericHourlyStats => {
      const [date, hourStr] = key.split("_");
      const hour = parseInt(hourStr, 10);

      // Regrouper les valeurs par type de grandeur
      const valuesByType = new Map<string, number[]>();
      for (const r of hourReadings) {
        if (!valuesByType.has(r.type)) valuesByType.set(r.type, []);
        valuesByType.get(r.type)!.push(r.value);
      }

      // Calculer avg/min/max pour chaque type
      const byType: Record<string, Stats> = {};
      valuesByType.forEach((values, type) => {
        byType[type] = calculateStats(values);
      });

      return {
        date,
        hour,
        byType,
        hasAnomaly:     hourReadings.some((r) => r.quality === "error"),
        dataPointCount: hourReadings.length,
      };
    });
}

// ─── Utilitaires pour le dashboard générique ─────────────────────────────────

/**
 * Retourne tous les types de grandeurs présents dans les statistiques journalières.
 * Utilisé par le dashboard générique pour construire la liste des graphiques.
 *
 * @param dailyStats  Statistiques journalières produites par computeDailyStats
 * @returns           Tableau des types uniques (ex: ["pm1", "pm2_5", "temp"])
 */
export function extractMeasurementTypes(dailyStats: GenericDailyStats[]): string[] {
  const types = new Set<string>();
  for (const day of dailyStats) {
    Object.keys(day.byType).forEach((t) => types.add(t));
  }
  return Array.from(types);
}

/**
 * Construit une série temporelle (date → valeur) pour un type de grandeur donné.
 * Utilisé par le dashboard générique pour tracer une courbe Chart.js.
 *
 * @param dailyStats  Statistiques journalières
 * @param type        Type de grandeur (ex: "pm2_5", "temperature")
 * @returns           Tableau de points { timestamp, value } triés par date
 */
export function toTimeSeries(
  dailyStats: GenericDailyStats[],
  type: string
): { timestamp: Date; value: number | null }[] {
  return dailyStats.map((day) => ({
    timestamp: DateTime.fromFormat(day.date, "yyyy-MM-dd").toJSDate(),
    value: day.byType[type]?.avg ?? null,
  }));
}
