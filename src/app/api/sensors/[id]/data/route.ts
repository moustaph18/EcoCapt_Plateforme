/**
 * route.ts — API /api/sensors/[id]/data (GET)
 *
 * GET /api/sensors/:id/data → retourne les mesures d'un capteur au format commun
 *
 * Pipeline :
 *   1. Récupère la fiche du capteur en base (sensor_type, dataUrl, params)
 *   2. Demande l'adaptateur correspondant au registre
 *   3. Délègue à adapter.fetchAndParse(sensor, startDate?, endDate?)
 *   4. Retourne l'AdapterResult (readings[] + summary)
 *
 * Paramètres de query optionnels :
 *   startDate — ISO 8601, borne inférieure de la plage (ex: "2025-01-01T00:00:00.000Z")
 *   endDate   — ISO 8601, borne supérieure de la plage
 *
 * Codes de réponse :
 *   200 — données retournées (AdapterResult)
 *   400 — id invalide ou dates mal formées
 *   404 — capteur introuvable
 *   501 — pas d'adaptateur pour ce type de capteur
 *   500 — erreur interne (réseau, parsing, etc.)
 *
 * BACKEND UNIQUEMENT — route API Next.js, jamais importée côté client.
 */

import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/database/connection";
import { sensors } from "@/database/schema";

// L'import de index.ts initialise le registre (enregistre TreeTalkerAdapter, etc.)
import { adapterRegistry } from "@/adapters/index";

import { SensorDataQuerySchema } from "@/lib/validators/api";
import { logger } from "@/lib/logger";
import type { SensorInfo } from "@/types/sensor";
// Forcer le rendu dynamique (chaque appel récupère des données fraîches)
export const dynamic = "force-dynamic";

// Durée maximale d'exécution : 60 s (les fetches distants peuvent être lents).
// Next.js exige une valeur littérale ici, pas une constante importée.
export const maxDuration = 60;

// ─── GET /api/sensors/:id/data ────────────────────────────────────────────────

/**
 * Retourne les mesures d'un capteur via son adaptateur.
 *
 * Le corps de la réponse est un AdapterResult :
 *   {
 *     readings: SensorReading[],  // mesures au format commun
 *     summary: {
 *       totalReadings, globalDateRange, filteredDateRange, meta?
 *     }
 *   }
 *
 * @param context.params.id  Identifiant auto-incrémenté MySQL du capteur
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // ── 1. Valider l'identifiant ─────────────────────────────────────────────
    const { id } = await context.params;
    const numId = parseInt(id, 10);

    if (isNaN(numId) || numId <= 0) {
      return NextResponse.json(
        { error: "L'identifiant doit être un entier positif." },
        { status: 400 }
      );
    }

    // ── 2. Valider les paramètres de query (dates de filtrage) ───────────────
    const { searchParams } = new URL(request.url);
    const queryParsed = SensorDataQuerySchema.safeParse({
      startDate: searchParams.get("startDate") ?? undefined,
      endDate:   searchParams.get("endDate")   ?? undefined,
    });

    if (!queryParsed.success) {
      return NextResponse.json(
        {
          error: "Paramètres de requête invalides.",
          details: queryParsed.error.issues,
        },
        { status: 400 }
      );
    }

    // Conversion des chaînes ISO en objets Date (undefined si non fourni)
    const startDate = queryParsed.data.startDate
      ? new Date(queryParsed.data.startDate)
      : undefined;
    const endDate = queryParsed.data.endDate
      ? new Date(queryParsed.data.endDate)
      : undefined;

    // ── 3. Récupérer la fiche du capteur en base ─────────────────────────────
    const db = getDb();

    // Diagnostic : liste tous les IDs présents pour détecter les désynchronisations
    const allIds = await db.select({ id: sensors.id }).from(sensors);
    logger.info(
      `[data/GET] numId=${numId} — capteurs en base: [${allIds.map((r) => r.id).join(", ")}]`
    );

    const [row] = await db
      .select()
      .from(sensors)
      .where(eq(sensors.id, numId))
      .limit(1);

    logger.info(
      `[data/GET] WHERE id=${numId} → ${row ? `trouvé "${row.name}"` : "VIDE"}`
    );

    if (!row) {
      return NextResponse.json(
        { error: `Aucun capteur trouvé pour l'id ${numId}.` },
        { status: 404 }
      );
    }

    // ── 4. Résoudre l'adaptateur depuis le registre ──────────────────────────
    const adapter = adapterRegistry.get(row.sensorType);

    if (!adapter) {
      logger.warn(
        `[API] Pas d'adaptateur pour le type "${row.sensorType}" ` +
        `(capteur id=${numId})`
      );
      return NextResponse.json(
        {
          error:
            `Aucun adaptateur disponible pour le type "${row.sensorType}". ` +
            `Le capteur est enregistré mais ses données ne peuvent pas encore être lues.`,
          sensorType: row.sensorType,
          supported: adapterRegistry.getSupportedTypes(),
        },
        { status: 501 }
      );
    }

    // ── 5. Construire SensorInfo depuis la ligne DB ───────────────────────────
    // Note : certaines versions du driver mysql2 retournent les colonnes JSON
    // sous forme de string au lieu d'un objet déjà parsé. On parse défensivement.
    let params: Record<string, unknown> = {};
    if (typeof row.params === "string") {
      try {
        params = JSON.parse(row.params);
      } catch {
        logger.warn(`[API] Params JSON invalide pour le capteur ${numId} — utilisé {}`, row.params);
      }
    } else if (typeof row.params === "object" && row.params !== null) {
      params = row.params as Record<string, unknown>;
    }

    logger.debug(
      `[API] Params capteur ${numId} (type brut: ${typeof row.params})`,
      params
    );

    const sensorInfo: SensorInfo = {
      id:         row.id,
      sensorId:   row.sensorId,
      sensorType: row.sensorType,
      name:       row.name,
      dataUrl:    row.dataUrl ?? "",
      location:   row.location ?? undefined,
      params,
      notes:      row.notes ?? undefined,
    };

    logger.api(
      `GET /api/sensors/${numId}/data → adaptateur "${row.sensorType}"`,
      { startDate, endDate }
    );

    // ── 6. Déléguer à l'adaptateur ───────────────────────────────────────────
    // L'adaptateur récupère les données, les parse et retourne AdapterResult.
    // Toute la logique métier est encapsulée dans l'adaptateur — cette route
    // ne connaît pas les spécificités de chaque type de capteur.
    const result = await adapter.fetchAndParse(sensorInfo, startDate, endDate);

    logger.api(
      `GET /api/sensors/${numId}/data → ${result.readings.length} mesure(s) retournée(s)`
    );

    return NextResponse.json(result);
  } catch (error) {
    logger.error("GET /api/sensors/[id]/data — erreur", error);
    return NextResponse.json(
      {
        error: "Erreur lors de la récupération des données du capteur.",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
