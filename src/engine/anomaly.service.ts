/**
 * anomaly.service.ts — Détection d'anomalies universelle
 *
 * Analyse les SensorReading[] et identifie les mesures anormales en se basant
 * sur le champ `quality` positionné par chaque adaptateur lors du parsing.
 *
 * Principe :
 *   - quality === "error"    → anomalie franche (valeur hors plage critique)
 *   - quality === "degraded" → avertissement (valeur dans une zone limite)
 *   - quality === "good"     → mesure normale, ignorée
 *
 * Chaque adaptateur est responsable de positionner `quality` correctement
 * lors de la conversion en SensorReading[]. Le moteur ne connaît pas les
 * seuils propres à chaque capteur — c'est la responsabilité de l'adaptateur.
 *
 * BACKEND UNIQUEMENT — ne jamais importer dans un composant React.
 */

import type { SensorReading } from "@/models/SensorReading";
import type { Anomaly, AnomalyType } from "@/types/statistics";

// ─── Correspondance type de grandeur → AnomalyType ───────────────────────────

/**
 * Dérive le type d'anomalie depuis le champ `type` d'un SensorReading et
 * son niveau de qualité.
 *
 * TreeTalker : "battery" → battery_critical / battery_low selon la qualité
 * TreeTalker : "tref0", "tAir" → temp_out_of_range
 * Qualité d'air : "pm1", "pm2_5" → value_out_of_range (générique)
 * Autres : value_out_of_range
 */
function deriveAnomalyType(
  readingType: string,
  quality: "error" | "degraded"
): AnomalyType {
  if (readingType === "battery") {
    return quality === "error" ? "battery_critical" : "battery_low";
  }
  if (
    readingType === "humidity" ||
    readingType === "hum"
  ) {
    return "humidity_out_of_range";
  }
  if (
    readingType === "tref0"    ||
    readingType === "tref1"    ||
    readingType === "theat0"   ||
    readingType === "tAir"     ||
    readingType === "temperature"
  ) {
    return "temp_out_of_range";
  }
  // Catch-all pour tout autre type de capteur (qualité d'air, etc.)
  return "value_out_of_range";
}

// ─── Fonction principale ──────────────────────────────────────────────────────

/**
 * Détecte toutes les anomalies dans un tableau de SensorReading.
 *
 * Retourne une Anomaly pour chaque reading dont la qualité est "error" ou
 * "degraded". Les readings "good" sont ignorés.
 *
 * @param readings  Mesures au format commun (issues d'un adaptateur)
 * @param sensorId  Identifiant physique du capteur (pour les IDs d'anomalie)
 * @returns         Liste des anomalies détectées, triées par date décroissante
 */
export function detectAnomalies(
  readings: SensorReading[],
  sensorId: string
): Anomaly[] {
  const anomalies: Anomaly[] = [];

  for (const r of readings) {
    if (r.quality !== "error" && r.quality !== "degraded") continue;

    anomalies.push({
      id:        `${sensorId}_${new Date(r.timestamp).getTime()}_${r.type}`,
      sensorId,
      timestamp: new Date(r.timestamp),
      type:      deriveAnomalyType(r.type, r.quality),
      value:     r.value,
      threshold: 0, // Le seuil exact n'est pas retourné par SensorReading
      field:     r.type,
    });
  }

  // Tri par date décroissante (anomalie la plus récente en premier)
  return anomalies.sort(
    (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
  );
}

// ─── Utilitaires ─────────────────────────────────────────────────────────────

/**
 * Construit un Set des dates (format "YYYY-MM-DD") contenant au moins une anomalie.
 * Utilisé pour marquer les jours dans la vue mensuelle (dashboard générique).
 */
export function buildAnomalousDaysSet(anomalies: Anomaly[]): Set<string> {
  const days = new Set<string>();
  for (const a of anomalies) {
    days.add(a.timestamp.toISOString().slice(0, 10));
  }
  return days;
}
