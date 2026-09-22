/**
 * TreeTalkerAdapter.ts — Adaptateur ECOCAPT pour capteurs TreeTalker
 *
 * Orchestre le pipeline complet pour un capteur TreeTalker :
 *   1. fetchSource    → récupère le fichier TXT brut (local ou distant)
 *   2. parser.ts      → extrait ThermalPoint[] et EnvironmentalPoint[]
 *   3. calculator.ts  → calcule le flux de sève (méthode HRM)
 *   4. → SensorReading[] (format commun ECOCAPT)
 *
 * Grandeurs produites dans SensorReading[] :
 *   Depuis les données thermiques (Type 4 et 5) :
 *     "tref0"   — température référence aval (°C)
 *     "theat0"  — température sonde chauffe (°C)
 *     "tref1"   — température référence amont (°C)
 *     "sapFlow" — flux de sève HRM (cm³/cm²/h)
 *
 *   Depuis les données environnementales (Type 8) :
 *     "tAir"      — température de l'air (°C)
 *     "humidity"  — humidité relative (%)
 *     "battery"   — tension batterie (mV)
 *     "stability" — indice de stabilité (sans unité)
 *     "growth"    — indice de croissance (sans unité)
 *
 * Configuration capteur (sensor.params, JSON en base) :
 *   localFilePath      — chemin absolu du fichier TXT local (obligatoire si pas d'URL)
 *   method             — "HRM" (seule méthode implémentée pour l'instant)
 *   thermalDiffusivity — diffusivité thermique (m²/s), défaut : 2.5×10⁻⁷
 *   probeDistance      — distance sonde-chauffe/référence (m), défaut : 0.005
 *
 * BACKEND UNIQUEMENT — ce fichier est importé uniquement côté serveur.
 */

import type { ISensorAdapter, SensorTypeConfig } from "@/adapters/ISensorAdapter";
import type { AdapterResult, DateRange } from "@/models/AdapterResult";
import type { SensorReading } from "@/models/SensorReading";
import type { SensorInfo, ThermalPoint, EnvironmentalPoint } from "@/types/sensor";
import { fetchSource } from "@/adapters/_shared/fetchSource";
import { parseTreeTalkerContent } from "./parser";
import { calculateSapFlow } from "./calculator";
import { computeDailyStats } from "@/engine/statistics.service";
import type { GenericDailyStats, DailyStats, Stats } from "@/types/statistics";
import { VALID_RANGES, BATTERY_THRESHOLDS } from "@/lib/constants";
import { logger } from "@/lib/logger";

// ─── Configuration du type TreeTalker ──────────────────────────────────────────

/**
 * Déclaration du type TreeTalker : formulaire d'ajout + type de dashboard.
 * Lue par l'UI pour afficher les bons champs lors de l'ajout d'un capteur.
 */
const TREETALKER_CONFIG: SensorTypeConfig = {
  displayName: "TreeTalker",
  description: "Capteur flux de sève multi-sonde par impulsion de chaleur (méthode HRM).",
  dashboardType: "dedicated",
  fields: [],
  // localFilePath est un champ commun à tous les capteurs — géré dans AddSensorModal,
  // stocké dans params.localFilePath, lu par fetchSource via sensor.params.localFilePath.
};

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
    end: new Date(Math.max(...times)),
  };
}

/**
 * Filtre un tableau de points par plage de dates.
 * Les bornes sont inclusives.
 */
function filterByDate<T extends { timestamp: Date }>(
  data: T[],
  startDate?: Date,
  endDate?: Date
): T[] {
  if (!startDate && !endDate) return data;
  return data.filter(({ timestamp }) => {
    const t = timestamp.getTime();
    if (startDate && t < startDate.getTime()) return false;
    if (endDate && t > endDate.getTime()) return false;
    return true;
  });
}

/**
 * Détermine la qualité d'une mesure en la comparant aux plages valides.
 * Utilisé pour renseigner SensorReading.quality.
 */
function getQuality(
  value: number,
  measureType: string
): "good" | "degraded" | "error" {
  switch (measureType) {
    case "tref0":
    case "tref1":
      if (
        value < VALID_RANGES.tref.min ||
        value > VALID_RANGES.tref.max
      ) return "error";
      return "good";

    case "theat0":
      if (
        value < VALID_RANGES.theat.min ||
        value > VALID_RANGES.theat.max
      ) return "error";
      return "good";

    case "tAir":
      if (
        value < VALID_RANGES.tair.min ||
        value > VALID_RANGES.tair.max
      ) return "error";
      return "good";

    case "humidity":
      if (
        value < VALID_RANGES.humidity.min ||
        value > VALID_RANGES.humidity.max
      ) return "error";
      return "good";

    case "battery":
      if (value < BATTERY_THRESHOLDS.CRITICAL_MV) return "error";
      if (value < BATTERY_THRESHOLDS.LOW_MV) return "degraded";
      return "good";

    default:
      return "good";
  }
}

