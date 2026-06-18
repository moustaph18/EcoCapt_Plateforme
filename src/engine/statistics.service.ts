/**
 * statistics.service.ts — Moteur de calcul statistique
 *
 * Calcule les agrégats temporels (mensuel, journalier, horaire) à partir
 * des données brutes TreeTalker parsées.
 *
 * Migré depuis lib/sensor-statistics.ts de la référence TreeTalker.
 * La logique de calcul est inchangée ; seuls les imports ont été mis à jour
 * pour correspondre à l'architecture ECOCAPT.
 *
 * BACKEND UNIQUEMENT — ne jamais importer dans un composant React.
 */

import { DateTime } from "luxon";
import type { ThermalPoint, EnvironmentalPoint } from "@/types/sensor";
import type {
  Stats,
  DailyStats,
  HourlyStats,
  MonthlyDataPoint,
} from "@/types/statistics";
import {
  calculateStats,
  extractValidValues,
} from "./calculations.service";

// ─── Vue mensuelle ────────────────────────────────────────────────────────────

/**
 * Calcule les statistiques journalières pour une vue mensuelle.
 * Regroupe les données par jour et calcule avg/min/max pour chaque grandeur.
 *
 * @param thermalData      Points thermiques du mois (Type 4 + Type 5)
 * @param environmentalData Points environnementaux du mois (Type 8)
 * @param sapFlowByDay     Map jour → flux de sève journalier (cm³/cm²/h)
 * @param anomalousDays    Set des jours contenant au moins une anomalie
 */
export function computeDailyStats(
  thermalData: ThermalPoint[],
  environmentalData: EnvironmentalPoint[],
  sapFlowByDay: Map<string, number>,
  anomalousDays: Set<string>
): DailyStats[] {
  // Regrouper les données thermiques par jour
  const thermalByDay = new Map<string, ThermalPoint[]>();
  for (const point of thermalData) {
    const day = DateTime.fromJSDate(point.timestamp).toFormat("yyyy-MM-dd");
    const existing = thermalByDay.get(day) ?? [];
    existing.push(point);
    thermalByDay.set(day, existing);
  }

  // Regrouper les données environnementales par jour
  const envByDay = new Map<string, EnvironmentalPoint[]>();
  for (const point of environmentalData) {
    const day = DateTime.fromJSDate(point.timestamp).toFormat("yyyy-MM-dd");
    const existing = envByDay.get(day) ?? [];
    existing.push(point);
    envByDay.set(day, existing);
  }

  // Fusionner tous les jours connus
  const allDays = new Set([
    ...thermalByDay.keys(),
    ...envByDay.keys(),
    ...sapFlowByDay.keys(),
  ]);

  return Array.from(allDays)
    .sort()
    .map((day): DailyStats => {
      const thermals = thermalByDay.get(day) ?? [];
      const envs = envByDay.get(day) ?? [];
      const sapFlowValue = sapFlowByDay.get(day) ?? null;

      return {
        date: day,
        sapFlow: sapFlowValue !== null
          ? { avg: sapFlowValue, min: sapFlowValue, max: sapFlowValue }
          : { avg: null, min: null, max: null },
        tref0:    calculateStats(extractValidValues(thermals, p => p.tref0)),
        theat0:   calculateStats(extractValidValues(thermals, p => p.theat0)),
        tref1:    calculateStats(extractValidValues(thermals, p => p.tref1)),
        tAir:     calculateStats(extractValidValues(envs, p => p.tAir)),
        humidity: calculateStats(extractValidValues(envs, p => p.humidity)),
        battery:  calculateStats(extractValidValues(envs, p => p.battery)),
        hasAnomaly: anomalousDays.has(day),
        dataPointCount: thermals.length,
      };
    });
}

// ─── Vue journalière ──────────────────────────────────────────────────────────

/**
 * Calcule les statistiques horaires pour une vue journalière.
 * Regroupe les cycles de mesure par heure (0–23).
 *
 * @param thermalData    Points thermiques du jour
 * @param sapFlowByHour  Map heure → flux de sève horaire
 * @param anomalousHours Set des heures contenant au moins une anomalie
 */
export function computeHourlyStats(
  thermalData: ThermalPoint[],
  sapFlowByHour: Map<number, number>,
  anomalousHours: Set<number>
): HourlyStats[] {
  // Regrouper les données thermiques par heure
  const thermalByHour = new Map<number, ThermalPoint[]>();
  for (const point of thermalData) {
    const hour = DateTime.fromJSDate(point.timestamp).hour;
    const existing = thermalByHour.get(hour) ?? [];
    existing.push(point);
    thermalByHour.set(hour, existing);
  }

  const allHours = new Set([
    ...thermalByHour.keys(),
    ...sapFlowByHour.keys(),
  ]);

  return Array.from(allHours)
    .sort((a, b) => a - b)
    .map((hour): HourlyStats => {
      const thermals = thermalByHour.get(hour) ?? [];
      const sapFlowValue = sapFlowByHour.get(hour) ?? null;

      return {
        hour,
        sapFlow: sapFlowValue !== null
          ? { avg: sapFlowValue, min: sapFlowValue, max: sapFlowValue }
          : { avg: null, min: null, max: null },
        tref0:  calculateStats(extractValidValues(thermals, p => p.tref0)),
        theat0: calculateStats(extractValidValues(thermals, p => p.theat0)),
        tref1:  calculateStats(extractValidValues(thermals, p => p.tref1)),
        hasAnomaly: anomalousHours.has(hour),
        dataPointCount: thermals.length,
      };
    });
}

// ─── Séries pour graphiques ───────────────────────────────────────────────────

/**
 * Transforme des statistiques journalières en série temporelle pour un graphique.
 * Extrait une seule grandeur (via getter) depuis chaque DailyStats.
 *
 * @param dailyStats Liste des statistiques journalières
 * @param getter     Fonction qui extrait la valeur souhaitée depuis un DailyStats
 * @returns          Série de points { timestamp, value } pour Chart.js
 */
export function toMonthlyDataPoints(
  dailyStats: DailyStats[],
  getter: (stats: DailyStats) => Stats
): MonthlyDataPoint[] {
  return dailyStats.map((day) => ({
    timestamp: DateTime.fromFormat(day.date, "yyyy-MM-dd").toJSDate(),
    value: getter(day).avg,
  }));
}

/**
 * Calcule les statistiques globales (avg/min/max sur tout le mois)
 * depuis une liste de DailyStats pour une grandeur donnée.
 *
 * @param dailyStats Liste des statistiques journalières
 * @param getter     Fonction qui extrait la Stats de la grandeur souhaitée
 */
export function computeMonthlyOverview(
  dailyStats: DailyStats[],
  getter: (stats: DailyStats) => Stats
): Stats {
  const averages = dailyStats
    .map(d => getter(d).avg)
    .filter((v): v is number => v !== null);
  const mins = dailyStats
    .map(d => getter(d).min)
    .filter((v): v is number => v !== null);
  const maxs = dailyStats
    .map(d => getter(d).max)
    .filter((v): v is number => v !== null);

  if (averages.length === 0) return { avg: null, min: null, max: null };

  return {
    avg: averages.reduce((a, b) => a + b, 0) / averages.length,
    min: Math.min(...mins),
    max: Math.max(...maxs),
  };
}
