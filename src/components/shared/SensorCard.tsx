/**
 * SensorCard.tsx — Carte d'un capteur individuel
 *
 * Affiche le nom, le type, la localisation et le statut d'un capteur.
 * Le statut "En ligne" indique qu'un adaptateur est disponible pour ce type.
 * Le lien "Voir les données" mène à la page détail du capteur.
 * Les boutons "Modifier" et "Supprimer" permettent de gérer le capteur.
 */

"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EditSensorModal } from "./EditSensorModal";
import type { SensorListItem } from "@/hooks/useSensorList";

interface SensorCardProps {
  /** Données du capteur depuis l'API */
  sensor: SensorListItem;
  /** Vrai si un adaptateur est enregistré pour le sensorType de ce capteur */
  hasAdapter: boolean;
  /** Appelé après modification ou suppression pour rafraîchir la liste */
  onRefetch?: () => void;
}

/**
 * Carte affichant les informations clés d'un capteur.
 * Redirige vers /sensors/:id si un adaptateur est disponible.
 * Propose les actions "Modifier" et "Supprimer".
 */
export function SensorCard({ sensor, hasAdapter, onRefetch }: SensorCardProps) {
  const [deleting, setDeleting] = useState(false);

  /** Supprime le capteur après confirmation de l'utilisateur */
  const handleDelete = async () => {
    if (!confirm(`Supprimer le capteur "${sensor.name}" ? Cette action est irréversible.`)) {
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`/api/sensors/${sensor.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      onRefetch?.();
    } catch {
      alert("Impossible de supprimer le capteur. Réessayez.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base leading-tight">{sensor.name}</CardTitle>

          {/* Badge statut — point vert animé si adaptateur disponible */}
          {hasAdapter ? (
            <span
              className="flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
              style={{
                backgroundColor: "var(--status-online-bg)",
                color: "var(--status-online-fg)",
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: "var(--status-online-dot)" }}
              />
              En ligne
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-[var(--muted)] px-2.5 py-1 text-xs font-medium text-[var(--muted-foreground)]">
              Pas d&apos;adaptateur
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-1 text-sm flex-1">
        <div className="text-[var(--muted-foreground)]">
          Type :{" "}
          <span className="font-mono text-[var(--foreground)]">{sensor.sensorType}</span>
        </div>
        {sensor.location && (
          <div className="text-[var(--muted-foreground)]">
            Lieu : <span className="text-[var(--foreground)]">{sensor.location}</span>
          </div>
        )}

        {/* Bouton principal "Voir les données" ou message si pas d'adaptateur */}
        {hasAdapter ? (
          <Link
            href={`/sensors/${sensor.id}`}
            className="mt-3 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[var(--primary)] px-3 py-1.5 text-sm font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-85"
          >
            Voir les données →
          </Link>
        ) : (
          <p className="mt-3 text-xs text-[var(--muted-foreground)] italic">
            Les données seront disponibles dès qu&apos;un adaptateur sera développé pour ce type.
          </p>
        )}

        {/* ── Actions secondaires ── */}
        <div className="mt-3 flex items-center gap-2 border-t border-[var(--border)] pt-2">
          <EditSensorModal sensor={sensor} onSuccess={() => onRefetch?.()} />
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="cursor-pointer rounded-md border border-[var(--destructive)] px-3 py-1 text-sm font-medium text-[var(--destructive)] transition-colors hover:bg-[var(--destructive)]/10 disabled:opacity-40"
          >
            {deleting ? "Suppression…" : "Supprimer"}
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
