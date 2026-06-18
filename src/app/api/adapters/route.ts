/**
 * route.ts — API /api/adapters (GET)
 *
 * GET /api/adapters → retourne la configuration de tous les adaptateurs enregistrés.
 *
 * Utilisé par le formulaire d'ajout de capteur (AddSensorModal) pour :
 *   - Lister les types de capteurs disponibles
 *   - Afficher les champs spécifiques à chaque type (config.fields)
 *   - Connaître le type de dashboard à afficher (generic / dedicated)
 *
 * Réponse : AdapterInfo[]
 *   [{ sensorType: "treetalker", config: { displayName, fields, ... } }, ...]
 *
 * BACKEND UNIQUEMENT — route API Next.js, jamais importée côté client.
 */

import { NextResponse } from "next/server";
import { adapterRegistry } from "@/adapters/index";

// Forcer le rendu dynamique (le registre peut évoluer sans rebuild)
export const dynamic = "force-dynamic";

/**
 * Retourne la liste des configs de tous les adaptateurs enregistrés.
 * Un adaptateur = un type de capteur supporté par la plateforme.
 */
export async function GET() {
  const types = adapterRegistry.getSupportedTypes();

  const configs = types.map((type) => {
    const adapter = adapterRegistry.get(type)!;
    return {
      sensorType: type,
      config: adapter.config,
    };
  });

  return NextResponse.json(configs);
}
