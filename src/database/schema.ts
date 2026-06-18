/**
 * schema.ts — Schéma de la base de données ECOCAPT
 *
 * Définit la table `sensors` via Drizzle ORM.
 * MySQL = MÉTADONNÉES UNIQUEMENT — jamais de mesures dans cette table.
 *
 * Les mesures viennent toujours de la source distante ou du fichier local,
 * parsées à la volée par l'adaptateur du type de capteur.
 *
 * Colonnes :
 *   - id          : clé primaire auto-incrémentée
 *   - sensor_id   : identifiant physique du capteur (ex: numéro de série TreeTalker)
 *   - sensor_type : type de capteur → détermine l'adaptateur (ex: "treetalker")
 *   - name        : nom humain affiché dans l'UI
 *   - data_url    : URL de la source distante (vide = mode local uniquement)
 *   - location    : emplacement physique du capteur
 *   - params      : JSON libre pour les paramètres propres à chaque type
 *                   (ex: { method: "HRM", localFilePath: "C:\\...\\data.txt" })
 *   - notes       : notes libres
 *   - created_at  : date de création de la fiche
 *   - updated_at  : date de dernière modification
 */

import {
  mysqlTable,
  int,
  varchar,
  text,
  json,
  timestamp,
} from "drizzle-orm/mysql-core";

export const sensors = mysqlTable("sensors", {
  /** Clé primaire auto-incrémentée */
  id: int("id").autoincrement().primaryKey(),

  /** Identifiant physique unique du capteur (ex: "84245000") */
  sensorId: varchar("sensor_id", { length: 100 }).notNull(),

  /**
   * Type de capteur — détermine quel adaptateur est utilisé.
   * Doit correspondre exactement à ISensorAdapter.sensorType.
   * Exemples : "treetalker", "airquality"
   */
  sensorType: varchar("sensor_type", { length: 50 }).notNull(),

  /** Nom humain du capteur affiché dans l'UI */
  name: varchar("name", { length: 255 }).notNull(),

  /**
   * URL vers la source de données distante.
   * Laisser vide pour utiliser uniquement le fichier local (params.localFilePath).
   */
  dataUrl: text("data_url").notNull().default(""),

  /** Emplacement physique du capteur (optionnel) */
  location: varchar("location", { length: 255 }),

  /**
   * Paramètres spécifiques au type de capteur (JSON).
   * Évite d'ajouter une colonne par nouveau type.
   *
   * Exemples TreeTalker :
   *   { "method": "HRM", "localFilePath": "C:\\...\\data (1).txt" }
   *
   * Exemples AirQuality :
   *   { "deviceEUI": "abc123", "localFilePath": "/data/chirpstack.json" }
   */
  params: json("params").$type<Record<string, unknown>>().notNull().default({}),

  /** Notes libres (optionnel) */
  notes: text("notes"),

  /** Date de création de la fiche capteur */
  createdAt: timestamp("created_at").notNull().defaultNow(),

  /** Date de dernière modification */
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

/** Type TypeScript inféré depuis le schéma Drizzle (lecture) */
export type SensorRow = typeof sensors.$inferSelect;

/** Type TypeScript inféré depuis le schéma Drizzle (insertion) */
export type NewSensorRow = typeof sensors.$inferInsert;
