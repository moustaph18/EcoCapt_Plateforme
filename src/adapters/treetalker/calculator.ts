/**
 * calculator.ts — Calcul du flux de sève TreeTalker (formule empirique)
 *
 * Calcule le flux de sève à partir des températures converties (en °C)
 * issues du parsing des lignes Type 4 et Type 5.
 *
 * Formule empirique (source : sap-flow-calculations.ts de la référence) :
 *   ΔT  = Theat  − Tref0  (sonde chauffe − référence aval)
 *   ΔT₁ = Theat  − Tref1  (sonde chauffe − référence amont)
 *   sapFlow = 0.119 × ΔT^1.231 × (1 + ΔT₁/10)
 *   (résultat en cm³/cm²/h, borné à 0)
 *
 * Contrairement à la méthode HRM classique (Burgess et al. 2001), cette formule
 * est purement empirique et calibrée sur les TreeTalker. Elle ne nécessite pas
 * de paramètres physiques (diffusivité, distance inter-sondes).
 *
 * BACKEND UNIQUEMENT — jamais importé dans un composant React.
 */

import type { ThermalPoint } from "@/types/sensor";
import { logger } from "@/lib/logger";

/**
 * Calcule le flux de sève pour un point de mesure thermique (formule empirique).
 *
 * Retourne null si le calcul est impossible :
 *   - ΔT ≤ 0 (la sonde de chauffe n'est pas plus chaude que la référence aval)
 *
 * @param point  Point thermique avec températures déjà converties en °C
 * @returns      Flux de sève en cm³/cm²/h, ou null si non calculable
 */
export function calculateSapFlow(point: ThermalPoint): number | null {
  const deltaT  = point.theat0 - point.tref0; // Theat − Tref0 (aval)
  const deltaT1 = point.theat0 - point.tref1; // Theat − Tref1 (amont)

  // Le flux est nul ou incalculable si la sonde n'est pas chauffée
  if (deltaT <= 0) return null;

  const sapFlow = 0.119 * Math.pow(deltaT, 1.231) * (1 + deltaT1 / 10);

  // Le flux ne peut pas être négatif (borne physique)
  return Math.max(0, sapFlow);
}

/**
 * Construit une Map jour → flux de sève moyen journalier.
 * Utilisée pour les statistiques et les graphiques mensuels.
 *
 * Seuls les points pour lesquels le calcul est possible sont inclus.
 *
 * @param thermalData  Points thermiques
 * @returns            Map<"YYYY-MM-DD", flux_moyen_cm³/cm²/h>
 */
export function buildSapFlowByDay(
  thermalData: ThermalPoint[]
): Map<string, number> {
  const valuesByDay = new Map<string, number[]>();

  for (const point of thermalData) {
    const flow = calculateSapFlow(point);
    if (flow === null) continue;

    // Clé au format ISO : les premières 10 caractères de toISOString()
    const day = point.timestamp.toISOString().slice(0, 10);
    const existing = valuesByDay.get(day) ?? [];
    existing.push(flow);
    valuesByDay.set(day, existing);
  }

  const result = new Map<string, number>();
  for (const [day, values] of valuesByDay) {
    const average = values.reduce((s, v) => s + v, 0) / values.length;
    result.set(day, average);
  }

  logger.info(
    `[TreeTalker] buildSapFlowByDay : ${result.size} jour(s) avec flux calculé`
  );

  return result;
}

/**
 * Construit une Map heure → flux de sève moyen horaire.
 * Utilisée pour les graphiques journaliers.
 *
 * @param thermalData  Points thermiques d'un jour
 * @returns            Map<heure_0_23, flux_moyen_cm³/cm²/h>
 */
export function buildSapFlowByHour(
  thermalData: ThermalPoint[]
): Map<number, number> {
  const valuesByHour = new Map<number, number[]>();

  for (const point of thermalData) {
    const flow = calculateSapFlow(point);
    if (flow === null) continue;

    const hour = point.timestamp.getHours();
    const existing = valuesByHour.get(hour) ?? [];
    existing.push(flow);
    valuesByHour.set(hour, existing);
  }

  const result = new Map<number, number>();
  for (const [hour, values] of valuesByHour) {
    const average = values.reduce((s, v) => s + v, 0) / values.length;
    result.set(hour, average);
  }

  return result;
}