// ─── Conversion ThermalPoint → SensorReading[] ────────────────────────────────

/**
 * Convertit un tableau de ThermalPoint en SensorReading[].
 * Pour chaque point thermique, produit 3 ou 4 SensorReading :
 *   tref0, theat0, tref1 (toujours) + sapFlow (si calculable).
 */
function thermalToReadings(
  thermalData: ThermalPoint[],
  sensorId: string
): SensorReading[] {
  const readings: SensorReading[] = [];

  for (const point of thermalData) {
    const baseMeta = {
      measureType: point.measureType,
      cycleIndex: point.cycleIndex,
    };

    // Sonde de référence aval (aval = downstream, sens du flux)
    readings.push({
      sensorId,
      timestamp: point.timestamp,
      type: "tref0",
      value: point.tref0,
      unit: "°C",
      quality: getQuality(point.tref0, "tref0"),
      metadata: baseMeta,
    });

    // Sonde de chauffe
    readings.push({
      sensorId,
      timestamp: point.timestamp,
      type: "theat0",
      value: point.theat0,
      unit: "°C",
      quality: getQuality(point.theat0, "theat0"),
      metadata: baseMeta,
    });

    // Sonde de référence amont (amont = upstream, contre le flux)
    readings.push({
      sensorId,
      timestamp: point.timestamp,
      type: "tref1",
      value: point.tref1,
      unit: "°C",
      quality: getQuality(point.tref1, "tref1"),
      metadata: baseMeta,
    });

    // Flux de sève calculé par formule empirique
    const sapFlow = calculateSapFlow(point);
    if (sapFlow !== null) {
      readings.push({
        sensorId,
        timestamp: point.timestamp,
        type: "sapFlow",
        value: sapFlow,
        unit: "cm³/cm²/h",
        quality: "good",
        metadata: { ...baseMeta, method: "empirique" },
      });
    }
  }

  return readings;
}

// ─── Conversion EnvironmentalPoint → SensorReading[] ─────────────────────────

/**
 * Convertit un tableau d'EnvironmentalPoint en SensorReading[].
 * Pour chaque point environnemental, produit 3 à 5 SensorReading :
 *   tAir, humidity, battery (toujours) + stability, growth (si présents).
 */
function environmentalToReadings(
  environmentalData: EnvironmentalPoint[],
  sensorId: string
): SensorReading[] {
  const readings: SensorReading[] = [];

  for (const point of environmentalData) {
    readings.push({
      sensorId,
      timestamp: point.timestamp,
      type: "tAir",
      value: point.tAir,
      unit: "°C",
      quality: getQuality(point.tAir, "tAir"),
    });

    readings.push({
      sensorId,
      timestamp: point.timestamp,
      type: "humidity",
      value: point.humidity,
      unit: "%",
      quality: getQuality(point.humidity, "humidity"),
    });

    readings.push({
      sensorId,
      timestamp: point.timestamp,
      type: "battery",
      value: point.battery,
      unit: "mV",
      quality: getQuality(point.battery, "battery"),
    });

    if (point.growth !== undefined) {
      readings.push({
        sensorId,
        timestamp: point.timestamp,
        type: "growth",
        value: point.growth,
        unit: "",
        quality: "good",
      });
    }
  }

  return readings;
}

// ─── Conversion GenericDailyStats → DailyStats (format dashboard dédié) ──────

/**
 * Convertit la sortie universelle du moteur vers le format DailyStats attendu
 * par le hook useSensorDetail et les composants du dashboard TreeTalker.
 *
 * Le moteur produit byType["sapFlow"], byType["tref0"], etc.
 * Le dashboard attend des champs nommés directement (sapFlow, tref0, etc.).
 * Cette conversion est spécifique à TreeTalker — elle reste dans l'adaptateur.
 */
function toTreeTalkerDailyStats(generic: GenericDailyStats[]): DailyStats[] {
  const empty: Stats = { avg: null, min: null, max: null };
  return generic.map((g): DailyStats => ({
    date:           g.date,
    sapFlow:        g.byType["sapFlow"]  ?? empty,
    tref0:          g.byType["tref0"]    ?? empty,
    theat0:         g.byType["theat0"]   ?? empty,
    tref1:          g.byType["tref1"]    ?? empty,
    tAir:           g.byType["tAir"]     ?? empty,
    humidity:       g.byType["humidity"] ?? empty,
    battery:        g.byType["battery"]  ?? empty,
    hasAnomaly:     g.hasAnomaly,
    dataPointCount: g.dataPointCount,
  }));
}

// ─── Adaptateur principal ──────────────────────────────────────────────────────

