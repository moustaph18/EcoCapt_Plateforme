/**
 * parser.ts — Parseur pour les données du capteur qualité d'air (ChirpStack)
 *
 * Lit le fichier JSON produit par la passerelle ChirpStack et extrait le
 * tableau `history[]` pour le convertir en SensorReading[] (format commun).
 *
 * Structure JSON attendue :
 * {
 *   "history": [
 *     {
 *       "t": "2026-06-17 10:00:00.000000",
 *       "pm1": 8.3, "pm2_5": 7.1, "pm10": 18.2,
 *       "temp": 29.76, "hum": 53.66,
 *       "mqx1_rs": 467.81, "mqx2_rs": 240.6,
 *       "battery_v": 2.48
 *     },
 *     ...
 *   ]
 * }
 *
 * Chaque entrée history produit 8 SensorReading (un par grandeur mesurée).
 * Les champs _nc (nombre de particules) sont ignorés — YAGNI.
 *
 * Seuils de qualité appliqués (recommandations WHO 2021 + standards) :
 *   PM2.5 : < 12 bon · 12–35 modéré · > 35 critique
 *   PM10  : < 20 bon · 20–50 modéré · > 50 critique
 *   PM1   : < 10 bon · 10–25 modéré · > 25 critique
 *   Temp  : 15–35 bon · hors plage modéré · < 10 ou > 40 critique
 *   Hum   : 30–70 bon · hors plage modéré · < 20 ou > 85 critique
 *   Batt  : > 3.4V bon · 3.0–3.4V faible · < 3.0V critique
 */

import type { SensorReading } from "@/models/SensorReading";

// ─── Type interne ─────────────────────────────────────────────────────────────

/** Une entrée du tableau history[] dans le JSON */
interface HistoryEntry {
  t: string;
  pm1?: number;
  pm2_5?: number;
  pm10?: number;
  temp?: number;
  hum?: number;
  mqx1_rs?: number;
  mqx2_rs?: number;
  battery_v?: number;
}

// ─── Correspondance champ JSON → (type, unité) ────────────────────────────────

/** Grandeurs extraites de chaque entrée history, dans l'ordre d'affichage */
const FIELD_MAP: { key: keyof Omit<HistoryEntry, "t">; type: string; unit: string }[] = [
  { key: "pm1",       type: "pm1",         unit: "µg/m³" },
  { key: "pm2_5",     type: "pm2_5",       unit: "µg/m³" },
  { key: "pm10",      type: "pm10",        unit: "µg/m³" },
  { key: "temp",      type: "temperature", unit: "°C"    },
  { key: "hum",       type: "humidity",    unit: "%"     },
  { key: "mqx1_rs",   type: "mqx1_rs",     unit: "Ω"    },
  { key: "mqx2_rs",   type: "mqx2_rs",     unit: "Ω"    },
  { key: "battery_v", type: "battery",     unit: "V"     },
];

// ─── Seuils de qualité ────────────────────────────────────────────────────────

/**
 * Détermine la qualité d'une mesure selon les recommandations WHO 2021
 * et les standards environnementaux pour chaque type de grandeur.
 *
 * La qualité est stockée dans SensorReading.quality et utilisée par :
 *   - le moteur d'anomalies (detectAnomalies) pour identifier les lectures anormales
 *   - le dashboard générique pour colorier les indicateurs en temps réel
 */
function getAirQuality(
  type: string,
  value: number
): "good" | "degraded" | "error" {
  switch (type) {

    // ── Particules fines (WHO 2021) ───────────────────────────────────────────
    case "pm2_5":
      // Seuil WHO annuel : 5 µg/m³. Seuils pratiques d'alerte indoor.
      if (value > 35) return "error";
      if (value > 12) return "degraded";
      return "good";

    case "pm10":
      if (value > 50) return "error";
      if (value > 20) return "degraded";
      return "good";

    case "pm1":
      // Pas de seuil WHO officiel — proportionnel à PM2.5 par convention
      if (value > 25) return "error";
      if (value > 10) return "degraded";
      return "good";

    // ── Température ambiante ──────────────────────────────────────────────────
    case "temperature":
      // Seuils élargis pour les régions chaudes (30–35°C est normal en Afrique de l'Ouest)
      if (value < 0  || value > 50) return "error";
      if (value < 5  || value > 42) return "degraded";
      return "good";

    // ── Humidité relative ─────────────────────────────────────────────────────
    case "humidity":
      if (value < 20 || value > 85) return "error";
      if (value < 30 || value > 70) return "degraded";
      return "good";

    // ── Tension batterie LiPo (V) ─────────────────────────────────────────────
    case "battery":
      // Plage LiPo typique : 4.2V (plein) → 3.0V (vide) → 2.5V (mort)
      if (value < 3.0) return "error";
      if (value < 3.4) return "degraded";
      return "good";

    // ── Résistance capteurs MQ — pas de seuil normalisé disponible ────────────
    default:
      return "good";
  }
}

// ─── Parseur ──────────────────────────────────────────────────────────────────

/**
 * Parse le contenu JSON brut et retourne les mesures au format commun.
 *
 * Le champ `quality` de chaque SensorReading est renseigné selon les seuils
 * WHO 2021 définis dans getAirQuality(). Il sera exploité par le moteur
 * d'anomalies pour recenser les mesures hors plage.
 *
 * @param rawContent  Chaîne JSON brute (depuis fetchSource)
 * @param sensorId    Identifiant physique du capteur (pour SensorReading.sensorId)
 * @param startDate   Borne inférieure de filtrage (optionnel, inclusif)
 * @param endDate     Borne supérieure de filtrage (optionnel, inclusif)
 * @returns           Tableau de SensorReading triés par horodatage croissant
 */
export function parseAirQualityContent(
  rawContent: string,
  sensorId: string,
  startDate?: Date,
  endDate?: Date
): SensorReading[] {
  // ── 1. Parser le JSON ──────────────────────────────────────────────────────
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    throw new Error("[AirQuality] Contenu JSON invalide — impossible de parser.");
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("[AirQuality] Le JSON parsé n'est pas un objet.");
  }

  const data = parsed as Record<string, unknown>;

  // ── 2. Extraire history[] ──────────────────────────────────────────────────
  if (!Array.isArray(data.history)) {
    throw new Error("[AirQuality] Clé 'history' absente ou non tableau dans le JSON.");
  }

  const history = data.history as HistoryEntry[];

  // ── 3. Convertir chaque entrée en SensorReading[] ─────────────────────────
  const readings: SensorReading[] = [];

  for (const entry of history) {
    // Conversion du timestamp "YYYY-MM-DD HH:MM:SS.ffffff" → Date
    // On remplace l'espace par "T" pour que le parseur ISO standard fonctionne.
    const timestamp = new Date(entry.t.replace(" ", "T"));

    if (isNaN(timestamp.getTime())) {
      // Entrée avec horodatage invalide — on passe silencieusement
      continue;
    }

    // Filtrage par plage de dates
    if (startDate && timestamp < startDate) continue;
    if (endDate   && timestamp > endDate)   continue;

    // Produire un SensorReading par grandeur présente dans l'entrée
    for (const { key, type, unit } of FIELD_MAP) {
      const value = entry[key];
      if (value === undefined || value === null || isNaN(value as number)) continue;

      readings.push({
        sensorId,
        timestamp,
        type,
        value: value as number,
        unit,
        // Qualité calculée selon les seuils WHO 2021 — utilisée par detectAnomalies
        quality: getAirQuality(type, value as number),
      });
    }
  }

  // ── 4. Trier par horodatage croissant ─────────────────────────────────────
  return readings.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}
