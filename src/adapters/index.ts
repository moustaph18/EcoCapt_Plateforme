/**
 * index.ts — Enregistrement des adaptateurs de capteurs
 *
 * C'est LE seul fichier à modifier pour ajouter un nouveau type de capteur.
 * Importer l'adaptateur et appeler adapterRegistry.register().
 *
 * Règle d'or : 1 nouveau type = 1 import + 1 ligne register() ici.
 * Rien d'autre dans la plateforme ne change.
 *
 * Ce fichier est importé une fois au démarrage de l'application
 * (dans src/app/layout.tsx ou depuis les routes API).
 */

import { adapterRegistry } from "./registry";

// ─── Enregistrement des adaptateurs ──────────────────────────────────────────
// Décommenter / ajouter une ligne par type de capteur supporté.

import { TreeTalkerAdapter } from "./treetalker/TreeTalkerAdapter";
adapterRegistry.register(new TreeTalkerAdapter());

// import { AirQualityAdapter } from "./airquality/AirQualityAdapter";
// adapterRegistry.register(new AirQualityAdapter());

// ─────────────────────────────────────────────────────────────────────────────

export { adapterRegistry };