/**
 * Adaptateur ECOCAPT pour les capteurs TreeTalker.
 *
 * Implémente ISensorAdapter : reçoit les informations d'un capteur individuel
 * et retourne ses données au format commun (SensorReading[]).
 *
 * Usage : enregistré une seule fois dans src/adapters/index.ts.
 * Toutes les instances TreeTalker (peu importe combien) partagent cet adaptateur.
 */
export class TreeTalkerAdapter implements ISensorAdapter {
  /** Correspond à la valeur attendue dans la colonne sensor_type en base. */
  readonly sensorType = "treetalker";

  /** Configuration décrivant le formulaire d'ajout et le type de dashboard. */
  readonly config: SensorTypeConfig = TREETALKER_CONFIG;

  /**
   * Pipeline principal : récupère les données brutes du capteur et les
   * transforme en SensorReading[] (format commun ECOCAPT).
   *
   * @param sensor    Fiche du capteur (dataUrl, params avec localFilePath, etc.)
   * @param startDate Début de la plage souhaitée (optionnel)
   * @param endDate   Fin de la plage souhaitée (optionnel)
   * @returns         AdapterResult avec readings[] et summary
   */
  async fetchAndParse(
    sensor: SensorInfo,
    startDate?: Date,
    endDate?: Date
  ): Promise<AdapterResult> {
    logger.info(
      `[TreeTalker][${sensor.sensorId}] Début fetchAndParse`,
      { startDate, endDate }
    );

    // ── 1. Récupérer le contenu brut ─────────────────────────────────────────
    const localFilePath =
      typeof sensor.params.localFilePath === "string"
        ? sensor.params.localFilePath
        : undefined;

    const rawContent = await fetchSource(sensor.dataUrl, localFilePath);

    // ── 2. Parser le contenu ─────────────────────────────────────────────────
    const { thermalData: allThermal, environmentalData: allEnvironmental } =
      parseTreeTalkerContent(rawContent, sensor.sensorId);

    logger.info(
      `[TreeTalker][${sensor.sensorId}] ` +
      `${allThermal.length} points thermiques, ` +
      `${allEnvironmental.length} points environnementaux (total avant filtrage)`
    );

    // ── 3. Plage de dates globale (avant filtrage) ───────────────────────────
    const allTimestamps = [
      ...allThermal.map((p) => p.timestamp),
      ...allEnvironmental.map((p) => p.timestamp),
    ];
    const globalRange = computeDateRange(allTimestamps) ?? {
      start: new Date(0),
      end: new Date(),
    };

    // ── 4. Filtrer par plage de dates ────────────────────────────────────────
    const thermalData = filterByDate(allThermal, startDate, endDate);
    const environmentalData = filterByDate(allEnvironmental, startDate, endDate);

    logger.info(
      `[TreeTalker][${sensor.sensorId}] ` +
      `Après filtrage : ${thermalData.length} thermiques, ` +
      `${environmentalData.length} environnementaux`
    );

    // ── 5. Plage de dates après filtrage ─────────────────────────────────────
    const filteredTimestamps = [
      ...thermalData.map((p) => p.timestamp),
      ...environmentalData.map((p) => p.timestamp),
    ];
    const filteredRange = computeDateRange(filteredTimestamps) ?? globalRange;

    // ── 6. Convertir en SensorReading[] (format commun) ─────────────────────
    const readings: SensorReading[] = [
      ...thermalToReadings(thermalData, sensor.sensorId),
      ...environmentalToReadings(environmentalData, sensor.sensorId),
    ];

    logger.info(
      `[TreeTalker][${sensor.sensorId}] ` +
      `${readings.length} SensorReading produits`
    );

    // ── 7. Construire rawData pour le dashboard dédié ────────────────────────
    // Enrichit chaque ThermalPoint avec le sapFlow pré-calculé pour éviter
    // de re-calculer la formule empirique côté client (frontend).
    const thermalWithSapFlow = thermalData.map((p) => ({
      ...p,
      sapFlow: calculateSapFlow(p) ?? undefined,
    }));

    // Statistiques journalières — calculées par le moteur universel sur SensorReading[],
    // puis converties vers DailyStats[] pour le dashboard dédié TreeTalker.
    const dailyStats = toTreeTalkerDailyStats(computeDailyStats(readings));

    return {
      readings,
      summary: {
        totalReadings: readings.length,
        globalDateRange: globalRange,
        filteredDateRange: filteredRange,
        meta: {
          method: "empirique",
          thermalCount: thermalData.length,
          environmentalCount: environmentalData.length,
        },
      },
      rawData: {
        /** Points thermiques enrichis (tref0, theat0, tref1 en °C + sapFlow calculé) */
        thermal: thermalWithSapFlow,
        /** Points environnementaux (tAir, humidity, battery) */
        environmental: environmentalData,
        /** Statistiques journalières pré-calculées côté serveur */
        dailyStats,
      },
    };
  }
}
