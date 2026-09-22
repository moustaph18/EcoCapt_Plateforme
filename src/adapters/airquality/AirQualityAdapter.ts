/**
 * AirQualityAdapter.ts — Adaptateur ECOCAPT pour capteurs qualité d'air (ChirpStack)
 *
 * Orchestre le pipeline complet pour un capteur qualité d'air :
 *   1. fetchSource       → récupère le fichier JSON (URL distante ou fichier local)
 *   2. parser.ts         → extrait history[] et produit SensorReading[] avec qualité WHO
 *   3. engine            → calcule les statistiques journalières et horaires
 *   4. anomaly.service   → détecte les mesures hors seuil
 *
 * Grandeurs produites dans SensorReading[] :
 *   "pm1"         — particules fines PM1 (µg/m³)
 *   "pm2_5"       — particules fines PM2.5 (µg/m³)
 *   "pm10"        — particules fines PM10 (µg/m³)
 *   "temperature" — température ambiante (°C)
 *   "humidity"    — humidité relative (%)
 *   "mqx1_rs"     — résistance capteur gaz MQ1 (Ω)
 *   "mqx2_rs"     — résistance capteur gaz MQ2 (Ω)
 *   "battery"     — tension batterie (V)
 *
 * Dashboard : "generic" avec DisplayConfig — le GenericDashboard utilise
 * la configuration fournie dans rawData.displayConfig pour organiser l'affichage
 * (headerMetrics, graphiques PM, bloc Particules fines, bloc MQ).
 *
 * rawData retourné :
 *   dailyStats    — GenericDailyStats[] (agrégats journaliers)
 *   hourlyStats   — GenericHourlyStats[] (agrégats horaires pour la vue 24h)
 *   latestByType  — dernière mesure par grandeur dans la période
 *   anomalies     — mesures hors seuil WHO 2021
 *   anomalyCount  — nombre total d'anomalies
 *   displayConfig — mise en page du GenericDashboard
 *
 * BACKEND UNIQUEMENT — ce fichier est importé uniquement côté serveur.
 */

import type { ISensorAdapter, SensorTypeConfig } from "@/adapters/ISensorAdapter";
import type { AdapterResult, DateRange } from "@/models/AdapterResult";
import type { SensorInfo } from "@/types/sensor";
import { fetchSource } from "@/adapters/_shared/fetchSource";
import { parseAirQualityContent } from "./parser";
import { computeDailyStats, computeHourlyStats } from "@/engine/statistics.service";
import { detectAnomalies } from "@/engine/anomaly.service";
import { logger } from "@/lib/logger";

// ─── Configuration du type qualité d'air ──────────────────────────────────────

/**
 * Déclaration du type "airquality" : formulaire d'ajout + type de dashboard.
 * Lue par l'UI pour afficher les bons champs lors de l'ajout d'un capteur.
 * localFilePath est un champ commun à tous les types — géré dans AddSensorModal.
 */
const AIRQUALITY_CONFIG: SensorTypeConfig = {
  displayName:   "Qualité d'air",
  description:   "Capteur qualité d'air ChirpStack — particules (PM1/PM2.5/PM10), CO, température, humidité.",
  dashboardType: "generic",
  fields:        [],
};

// ─── Configuration du layout GenericDashboard ─────────────────────────────────

/**
 * Mise en page du dashboard générique pour les capteurs qualité d'air.
 *
 * Envoyée au client dans rawData.displayConfig. Le GenericDashboard l'utilise
 * pour organiser l'affichage sans connaître le type de capteur (CLAUDE.md §8.4).
 *
 *   headerMetrics   → 4 indicateurs clés en haut (PM2.5, Temp, Hum, Batterie)
 *   primaryGroup    → bloc "Particules fines" (PM1, PM2.5, PM10 avec badges qualité)
 *   chartsToShow    → courbes horaires PM1, PM2.5, PM10 (une par ligne)
 *   additionalGroups→ bloc "Capteurs MQ" (résistances sans badge qualité)
 */
const AIRQUALITY_DISPLAY_CONFIG = {
  headerMetrics: {
    label: "Qualité de l'air",
    types: ["pm2_5", "temperature", "humidity", "battery"],
  },
  primaryGroup: {
    label: "Particules fines",
    types: ["pm1", "pm2_5", "pm10"],
  },
  chartsToShow: ["pm1", "pm2_5", "pm10"] as string[],
  additionalGroups: [
    {
      label:       "Capteurs MQ — Résistance gaz",
      types:       ["mqx1_rs", "mqx2_rs"] as string[],
      showQuality: false,
    },
  ],
} as const;

// ─── Types internes ────────────────────────────────────────────────────────────

/**
 * Dernière mesure connue pour une grandeur dans la période sélectionnée.
 * Stockée dans rawData.latestByType pour le bloc headerMetrics du dashboard.
 */
interface LatestReading {
  value:     number;
  unit:      string;
  quality:   "good" | "degraded" | "error";
  timestamp: Date;
}

// ─── Utilitaires internes ──────────────────────────────────────────────────────

/**
 * Calcule la plage min-max d'un tableau de dates.
 * Retourne null si le tableau est vide.
 */
function computeDateRange(timestamps: Date[]): DateRange | null {
  if (timestamps.length === 0) return null;
  const times = timestamps.map((d) => d.getTime());
  return {
    start: new Date(Math.min(...times)),
    end:   new Date(Math.max(...times)),
  };
}

/**
 * Extrait la dernière mesure par type de grandeur depuis readings[].
 *
 * readings[] est trié par horodatage croissant (garantie du parser).
 * On itère en sens inverse pour trouver la valeur la plus récente par type
 * sans trier à nouveau.
 *
 * @param readings  SensorReading[] filtrés par la plage de la période
 * @returns         Carte type → LatestReading
 */
