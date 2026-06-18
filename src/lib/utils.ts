/**
 * utils.ts — Utilitaires transversaux ECOCAPT
 *
 * Fonctions pures réutilisables dans toute l'application.
 * Aucune dépendance vers un capteur spécifique ou un service métier.
 */

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Fusionne des classes Tailwind en gérant les conflits intelligemment.
 * Exemple : cn("px-2 py-1", condition && "bg-red-500", "px-4") → "py-1 bg-red-500 px-4"
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Formate un nombre avec un séparateur de milliers et N décimales.
 * Exemple : formatNumber(12345.678, 2) → "12 345,68"
 */
export function formatNumber(value: number, decimals = 2): string {
  return value.toLocaleString("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Tronque une chaîne à `maxLength` caractères en ajoutant "…" si nécessaire.
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 1) + "…";
}

/**
 * Retourne une version sûre d'un identifiant de capteur pour une utilisation
 * comme clé de cache ou segment d'URL (remplace les caractères spéciaux).
 */
export function slugify(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Attend N millisecondes — utile uniquement dans les scripts ou les tests.
 * Ne pas utiliser dans les composants React.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
