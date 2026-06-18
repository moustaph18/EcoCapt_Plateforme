/**
 * page.tsx — Page d'accueil ECOCAPT
 *
 * Affiche la liste de tous les capteurs enregistrés en base, groupés par type.
 * Permet d'ajouter un nouveau capteur via le modal d'ajout.
 *
 * CLIENT — utilise des hooks React pour le fetch et le rechargement.
 */

"use client";

import { useSensorList } from "@/hooks/useSensorList";
import { SensorList } from "@/components/shared/SensorList";
import { AddSensorModal } from "@/components/shared/AddSensorModal";

export default function HomePage() {
  const { sensors, loading, error, refetch } = useSensorList();

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* ── En-tête ── */}
      <header className="border-b border-[var(--border)] bg-[var(--card)]">
        <div className="mx-auto max-w-5xl px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-[var(--foreground)]">
              ECOCAPT
            </h1>
            <p className="text-sm text-[var(--muted-foreground)]">
              Plateforme de visualisation multi-capteurs IoT
            </p>
          </div>
          <AddSensorModal onSuccess={refetch} />
        </div>
      </header>

      {/* ── Corps ── */}
      <main className="mx-auto max-w-5xl px-4 py-8">
        <SensorList sensors={sensors} loading={loading} error={error} onRefetch={refetch} />
      </main>
    </div>
  );
}
