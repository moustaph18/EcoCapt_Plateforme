/**
 * ISensorAdapter.ts — Contrat universel des adaptateurs ECOCAPT
 *
 * Toute intégration d'un nouveau type de capteur DOIT implémenter
 * cette interface. C'est le seul point de contact entre la plateforme
 * et la logique propre à chaque capteur.
 *
 * Règle d'or : ajouter un nouveau type = créer un adaptateur qui
 * implémente ISensorAdapter. Rien d'autre dans la plateforme ne change.
 */

import type { AdapterResult } from "@/models/AdapterResult";
import type { SensorInfo } from "@/types/sensor";

/**
 * Décrit un champ du formulaire d'ajout de capteur.
 * Chaque adaptateur déclare ses champs spécifiques via SensorTypeConfig.
 */
export interface SensorFieldConfig {
  /** Nom du champ (correspond à une clé dans SensorInfo.params) */
  name: string;
  /** Label affiché dans le formulaire */
  label: string;
  /** Type HTML du champ */
  type: "text" | "url" | "number" | "select" | "textarea";
  /** Valeur par défaut (optionnel) */
  defaultValue?: string;
  /** Options disponibles si type === "select" */
  options?: { value: string; label: string }[];
  /** Indique si le champ est obligatoire */
  required?: boolean;
  /** Texte d'aide affiché sous le champ */
  hint?: string;
}

/**
 * Configuration déclarée par chaque adaptateur.
 * Décrit le formulaire d'ajout ET le type de dashboard à afficher.
 */
export interface SensorTypeConfig {
  /** Nom humain du type de capteur (ex: "TreeTalker") */
  displayName: string;
  /** Description courte affichée dans l'UI */
  description: string;
  /**
   * Type de dashboard à afficher pour ce capteur.
   * "generic"   : dashboard générique (courbes temporelles sur SensorReading)
   * "dedicated" : l'adaptateur fournit ses propres composants (charts/)
   */
  dashboardType: "generic" | "dedicated";
  /** Champs spécifiques du formulaire d'ajout (en plus des champs communs) */
  fields: SensorFieldConfig[];
}

/**
 * Interface que tout adaptateur doit implémenter.
 */
export interface ISensorAdapter {
  /**
   * Identifiant unique du type de capteur.
   * Doit correspondre à la valeur stockée dans la colonne sensor_type en base.
   * Convention : snake_case minuscule (ex: "treetalker", "airquality")
   */
  readonly sensorType: string;

  /**
   * Configuration décrivant le formulaire et le dashboard de ce type.
   * Lue par l'UI pour afficher les bons champs et le bon dashboard.
   */
  readonly config: SensorTypeConfig;

  /**
   * Récupère les données brutes depuis la source distante (ou fichier local),
   * les parse, les convertit en SensorReading[] et retourne le résultat.
   *
   * @param sensor   Informations du capteur (URL, params, etc.)
   * @param startDate Début de la plage souhaitée (optionnel)
   * @param endDate   Fin de la plage souhaitée (optionnel)
   */
  fetchAndParse(
    sensor: SensorInfo,
    startDate?: Date,
    endDate?: Date
  ): Promise<AdapterResult>;
}
