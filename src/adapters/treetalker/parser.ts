/**
 * parser.ts — Parseur de fichiers bruts TreeTalker
 *
 * Analyse le contenu TXT délimité par ";" produit par les capteurs TreeTalker.
 * Chaque ligne est un message horodaté d'un certain type.
 *
 * Format général :
 *   DD-MM-YYYY HH:MM:SS;sensorId;type;cycleId;données_spécifiques_au_type
 *
 * Types de messages pris en charge :
 *   4 — 5 premières mesures thermiques du cycle (tref0, theat0, tref1 × 5)
 *   5 — 5 mesures thermiques suivantes du même cycle (offsets 54-102)
 *   8 — données environnementales (tAir, humidité, batterie, stabilité, croissance)
 *
 * Types ignorés silencieusement :
 *   6, 7 — lignes de zéros, sans information utile
 *
 * Conversion DN → Celsius (capteurs Type 4/5, ADC 12-bit centré à 2048) :
 *   T(°C) = (DN − DN_OFFSET) × DN_FACTOR
 *   Constantes : DN_OFFSET = 2048, DN_FACTOR = 0.01 °C/DN
 *
 *   ⚠️  Formule empirique dérivée de l'analyse des données réelles.
 *       Vérifier avec les spécifications matérielles du modèle TreeTalker utilisé.
 *
 * Mapping colonnes Type 8 (après split par ";") :
 *   [0] horodatage   [1] sensorId   [2] type=8   [3] cycleId
 *   [4] non utilisé  [5] tAir (°C)  [6] non utilisé  [7] humidité (%)
 *   [8] non utilisé  [9] non utilisé  [10] batterie (mV)
 *   [11] stabilité   [12] croissance
 */

import type { ThermalPoint, EnvironmentalPoint } from "@/types/sensor";
import { logger } from "@/lib/logger";

/** Nombre de mesures thermiques encodées dans chaque ligne Type 4 ou Type 5. */
const THERMAL_MEASUREMENTS_PER_LINE = 5;

/**
 * Nombre total de champs attendus dans une ligne thermique :
 *   4 champs d'en-tête + 5 mesures × 4 champs (offset, tref0, theat0, tref1)
 */
const THERMAL_FIELDS_EXPECTED = 4 + THERMAL_MEASUREMENTS_PER_LINE * 4;

/**
 * Nombre minimum de champs attendus dans une ligne Type 8 :
 *   4 d'en-tête + 11 données (data[0]..data[10] → indices fields[4]..fields[14])
 */
const ENV_FIELDS_MIN = 4 + 11;

// ─── Type du résultat ──────────────────────────────────────────────────────────

/**
 * Résultat complet du parsing d'un fichier TreeTalker.
 */
export interface ParseResult {
  /** Points de mesure thermique extraits des lignes Type 4 et Type 5. */
  thermalData: ThermalPoint[];
  /** Points de mesure environnementale extraits des lignes Type 8. */
  environmentalData: EnvironmentalPoint[];
  /** Nombre de lignes ignorées (types 6/7, lignes vides). */
  ignoredLines: number;
  /** Erreurs de parsing non-fatales accumulées (lignes malformées). */
  errors: string[];
}

// ─── Conversion DN → Celsius ──────────────────────────────────────────────────

/**
 * Convertit une valeur brute ADC (DN) en degrés Celsius.
 * Polynôme cubique calibré sur les sondes NTC du TreeTalker.
 * Source : tree-talker-parser.ts de la référence fonctionnelle.
 *
 * T = a·DN³ + b·DN² + c·DN + d
 */
export function dnToCelsius(dn: number): number {
  const a = -6e-9;
  const b =  4e-5;
  const c = -0.1207;
  const d =  140.68;
  return a * Math.pow(dn, 3) + b * Math.pow(dn, 2) + c * dn + d;
}

// ─── Parsing de la date ────────────────────────────────────────────────────────

/**
 * Analyse un horodatage au format TreeTalker "DD-MM-YYYY HH:MM:SS".
 * Retourne null si le format ne correspond pas ou si la date est invalide.
 *
 * @example
 *   parseTreeTalkerDate("11-01-2025 17:51:29") → Date(2025-01-11T17:51:29)
 */