function computeLatestByType(
  readings: Array<{
    type: string;
    value: number;
    unit: string;
    quality?: "good" | "degraded" | "error";
    timestamp: Date;
  }>
): Record<string, LatestReading> {
  const latest: Record<string, LatestReading> = {};

  for (let i = readings.length - 1; i >= 0; i--) {
    const r = readings[i];
    if (!latest[r.type]) {
      latest[r.type] = {
        value:     r.value,
        unit:      r.unit,
        quality:   r.quality ?? "good",
        timestamp: r.timestamp,
      };
    }
  }

  return latest;
}

// ─── Adaptateur principal ──────────────────────────────────────────────────────

/**
 * Adaptateur ECOCAPT pour les capteurs qualité d'air ChirpStack.
 *
 * Implémente ISensorAdapter : reçoit les informations d'un capteur individuel
 * et retourne ses données au format commun (SensorReading[]).
 *
 * Usage : enregistré une seule fois dans src/adapters/index.ts.
 * Tous les capteurs de type "airquality" partagent cet adaptateur.
 */
export class AirQualityAdapter implements ISensorAdapter {
  /** Correspond à la valeur attendue dans la colonne sensor_type en base. */
  readonly sensorType = "airquality";

  /** Configuration décrivant le formulaire d'ajout et le type de dashboard. */
  readonly config: SensorTypeConfig = AIRQUALITY_CONFIG;

  /**
   * Pipeline principal : récupère les données JSON du capteur et les transforme
   * en SensorReading[] (format commun ECOCAPT) via le moteur universel.
   *
   * @param sensor    Fiche du capteur (dataUrl, params.localFilePath, etc.)
   * @param startDate Début de la plage souhaitée (optionnel)
   * @param endDate   Fin de la plage souhaitée (optionnel)
   * @returns         AdapterResult complet avec dailyStats, hourlyStats,
   *                  latestByType, anomalies et displayConfig
   */
  async fetchAndParse(
    sensor: SensorInfo,
    startDate?: Date,
    endDate?: Date
  ): Promise<AdapterResult> {
    logger.info(
      `[AirQuality][${sensor.sensorId}] Début fetchAndParse`,
      { startDate, endDate }
    );

    // ── 1. Récupérer le contenu JSON brut ─────────────────────────────────────
    const localFilePath =
      typeof sensor.params.localFilePath === "string"
        ? sensor.params.localFilePath
        : undefined;

    const rawContent = await fetchSource(sensor.dataUrl, localFilePath);

    // ── 2. Parser → SensorReading[] (qualité positionnée selon seuils WHO) ────
    // Pas de filtrage date ici : la plage globale est calculée sur l'ensemble.
    const allReadings = parseAirQualityContent(rawContent, sensor.sensorId);

    logger.info(
      `[AirQuality][${sensor.sensorId}] ${allReadings.length} SensorReading total (avant filtrage)`
    );

    // ── 3. Plage de dates globale (avant filtrage) ─────────────────────────────
    const globalRange = computeDateRange(allReadings.map((r) => r.timestamp));

    // ── 4. Filtrer par plage de dates ──────────────────────────────────────────
    const readings = allReadings.filter((r) => {
      if (startDate && r.timestamp < startDate) return false;
      if (endDate   && r.timestamp > endDate)   return false;
      return true;
    });

    logger.info(
      `[AirQuality][${sensor.sensorId}] ${readings.length} SensorReading après filtrage`
    );

    // ── 5. Plage de dates après filtrage ───────────────────────────────────────
    const filteredRange = computeDateRange(readings.map((r) => r.timestamp));

    // ── 6. Statistiques journalières ───────────────────────────────────────────
    const dailyStats = computeDailyStats(readings);

    // ── 7. Statistiques horaires (vue intra-journalière) ──────────────────────
    const hourlyStats = computeHourlyStats(readings);

    logger.info(
      `[AirQuality][${sensor.sensorId}] ` +
      `${dailyStats.length} jour(s), ${hourlyStats.length} heure(s) de statistiques`
    );

    // ── 8. Dernière mesure par type dans la période ────────────────────────────
    const latestByType = computeLatestByType(readings);

    // ── 9. Anomalies (mesures hors seuil WHO 2021) ─────────────────────────────
    const anomalies = detectAnomalies(readings, sensor.sensorId);

    logger.info(
      `[AirQuality][${sensor.sensorId}] ${anomalies.length} anomalie(s) détectée(s)`
    );

    // Fallback si aucune donnée : plage vide centrée sur maintenant
    const emptyRange: DateRange = { start: new Date(), end: new Date() };

    return {
      readings,
      summary: {
        totalReadings:     readings.length,
        globalDateRange:   globalRange   ?? emptyRange,
        filteredDateRange: filteredRange ?? globalRange ?? emptyRange,
        meta: {
          sensorName:   sensor.name,
          location:     sensor.location,
          anomalyCount: anomalies.length,
        },
      },
      rawData: {
        /** Agrégats journaliers avg/min/max — vue mensuelle */
        dailyStats,
        /** Agrégats horaires avg/min/max — vue 24h avec navigation journalière */
        hourlyStats,
        /** Dernière mesure par grandeur dans la période (indicateurs en haut) */
        latestByType,
        /** Anomalies détectées (quality === "error" ou "degraded") */
        anomalies,
        /** Nombre total d'anomalies (badge sur l'onglet Anomalies) */
        anomalyCount: anomalies.length,
        /** Mise en page du GenericDashboard (sans connaissance du type côté UI) */
        displayConfig: AIRQUALITY_DISPLAY_CONFIG,
      },
    };
  }
}
