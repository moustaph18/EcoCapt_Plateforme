/**
 * route.ts — API /api/sensors (GET + POST)
 *
 * GET  /api/sensors → retourne la liste de tous les capteurs enregistrés
 * POST /api/sensors → ajoute un nouveau capteur en base de données
 *
 * La logique métier est déléguée aux couches inférieures :
 *   - Validation      → src/lib/validators/api.ts (Zod)
 *   - Persistance     → src/database/ (Drizzle ORM)
 *   - Adaptateurs     → src/adapters/ (enregistrés au démarrage via l'import)
 *
 * BACKEND UNIQUEMENT — route API Next.js, jamais importée côté client.
 */

import { NextResponse } from "next/server";
import { getDb } from "@/database/connection";
import { sensors } from "@/database/schema";
import { CreateSensorSchema } from "@/lib/validators/api";
import { API_SENSORS_LIMIT } from "@/lib/constants";
import { logger } from "@/lib/logger";

// Importer index.ts pour initialiser le registre des adaptateurs (effet de bord voulu)
import "@/adapters/index";

// Forcer le rendu dynamique : cette route lit la base de données à chaque appel
export const dynamic = "force-dynamic";

// ─── GET /api/sensors ─────────────────────────────────────────────────────────

/**
 * Retourne la liste de tous les capteurs enregistrés.
 * Résultat limité à API_SENSORS_LIMIT entrées pour éviter les réponses trop grandes.
 */
export async function GET() {
  try {
    const db = getDb();
    const list = await db.select().from(sensors).limit(API_SENSORS_LIMIT);

    logger.api(`GET /api/sensors → ${list.length} capteur(s)`);
    return NextResponse.json(list);
  } catch (error) {
    logger.error("GET /api/sensors — erreur", error);
    return NextResponse.json(
      { error: "Impossible de récupérer la liste des capteurs." },
      { status: 500 }
    );
  }
}

// ─── POST /api/sensors ────────────────────────────────────────────────────────

/**
 * Ajoute un nouveau capteur en base de données.
 *
 * Corps JSON attendu (voir CreateSensorSchema pour la liste complète) :
 *   { sensorId, sensorType, name, dataUrl?, location?, params?, notes? }
 *
 * Retourne 201 avec l'id auto-incrémenté du capteur créé.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateSensorSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Corps de requête invalide.",
          details: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const [inserted] = await db
      .insert(sensors)
      .values(parsed.data)
      .$returningId();

    logger.api(`POST /api/sensors → capteur créé (id=${inserted.id})`);
    return NextResponse.json({ id: inserted.id }, { status: 201 });
  } catch (error) {
    logger.error("POST /api/sensors — erreur", error);
    return NextResponse.json(
      { error: "Impossible d'ajouter le capteur." },
      { status: 500 }
    );
  }
}
