/**
 * api.ts — Schémas de validation Zod pour les routes API ECOCAPT
 *
 * Centralise toutes les validations d'entrée des routes API.
 * Chaque route importe le schéma dont elle a besoin et appelle safeParse().
 *
 * Convention : les schémas sont suffixés "Schema", les types inférés n'ont pas de suffixe.
 */

import { z } from "zod";

// ─── Création d'un capteur (POST /api/sensors) ────────────────────────────────

/**
 * Corps attendu pour créer un nouveau capteur.
 * Correspond aux colonnes de la table `sensors` (sauf id, createdAt, updatedAt).
 */
export const CreateSensorSchema = z.object({
  /** Identifiant physique unique du capteur (ex: numéro de série "84245000") */
  sensorId: z.string().min(1, "L'identifiant capteur est requis"),

  /**
   * Type de capteur : doit correspondre à l'adaptateur enregistré.
   * Exemples : "treetalker", "airquality"
   */
  sensorType: z.string().min(1, "Le type de capteur est requis"),

  /** Nom affiché dans l'interface (ex: "TreeTalker - Chêne A") */
  name: z.string().min(1, "Le nom est requis").max(255),

  /** URL distante vers la source de données (vide = mode fichier local) */
  dataUrl: z.string().default(""),

  /** Emplacement physique du capteur (optionnel) */
  location: z.string().optional(),

  /**
   * Paramètres spécifiques au type de capteur (JSON libre).
   * Exemples TreeTalker : { method: "HRM", localFilePath: "C:/..." }
   */
  params: z.record(z.string(), z.unknown()).default({}),

  /** Notes libres (optionnel) */
  notes: z.string().optional(),
});

/** Type TypeScript inféré du schéma de création */
export type CreateSensorInput = z.infer<typeof CreateSensorSchema>;

// ─── Paramètres de requête pour les données (GET /api/sensors/[id]/data) ──────

/**
 * Paramètres de query string pour filtrer les données par plage de dates.
 * Les dates doivent être au format ISO 8601 (ex: "2025-01-01T00:00:00.000Z").
 */
export const SensorDataQuerySchema = z.object({
  /** Début de la plage (inclusif). Si absent, pas de borne inférieure. */
  startDate: z.string().optional(),

  /** Fin de la plage (inclusif). Si absent, pas de borne supérieure. */
  endDate: z.string().optional(),
});

/** Type TypeScript inféré du schéma de query */
export type SensorDataQuery = z.infer<typeof SensorDataQuerySchema>;

// ─── Mise à jour d'un capteur (PATCH /api/sensors/[id]) ───────────────────────

/**
 * Corps attendu pour mettre à jour un capteur existant.
 * Tous les champs sont optionnels : seuls les champs fournis sont modifiés.
 * sensorId et sensorType ne peuvent pas être changés après création.
 */
export const UpdateSensorSchema = z.object({
  /** Nouveau nom affiché dans l'interface */
  name: z.string().min(1, "Le nom ne peut pas être vide").max(255).optional(),

  /** Nouvelle URL distante (chaîne vide = passer en mode local) */
  dataUrl: z.string().optional(),

  /** Nouvel emplacement physique (null pour effacer) */
  location: z.string().nullable().optional(),

  /**
   * Nouveaux paramètres JSON : remplace entièrement le champ params.
   * Pour ne mettre à jour qu'une sous-clé, le client doit envoyer le JSON complet.
   * Exemple : { localFilePath: "C:/data/capteur.txt", method: "HRM" }
   */
  params: z.record(z.string(), z.unknown()).optional(),

  /** Nouvelles notes libres (null pour effacer) */
  notes: z.string().nullable().optional(),
});

/** Type TypeScript inféré du schéma de mise à jour */
export type UpdateSensorInput = z.infer<typeof UpdateSensorSchema>;
