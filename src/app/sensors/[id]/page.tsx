/**
 * page.tsx — Page de détail d'un capteur individuel
 *
 * Lit le capteur en base (via son id auto-incrémenté), récupère son adaptateur,
 * puis affiche le dashboard approprié :
 *   - dashboardType "dedicated"  → composants spécifiques au type (ex : TreeTalker)
 *   - dashboardType "generic"    → GenericDashboard (courbes temporelles)
 *   - Aucun adaptateur           → message clair avec lien retour
 *
 * SERVEUR — ce composant est rendu côté serveur (pas de "use client").
 * Les sous-composants de dashboard qui utilisent des hooks sont eux "use client".
 */

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getDb } from "@/database/connection";
import { sensors } from "@/database/schema";
import { eq } from "drizzle-orm";
import { adapterRegistry } from "@/adapters/index";
import type { SensorInfo } from "@/types/sensor";

// ─── Composant côté serveur ───────────────────────────────────────────────────

interface Props {
  params: Promise<{ id: string }>;
}

export default async function SensorDetailPage({ params }: Props) {
  const { id } = await params;
  const numericId = parseInt(id, 10);
  if (isNaN(numericId)) notFound();

  // ── 1. Lire le capteur depuis la base ─────────────────────────────────────
  const rows = await getDb()
    .select()
    .from(sensors)
    .where(eq(sensors.id, numericId))
    .limit(1);

  if (rows.length === 0) notFound();

  const row = rows[0];

  /* Reconstruction de SensorInfo depuis la ligne DB */
  const sensor: SensorInfo = {
    id: row.id,
    sensorId: row.sensorId,
    sensorType: row.sensorType,
    name: row.name,
    dataUrl: row.dataUrl ?? "",
    location: row.location ?? undefined,
    params: (row.params as Record<string, unknown>) ?? {},
    notes: row.notes ?? undefined,
    createdAt: row.createdAt ?? undefined,
    updatedAt: row.updatedAt ?? undefined,
  };

  // ── 2. Récupérer l'adaptateur ─────────────────────────────────────────────
  const adapter = adapterRegistry.get(sensor.sensorType);

  if (!adapter) {
    return <NoAdapterPage sensor={sensor} />;
  }

  // ── 3. Router vers le dashboard approprié ─────────────────────────────────
  if (adapter.config.dashboardType === "dedicated") {
    return <DedicatedDashboardPage sensor={sensor} />;
  }

  // Niveau générique — à implémenter à l'étape suivante
  return (
    <GenericPlaceholderPage sensor={sensor} adapterName={adapter.config.displayName} />
  );
}

// ─── Sous-composants ──────────────────────────────────────────────────────────

/** Bouton de retour vers la liste des capteurs */
function BackLink() {
  return (
    <Link
      href="/"
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--muted)]"
    >
      <ArrowLeft size={14} />
      Retour à la liste
    </Link>
  );
}

/** Affiché quand le type de capteur n'a pas encore d'adaptateur */
function NoAdapterPage({ sensor }: { sensor: SensorInfo }) {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="mx-auto max-w-2xl px-4 py-10">
        <BackLink />
        <div className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--card)] p-6">
          <h1 className="text-lg font-semibold text-[var(--foreground)]">
            {sensor.name}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Type : <span className="font-mono">{sensor.sensorType}</span>
            {sensor.location && ` · ${sensor.location}`}
          </p>
          <div className="mt-4 rounded-md bg-[var(--muted)] p-4 text-sm text-[var(--muted-foreground)]">
            Ce type de capteur (<span className="font-mono">{sensor.sensorType}</span>)
            n'a pas encore d'adaptateur. Les données seront visualisables dès
            qu'un adaptateur sera développé et déployé.
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Dashboard dédié (ex: TreeTalker).
 * Importe dynamiquement le composant de dashboard propre à l'adaptateur.
 * Pour l'instant, seul TreeTalker a un dashboard dédié.
 */
function DedicatedDashboardPage({ sensor }: { sensor: SensorInfo }) {
  /* Import dynamique côté serveur — le composant est lui "use client" */
  const { TreeTalkerDashboard } = require(
    "@/adapters/treetalker/charts/TreeTalkerDashboard"
  ) as { TreeTalkerDashboard: React.ComponentType<{
    sensorDbId: number;
    sensorName: string;
    sensorId: string;
    location?: string;
  }> };

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <BackLink />
        <div className="mt-6">
          <TreeTalkerDashboard
            sensorDbId={sensor.id}
            sensorName={sensor.name}
            sensorId={sensor.sensorId}
            location={sensor.location}
          />
        </div>
      </div>
    </div>
  );
}

/** Placeholder pour les capteurs à dashboard générique (ex: qualité d'air) */
function GenericPlaceholderPage({
  sensor,
  adapterName,
}: {
  sensor: SensorInfo;
  adapterName: string;
}) {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <BackLink />
        <h1 className="mt-4 text-xl font-semibold text-[var(--foreground)]">
          {sensor.name}
        </h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          {adapterName}
          {sensor.location && ` · ${sensor.location}`}
        </p>
        <div className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--card)] p-6 text-sm text-[var(--muted-foreground)]">
          Dashboard générique — intégration en cours.
        </div>
      </div>
    </div>
  );
}