function parseTreeTalkerDate(raw: string): Date | null {
  const match = raw.trim().match(
    /^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/
  );
  if (!match) return null;

  const [, day, month, year, hour, minute, second] = match;

  // Date construite en heure locale (heure du capteur = heure locale du déploiement)
  const d = new Date(
    Number(year),
    Number(month) - 1, // les mois JavaScript sont indexés de 0 à 11
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  );

  return isNaN(d.getTime()) ? null : d;
}

// ─── Parsing des lignes thermiques (Type 4 et 5) ──────────────────────────────

/**
 * Extrait les mesures thermiques d'une ligne Type 4 ou Type 5.
 *
 * Structure des champs à partir de l'index 4 :
 *   [4i+4] offset    — décalage temporel dans le cycle (en secondes)
 *   [4i+5] tref0_DN  — sonde référence aval (DN brut)
 *   [4i+6] theat0_DN — sonde chauffe (DN brut)
 *   [4i+7] tref1_DN  — sonde référence amont (DN brut)
 *   pour i = 0 à 4 (5 mesures par ligne)
 *
 * Les valeurs DN sont converties en °C via dnToCelsius() avant stockage.
 *
 * @param fields      Champs de la ligne (splitée par ";")
 * @param timestamp   Horodatage de la ligne
 * @param measureType 4 (premières mesures) ou 5 (suite du même cycle)
 * @returns           Tableau de ThermalPoint, ou null si la ligne est malformée
 */
function parseThermalLine(
  fields: string[],
  timestamp: Date,
  measureType: 4 | 5
): ThermalPoint[] | null {
  if (fields.length < THERMAL_FIELDS_EXPECTED) return null;

  const points: ThermalPoint[] = [];

  for (let i = 0; i < THERMAL_MEASUREMENTS_PER_LINE; i++) {
    const base = 4 + i * 4;

    const offset    = parseInt(fields[base],     10);
    const tref0DN   = parseInt(fields[base + 1], 10);
    const theat0DN  = parseInt(fields[base + 2], 10);
    const tref1DN   = parseInt(fields[base + 3], 10);

    // Une mesure individuelle corrompue est sautée sans bloquer les autres
    if (isNaN(offset) || isNaN(tref0DN) || isNaN(theat0DN) || isNaN(tref1DN)) {
      continue;
    }

    points.push({
      timestamp,
      tref0:  dnToCelsius(tref0DN),
      theat0: dnToCelsius(theat0DN),
      tref1:  dnToCelsius(tref1DN),
      measureType,
      cycleIndex: offset, // l'offset sert d'index de position dans le cycle
    });
  }

  return points.length > 0 ? points : null;
}

// ─── Parsing des lignes environnementales (Type 8) ────────────────────────────

/**
 * Extrait les données environnementales d'une ligne Type 8.
 *
 * Mapping exact des champs (indices dans le tableau splitté par ";") :
 *   [4]  x         accéléromètre X
 *   [5]  std_x     écart-type X
 *   [6]  y         accéléromètre Y
 *   [7]  std_y     écart-type Y
 *   [8]  z         accéléromètre Z
 *   [9]  std_z     écart-type Z
 *   [10] vbat_mV   tension batterie (mV)
 *   [11] v_stepup  tension step-up
 *   [12] airt_raw  température air brute → ÷100 = °C
 *   [13] RH_raw    humidité brute        → ÷100 = %
 *   [14] growth_dn valeur brute de croissance
 *
 * Source : parseType8() de tree-talker-parser.ts (référence fonctionnelle).
 *
 * @param fields    Champs de la ligne (splitée par ";")
 * @param timestamp Horodatage de la ligne
 * @returns         EnvironmentalPoint ou null si les champs essentiels manquent
 */
