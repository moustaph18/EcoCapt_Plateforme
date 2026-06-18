/**
 * calculations.service.ts — Fonctions de calcul réutilisables
 *
 * Fonctions pures utilitaires pour les calculs statistiques.
 * Migré depuis lib/utils/calculations.ts de la référence TreeTalker,
 * généralisé pour fonctionner sur n'importe quelle série de valeurs numériques.
 *
 * Aucune dépendance vers un type de capteur spécifique.
 * Utilisé par statistics.service.ts et anomaly.service.ts.
 *
 * BACKEND UNIQUEMENT — ne jamais importer dans un composant React.
 */

import type { Stats } from "@/types/statistics";

/**
 * Calcule la moyenne d'un tableau de nombres.
 * Retourne null si le tableau est vide.
 */
export function calculateAverage(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return sum / values.length;
}

/**
 * Calcule le minimum et le maximum d'un tableau de nombres.
 * Retourne { min: null, max: null } si le tableau est vide.
 */
export function calculateMinMax(
  values: number[]
): { min: number | null; max: number | null } {
  if (values.length === 0) return { min: null, max: null };
  return {
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

/**
 * Calcule avg, min et max en un seul passage sur le tableau.
 * Retourne null pour les trois si le tableau est vide.
 */
export function calculateStats(values: number[]): Stats {
  if (values.length === 0) return { avg: null, min: null, max: null };
  const avg = calculateAverage(values);
  const { min, max } = calculateMinMax(values);
  return { avg, min, max };
}

/**
 * Filtre les valeurs invalides (NaN, Infinity, null, undefined).
 * Retourne uniquement les nombres finis valides.
 */
export function filterValidValues(values: (number | null | undefined)[]): number[] {
  return values.filter(
    (v): v is number => v !== null && v !== undefined && isFinite(v) && !isNaN(v)
  );
}

/**
 * Extrait et filtre les valeurs numériques depuis un tableau d'objets.
 * Combine l'extraction via mapper + le filtrage des valeurs invalides.
 *
 * @param data   Tableau d'objets source
 * @param mapper Fonction qui extrait la valeur numérique d'un objet
 * @returns      Tableau de nombres valides uniquement
 *
 * Exemple :
 *   extractValidValues(thermalPoints, p => p.tref0)
 *   → [12.3, 14.1, 13.8, ...] (NaN et null exclus)
 */
export function extractValidValues<T>(
  data: T[],
  mapper: (item: T) => number | null | undefined
): number[] {
  return filterValidValues(data.map(mapper));
}
