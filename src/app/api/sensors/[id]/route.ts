/**
 * route.ts — API /api/sensors/[id] (GET, PATCH, DELETE)
 *
 * GET    /api/sensors/:id  → fiche complète du capteur
 * PATCH  /api/sensors/:id  → mise à jour partielle (name, dataUrl, location, params, notes)
 * DELETE /api/sensors/:id  → suppression du capteur
 *
 * L'identifiant :id est l'auto-incrément MySQL (entier), pas le sensorId physique.
 *
 * BACKEND UNIQUEMENT — route API Next.js, jamais importée côté client.
 */

import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/database/connection";
import { sensors } from "@/database/schema";
import { UpdateSensorSchema } from "@/lib/validators/api";
import { logger } from "@/lib/logger";

// Forcer le rendu dynamique (lecture DB à chaque appel)
export const dynamic = "force-dynamic";

// ─── Utilitaire commun : valider + récupérer l'id ────────────────────────────

function parseId(idStr: string): number | null {
  const n = parseInt(idStr, 10);
  return isNaN(n) || n <= 0 ? null : n;
}

// ─── GET /api/sensors/:id ─────────────────────────────────────────────────────

/**
 * Retourne la fiche complète d'un capteur (toutes les colonnes de la table sensors).
 *
 * @param context.params.id  Identifiant auto-incrémenté MySQL du capteur
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const numId = parseId(id);

    if (!numId) {
      return NextResponse.json(
        { error: "L'identifiant doit être un entier positif." },
        { status: 400 }
      );
    }

    const db = getDb();
    const [sensor] = await db
      .select()
      .from(sensors)
      .where(eq(sensors.id, numId))
      .limit(1);

    if (!sensor) {
      return NextResponse.json(
        { error: `Aucun capteur trouvé pour l'id ${numId}.` },
        { status: 404 }
      );
    }

    logger.api(`GET /api/sensors/${numId} → "${sensor.name}" (${sensor.sensorType})`);
    return NextResponse.json(sensor);
  } catch (error) {
    logger.error("GET /api/sensors/[id] — erreur", error);
    return NextResponse.json(
      { error: "Impossible de récupérer le capteur." },
      { status: 500 }
    );
  }
}

// ─── PATCH /api/sensors/:id ───────────────────────────────────────────────────

/**
 * Met à jour partiellement un capteur.
 * Seuls les champs présents dans le corps sont mis à jour.
 * sensorId et sensorType sont immuables après création.
 *
 * Corps JSON (tous optionnels) :
 *   { name?, dataUrl?, location?, params?, notes? }
 *
 * @param context.params.id  Identifiant auto-incrémenté MySQL du capteur
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const numId = parseId(id);

    if (!numId) {
      return NextResponse.json(
        { error: "L'identifiant doit être un entier positif." },
        { status: 400 }
      );
    }

    // ── Valider le corps ──────────────────────────────────────────────────────
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Corps de la requête invalide (JSON attendu)." },
        { status: 400 }
      );
    }

    const parsed = UpdateSensorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides.", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Aucun champ à mettre à jour → réponse immédiate
    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "Aucun champ à mettre à jour." },
        { status: 400 }
      );
    }

    // ── Vérifier que le capteur existe ───────────────────────────────────────
    const db = getDb();
    const [existing] = await db
      .select({ id: sensors.id, name: sensors.name })
      .from(sensors)
      .where(eq(sensors.id, numId))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: `Aucun capteur trouvé pour l'id ${numId}.` },
        { status: 404 }
      );
    }

    // ── Construire les colonnes à mettre à jour ───────────────────────────────
    // On n'inclut que les champs présents dans la payload (mise à jour partielle).
    const updateValues: Record<string, unknown> = {};
    if (data.name       !== undefined) updateValues.name     = data.name;
    if (data.dataUrl    !== undefined) updateValues.dataUrl  = data.dataUrl;
    if (data.location   !== undefined) updateValues.location = data.location;
    if (data.params     !== undefined) updateValues.params   = data.params;
    if (data.notes      !== undefined) updateValues.notes    = data.notes;

    await db
      .update(sensors)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .set(updateValues as any)
      .where(eq(sensors.id, numId));

    logger.info(
      `PATCH /api/sensors/${numId} — capteur "${existing.name}" mis à jour`,
      { champs: Object.keys(updateValues) }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("PATCH /api/sensors/[id] — erreur", error);
    return NextResponse.json(
      {
        error: "Impossible de mettre à jour le capteur.",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

// ─── DELETE /api/sensors/:id ──────────────────────────────────────────────────

/**
 * Supprime définitivement un capteur.
 * L'opération est irréversible. Seules les métadonnées MySQL sont supprimées ;
 * les données sources (fichiers distants ou locaux) ne sont pas touchées.
 *
 * @param context.params.id  Identifiant auto-incrémenté MySQL du capteur
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const numId = parseId(id);

    if (!numId) {
      return NextResponse.json(
        { error: "L'identifiant doit être un entier positif." },
        { status: 400 }
      );
    }

    const db = getDb();

    // Vérifier l'existence avant suppression (pour un message d'erreur clair)
    const [existing] = await db
      .select({ id: sensors.id, name: sensors.name })
      .from(sensors)
      .where(eq(sensors.id, numId))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: `Aucun capteur trouvé pour l'id ${numId}.` },
        { status: 404 }
      );
    }

    await db.delete(sensors).where(eq(sensors.id, numId));

    logger.info(`DELETE /api/sensors/${numId} — capteur "${existing.name}" supprimé`);

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error("DELETE /api/sensors/[id] — erreur", error);
    return NextResponse.json(
      {
        error: "Impossible de supprimer le capteur.",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