function parseEnvironmentalLine(
  fields: string[],
  timestamp: Date
): EnvironmentalPoint | null {
  // Il faut au moins 15 champs (indices 0 à 14)
  if (fields.length < ENV_FIELDS_MIN) return null;

  const vbat_mV  = parseInt(fields[10], 10);
  const airt_raw = parseInt(fields[12], 10);
  const RH_raw   = parseInt(fields[13], 10);
  const growth   = parseInt(fields[14], 10);

  // Valeurs accéléromètre (stabilité mécanique du capteur)
  const x = parseInt(fields[4], 10);
  const y = parseInt(fields[6], 10);
  const z = parseInt(fields[8], 10);

  // Les trois grandeurs principales sont obligatoires
  if (isNaN(vbat_mV) || isNaN(airt_raw) || isNaN(RH_raw)) return null;

  return {
    timestamp,
    tAir:     airt_raw / 100,   // brut → °C
    humidity: RH_raw   / 100,   // brut → %
    battery:  vbat_mV,
    growth:   isNaN(growth) ? undefined : growth,
    x:        isNaN(x) ? undefined : x,
    y:        isNaN(y) ? undefined : y,
    z:        isNaN(z) ? undefined : z,
  };
}

// ─── Point d'entrée principal ──────────────────────────────────────────────────

/**
 * Parse le contenu brut d'un fichier TreeTalker TXT.
 *
 * Parcourt chaque ligne, identifie son type et délègue au parseur spécialisé.
 * Les erreurs non-fatales sont accumulées dans le tableau `errors` du résultat
 * (une ligne malformée ne bloque pas les suivantes).
 *
 * @param content  Contenu textuel complet du fichier (chaîne UTF-8)
 * @param sensorId Identifiant du capteur (utilisé uniquement dans les logs)
 * @returns        ParseResult avec les deux catégories de données + statistiques
 */
export function parseTreeTalkerContent(
  content: string,
  sensorId: string
): ParseResult {
  const thermalData: ThermalPoint[] = [];
  const environmentalData: EnvironmentalPoint[] = [];
  const errors: string[] = [];
  let ignoredLines = 0;

  // Découpe en lignes, retire les espaces superflus, filtre les lignes vides
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  logger.info(
    `[TreeTalker][${sensorId}] Début parsing — ${lines.length} ligne(s) à traiter`
  );

  for (const line of lines) {
    const fields = line.split(";");

    // En-tête minimal : date, sensorId, type, cycleId (4 champs)
    if (fields.length < 4) {
      errors.push(`Champs insuffisants (${fields.length}/4) : ${line.slice(0, 80)}`);
      ignoredLines++;
      continue;
    }

    const timestamp = parseTreeTalkerDate(fields[0]);
    if (!timestamp) {
      errors.push(`Horodatage invalide : "${fields[0]}"`);
      ignoredLines++;
      continue;
    }

    const msgType = parseInt(fields[2], 10);

    switch (msgType) {
      case 4:
      case 5: {
        const points = parseThermalLine(fields, timestamp, msgType as 4 | 5);
        if (points) {
          thermalData.push(...points);
        } else {
          errors.push(
            `Type ${msgType} malformé (${fields.length} champs, attendu ${THERMAL_FIELDS_EXPECTED}) : ` +
            line.slice(0, 80)
          );
        }
        break;
      }

      case 8: {
        const point = parseEnvironmentalLine(fields, timestamp);
        if (point) {
          environmentalData.push(point);
        } else {
          errors.push(
            `Type 8 malformé (${fields.length} champs) : ${line.slice(0, 80)}`
          );
        }
        break;
      }

      case 6:
      case 7:
        // Lignes de zéros — pas d'information utile, ignorées sans log
        ignoredLines++;
        break;

      default:
        logger.warn(
          `[TreeTalker][${sensorId}] Type inconnu : ${msgType} — ligne ignorée`
        );
        ignoredLines++;
        break;
    }
  }

  logger.info(
    `[TreeTalker][${sensorId}] Parsing terminé — ` +
    `${thermalData.length} mesures thermiques, ` +
    `${environmentalData.length} mesures environnementales, ` +
    `${ignoredLines} ignorées, ${errors.length} erreur(s)`
  );

  if (errors.length > 0) {
    // Affiche au plus les 5 premières erreurs pour ne pas saturer les logs
    logger.warn(
      `[TreeTalker][${sensorId}] Premières erreurs de parsing :`,
      errors.slice(0, 5)
    );
  }

  return { thermalData, environmentalData, ignoredLines, errors };
}
