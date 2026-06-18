/**
 * SensorList.tsx — Liste des capteurs groupés par type
 *
 * Affiche tous les capteurs enregistrés, organisés en sections par type.
 * Récupère la liste des adaptateurs disponibles pour indiquer si chaque
 * capteur peut être visualisé (badge "En ligne" vs "Pas d'adaptateur").
 *
 * States :
 *   - Chargement initial : squelette de chargement
 *   - Erreur fetch capteurs : message d'erreur
 *   - Liste vide : message d'invitation à ajouter un capteur
 *   - Liste non vide : sections par type + SensorCard
 */

"use client";

import { useEffect, useState } from "react";
import { SensorCard } from "./SensorCard";
import type { SensorListItem } from "@/hooks/useSensorList";

// ─── Props ────────────────────────────────────────────────────────────────────

interface SensorListProps {
  sensors: SensorListItem[];
  loading: boolean;
  error: string | null;
  /** Appelé pour rafraîchir la liste après une modification ou suppression */
  onRefetch?: () => void;
}

// ─── Composant ───────────────────────────────────────────────────────────────

/**
 * Affiche les capteurs groupés par sensorType.
 * Récupère au montage les types supportés via /api/adapters.
 */
export function SensorList({ sensors, loading, error, onRefetch }: SensorListProps) {
  /** Types de capteurs pour lesquels un adaptateur est enregistré */
  const [supportedTypes, setSupportedTypes] = useState<Set<string>>(new Set());

  /* Récupère les adaptateurs disponibles pour déterminer le badge de chaque capteur */
  useEffect(() => {
    fetch("/api/adapters")
      .then((r) => r.ok ? r.json() : [])
      .then((list: { sensorType: string }[]) => {
        setSupportedTypes(new Set(list.map((a) => a.sensorType)));
      })
      .catch(() => {
        // Erreur silencieuse : tous les capteurs afficheront "Pas d'adaptateur"
      });
  }, []);

  // ── États de chargement et d'erreur ──────────────────────────────────────

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[...Array(3)].map((_, i) => (
          <div
            key={i}
            className="h-36 rounded-lg bg-[var(--muted)] animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-[var(--destructive)] bg-[var(--destructive)]/10 p-4 text-sm text-[var(--destructive)]">
        Impossible de charger la liste des capteurs : {error}
      </div>
    );
  }

  if (sensors.length === 0) {
    return (
      <div className="text-center py-16 text-[var(--muted-foreground)]">
        <p className="text-lg font-medium">Aucun capteur enregistré</p>
        <p className="mt-1 text-sm">
          Cliquez sur « + Ajouter un capteur » pour commencer.
        </p>
      </div>
    );
  }

  // ── Groupement par type ──────────────────────────────────────────────────

  const groups = sensors.reduce<Record<string, SensorListItem[]>>(
    (acc, sensor) => {
      (acc[sensor.sensorType] ??= []).push(sensor);
      return acc;
    },
    {}
  );

  return (
    <div className="flex flex-col gap-10">
      {Object.entries(groups).map(([type, list]) => (
        <section key={type}>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {type}
            <span className="ml-2 font-normal normal-case">
              ({list.length} capteur{list.length > 1 ? "s" : ""})
            </span>
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((sensor) => (
              <SensorCard
                key={sensor.id}
                sensor={sensor}
                hasAdapter={supportedTypes.has(sensor.sensorType)}
                onRefetch={onRefetch}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
