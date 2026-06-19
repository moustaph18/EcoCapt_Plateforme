/**
 * LogsSection.tsx — Onglet "Journal" du dashboard TreeTalker
 *
 * Affiche un journal chronologique de l'activité de la session en cours :
 *   - Chargements réussis (mois, nb de points, heure)
 *   - Erreurs de chargement
 *   - Navigations entre mois
 *   - Auto-navigation initiale (si déclenchée)
 *
 * Le journal est stocké dans le state local du composant — il ne survit pas
 * à un rechargement de page. Une persistance complète (base de données)
 * pourra être ajoutée ultérieurement via src/services/.
 *
 * Données source : lastUpdated, error, loading depuis useSensorDetail.
 * Aucun fetch supplémentaire.
 */

"use client";

import { useState, useEffect, useRef } from "react";
import type { EnvironmentalPoint } from "@/types/sensor";
import type { ThermalPointWithSapFlow } from "@/hooks/treetalker/useSensorDetail";
import { FRENCH_MONTHS } from "@/lib/constants";

// ─── Types ────────────────────────────────────────────────────────────────────

type LogLevel = "success" | "error" | "info" | "warn";

interface LogEntry {
  id: string;
  level: LogLevel;
  timestamp: Date;
  message: string;
  detail?: string;
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface LogsSectionProps {
  thermal: ThermalPointWithSapFlow[];
  environmental: EnvironmentalPoint[];
  globalDateRange: { start: Date; end: Date } | null;
  lastUpdated: number | null;
  error: string | null;
  loading: boolean;
  selectedYear: number;
  selectedMonth: number;
}

// ─── Utilitaires ──────────────────────────────────────────────────────────────

/** Formate une Date en "HH:MM:SS" */
function fmtTime(d: Date): string {
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

/** Formate une Date en "JJ mois AAAA à HH:MM:SS" */
function fmtFull(d: Date): string {
  return `${d.getDate()} ${FRENCH_MONTHS[d.getMonth()]} ${d.getFullYear()} à ${fmtTime(d)}`;
}

/** Génère un ID unique pour une entrée de log */
let logCounter = 0;
function nextId(): string {
  return `log_${Date.now()}_${++logCounter}`;
}

// ─── Couleurs et icônes par niveau ────────────────────────────────────────────

const LEVEL_STYLES: Record<LogLevel, { dot: string; text: string; label: string }> = {
  success: {
    dot:   "bg-green-500",
    text:  "text-green-700 dark:text-green-400",
    label: "OK",
  },
  error: {
    dot:   "bg-red-500",
    text:  "text-red-700 dark:text-red-400",
    label: "ERR",
  },
  warn: {
    dot:   "bg-orange-400",
    text:  "text-orange-700 dark:text-orange-400",
    label: "WARN",
  },
  info: {
    dot:   "bg-blue-400",
    text:  "text-blue-700 dark:text-blue-400",
    label: "INFO",
  },
};

// ─── Sous-composant ligne de log ──────────────────────────────────────────────

function LogRow({ entry }: { entry: LogEntry }) {
  const s = LEVEL_STYLES[entry.level];
  return (
    <div className="flex gap-3 py-2 border-b border-[var(--border)] last:border-0">
      {/* Pastille niveau */}
      <div className="mt-1 flex flex-col items-center gap-1">
        <span className={`h-2 w-2 rounded-full flex-shrink-0 ${s.dot}`} />
      </div>

      {/* Contenu */}
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className={`text-xs font-bold font-mono ${s.text}`}>{s.label}</span>
          <span className="text-xs font-mono text-[var(--muted-foreground)]">
            {fmtTime(entry.timestamp)}
          </span>
          <span className="text-xs font-medium text-[var(--foreground)]">
            {entry.message}
          </span>
        </div>
        {entry.detail && (
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)] leading-relaxed">
            {entry.detail}
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Composant principal ──────────────────────────────────────────────────────

export function LogsSection({
  thermal,
  environmental,
  globalDateRange,
  lastUpdated,
  error,
  loading,
  selectedYear,
  selectedMonth,
}: LogsSectionProps) {
  /* Entrées de log accumulées pendant la session */
  const [entries, setEntries] = useState<LogEntry[]>(() => [
    {
      id:        nextId(),
      level:     "info",
      timestamp: new Date(),
      message:   "Dashboard ouvert",
      detail:    "Journal de session démarré — les entrées s'effacent au rechargement de la page.",
    },
  ]);

  /* Suivi des valeurs précédentes pour détecter les changements */
  const prevLastUpdated = useRef<number | null>(null);
  const prevError       = useRef<string | null>(null);
  const prevLoading     = useRef<boolean>(false);
  const prevYear        = useRef<number>(selectedYear);
  const prevMonth       = useRef<number>(selectedMonth);

  useEffect(() => {
    const newEntries: LogEntry[] = [];

    /* ── Navigation vers un nouveau mois ── */
    if (
      selectedYear !== prevYear.current ||
      selectedMonth !== prevMonth.current
    ) {
      newEntries.push({
        id:        nextId(),
        level:     "info",
        timestamp: new Date(),
        message:   `Navigation → ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`,
        detail:    loading ? "Chargement en cours…" : undefined,
      });
      prevYear.current  = selectedYear;
      prevMonth.current = selectedMonth;
    }

    /* ── Chargement réussi (lastUpdated a changé et pas d'erreur) ── */
    if (
      lastUpdated !== null &&
      lastUpdated !== prevLastUpdated.current &&
      !error
    ) {
      newEntries.push({
        id:        nextId(),
        level:     "success",
        timestamp: new Date(lastUpdated),
        message:   `Données chargées — ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`,
        detail:    `${thermal.length} point${thermal.length > 1 ? "s" : ""} thermique${thermal.length > 1 ? "s" : ""} · ` +
                   `${environmental.length} point${environmental.length > 1 ? "s" : ""} environnemental${environmental.length > 1 ? "aux" : ""}`,
      });
      prevLastUpdated.current = lastUpdated;
    }

    /* ── Nouvelle erreur ── */
    if (error !== null && error !== prevError.current) {
      newEntries.push({
        id:        nextId(),
        level:     "error",
        timestamp: new Date(),
        message:   `Erreur — ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`,
        detail:    error,
      });
      prevError.current = error;
    }

    /* ── Résolution d'une erreur précédente ── */
    if (prevError.current !== null && error === null && lastUpdated !== prevLastUpdated.current) {
      prevError.current = null;
    }

    prevLoading.current = loading;

    if (newEntries.length > 0) {
      /* Nouvelles entrées ajoutées en tête (ordre antichronologique) */
      setEntries((prev) => [...newEntries.reverse(), ...prev]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastUpdated, error, loading, selectedYear, selectedMonth]);

  /* Plage globale formatée */
  const rangeLabel = globalDateRange
    ? `${fmtFull(new Date(globalDateRange.start))} → ${fmtFull(new Date(globalDateRange.end))}`
    : null;

  return (
    <div className="flex flex-col gap-6 pt-2">

      {/* Résumé de la source de données */}
      {rangeLabel && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)] mb-2">
            Plage de données disponible
          </p>
          <p className="text-sm text-[var(--foreground)]">{rangeLabel}</p>
        </div>
      )}

      {/* Journal */}
      <div className="rounded-lg border border-[var(--border)] bg-[var(--card)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            Journal de session
          </p>
          <span className="text-xs text-[var(--muted-foreground)]">
            {entries.length} entrée{entries.length > 1 ? "s" : ""}
          </span>
        </div>

        <div className="px-4">
          {entries.map((entry) => (
            <LogRow key={entry.id} entry={entry} />
          ))}
        </div>
      </div>

      {/* Note sur la persistance */}
      <p className="text-center text-xs text-[var(--muted-foreground)]">
        Le journal est limité à la session en cours — il n&apos;est pas persisté entre les rechargements.
      </p>
    </div>
  );
}
