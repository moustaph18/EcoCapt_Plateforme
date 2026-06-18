/**
 * SensorReading.ts — Format commun canonique d'une mesure
 *
 * C'est LE contrat central de la plateforme ECOCAPT.
 * Tout adaptateur produit des SensorReading.
 * Tout le reste (moteur, dashboard, cache, IA) ne connaît QUE ce format.
 *
 * Une mesure = un seul type de grandeur physique.
 * Un message capteur contenant N grandeurs produit N SensorReading distincts.
 * Exemple : un message ChirpStack avec pm1, pm2_5, temp → 3 SensorReading.
 */

export interface SensorReading {
  /** Identifiant du capteur physique (correspond à sensor_id en base) */
  sensorId: string;

  /** Horodatage de la mesure (UTC) */
  timestamp: Date;

  /**
   * Type de la grandeur mesurée.
   * Convention snake_case, propre à chaque adaptateur.
   * Exemples : "sapFlow", "pm2_5", "temperature", "humidity", "battery"
   */
  type: string;

  /** Valeur numérique de la mesure */
  value: number;

  /**
   * Unité de la valeur.
   * Exemples : "°C", "µg/m³", "cm³/cm²/h", "%", "mV"
   */
  unit: string;

  /**
   * Qualité de la mesure (optionnel).
   * "good"     : valeur dans les plages normales
   * "degraded" : valeur inhabituelle mais exploitable
   * "error"    : valeur hors plage ou suspecte
   */
  quality?: "good" | "degraded" | "error";

  /**
   * Métadonnées contextuelles (optionnel).
   * Informations complémentaires non utilisées comme valeur principale.
   * Exemples : { method: "HRM" }, { cycleId: 42 }, { rawDN: 789 }
   * NE PAS stocker d'autres valeurs physiques ici — elles ont leur propre SensorReading.
   */
  metadata?: Record<string, unknown>;
}
