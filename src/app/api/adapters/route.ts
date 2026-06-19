/**
 * route.ts — API /api/adapters (GET)
 *
 * Point d'entrée de découverte des adaptateurs enregistrés dans la plateforme.
 * Permet au frontend de rester découplé de la liste des types de capteurs :
 * aucun type n'est codé en dur côté client — tout vient de cette route.
 *
 * ── Rôle dans l'architecture ────────────────────────────────────────────────
 * Couche 2 (adaptateurs) → Couche 5 (UI)
 * Le registre d'adaptateurs (adapterRegistry) est la source de vérité.
 * Ajouter un adaptateur dans src/adapters/index.ts le rend automatiquement
 * visible ici — aucune modification de route nécessaire.
 *
 * ── Consommateurs ───────────────────────────────────────────────────────────
 * - AddSensorModal  : liste les types disponibles dans le <select> du formulaire
 *                     et affiche les champs dynamiques selon config.fields
 * - sensors/[id]/page.tsx (indirectement) : consulte adapter.config.dashboardType
 *                     pour router vers le bon dashboard (generic / dedicated)
 *
 * ── Méthodes ────────────────────────────────────────────────────────────────
 * GET /api/adapters
 *   → 200  AdapterInfo[]  — liste des adaptateurs avec leur config complète
 *          [{ sensorType: "treetalker", config: { displayName, dashboardType,
 *             fields: [{ name, label, type, required, placeholder? }] } }, ...]
 *
 * ── Notes ───────────────────────────────────────────────────────────────────
 * - Pas d'authentification pour l'instant (intranet / usage local).
 * - force-dynamic : évite la mise en cache statique de Next.js, le registre
 *   peut évoluer entre les démarrages sans nécessiter de rebuild.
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
