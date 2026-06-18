/**
 * registry.ts — Annuaire des adaptateurs de capteurs
 *
 * Singleton qui maintient la liste de tous les adaptateurs enregistrés.
 * Une seule instance est partagée dans toute l'application (module-level).
 *
 * Utilisation :
 *   import { adapterRegistry } from "@/adapters/registry";
 *   const adapter = adapterRegistry.get("treetalker");
 */

import type { ISensorAdapter } from "./ISensorAdapter";

class AdapterRegistry {
  /** Map interne : sensorType → adaptateur */
  private readonly adapters = new Map<string, ISensorAdapter>();

  /**
   * Enregistre un adaptateur.
   * Appelé une fois au démarrage depuis `src/adapters/index.ts`.
   * Lève une erreur si un adaptateur du même type est déjà enregistré.
   */
  register(adapter: ISensorAdapter): void {
    if (this.adapters.has(adapter.sensorType)) {
      throw new Error(
        `[AdapterRegistry] Un adaptateur pour le type "${adapter.sensorType}" est déjà enregistré.`
      );
    }
    this.adapters.set(adapter.sensorType, adapter);
  }

  /**
   * Retourne l'adaptateur correspondant au type donné.
   * Retourne undefined si aucun adaptateur n'est enregistré pour ce type
   * (cas normal : capteur ajouté avant que son adaptateur soit développé).
   */
  get(sensorType: string): ISensorAdapter | undefined {
    return this.adapters.get(sensorType);
  }

  /**
   * Vérifie si un adaptateur est disponible pour un type donné.
   */
  has(sensorType: string): boolean {
    return this.adapters.has(sensorType);
  }

  /**
   * Retourne la liste de tous les types de capteurs supportés.
   */
  getSupportedTypes(): string[] {
    return Array.from(this.adapters.keys());
  }
}

/** Instance singleton partagée dans toute l'application */
export const adapterRegistry = new AdapterRegistry();
