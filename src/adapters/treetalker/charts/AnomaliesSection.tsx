/**
 * AnomaliesSection.tsx — Onglet "Anomalies" du dashboard TreeTalker
 *
 * Détecte et liste toutes les mesures anormales du mois sélectionné :
 *   - Batterie critique / faible (seuils BATTERY_THRESHOLDS)
 *   - Température hors plage pour Tref0, Theat0, Tref1, Tair (VALID_RANGES)
 *   - Humidité hors plage (VALID_RANGES)
 *
 * La détection est effectuée côté client sur les données déjà en mémoire
 * (thermal[] et environmental[]). Même logique que engine/anomaly.service.ts
 * mais sans l'importer — le moteur est réservé au backend.
 *
 * Fonctionnalités :
 *   - Filtre par catégorie (Tout / Batterie / Température / Humidité)
 *   - Tri par date décroissante (anomalie la plus récente en premier)
 *   - Pagination (ANOMALIES_PER_PAGE par page)
 *   - Navigation mois partagée avec les autres onglets
 */

"use client";

import { useState, useMemo } from "react";
import type { EnvironmentalPoint } from "@/types/sensor";
import type { Anomaly, AnomalyType } from "@/types/statistics";
import type { ThermalPointWithSapFlow } from "@/hooks/treetalker/useSensorDetail";
import { NavigationControls } from "./NavigationControls";
import {
  VALID_RANGES,
  BATTERY_THRESHOLDS,
  FRENCH_MONTHS,
} from "@/lib/constants";

// ─── Constantes ───────────────────────────────────────────────────────────────

/** Nombre d'anomalies affichées par page */
const ANOMALIES_PER_PAGE = 10;

// ─── Props ────────────────────────────────────────────────────────────────────

interface AnomaliesSectionProps {
  thermal: ThermalPointWithSapFlow[];
  environmental: EnvironmentalPoint[];
  /** Identifiant physique du capteur (ex: "84245000") — pour les IDs d'anomalie */
  sensorId: string;
  selectedYear: number;
  selectedMonth: number;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  canGoPrev: boolean;
  canGoNext: boolean;
  loading: boolean;
}

// ─── Types de filtre ──────────────────────────────────────────────────────────

type FilterCategory = "all" | "battery" | "temperature" | "humidity";

// ─── Détection d'anomalies (client-side) ─────────────────────────────────────

/**
 * Génère un identifiant unique pour une anomalie.
 * Le suffix permet de distinguer deux anomalies sur le même champ au même instant
 * (cas TreeTalker : Type 4 et Type 5 partagent des timestamps très proches ou identiques).
 */
function makeId(
  sensorId: string,
  timestamp: Date,
  type: AnomalyType,
  field: string,
  suffix: string = ""
): string {
  return `${sensorId}_${new Date(timestamp).getTime()}_${type}_${field}${suffix}`;
}

/** Détecte les anomalies thermiques (Tref0, Theat0, Tref1) */
function detectThermalAnomalies(
  points: ThermalPointWithSapFlow[],
  sensorId: string
): Anomaly[] {
  const result: Anomaly[] = [];

  for (const p of points) {
    const ts = new Date(p.timestamp);

    /* Le suffix inclut measureType + cycleIndex pour éviter les collisions entre
     * les mesures Type 4 et Type 5 qui peuvent partager le même timestamp. */
    const suffix = `_t${p.measureType}${p.cycleIndex !== undefined ? `_c${p.cycleIndex}` : ""}`;

    for (const [field, value, range] of [
      ["tref0",  p.tref0,  VALID_RANGES.tref],
      ["theat0", p.theat0, VALID_RANGES.theat],
      ["tref1",  p.tref1,  VALID_RANGES.tref],
    ] as [string, number, { min: number; max: number }][]) {
      if (value < range.min || value > range.max) {
        result.push({
          id:        makeId(sensorId, ts, "temp_out_of_range", field, suffix),
          sensorId,
          timestamp: ts,
          type:      "temp_out_of_range",
          value,
          threshold: value < range.min ? range.min : range.max,
          field,
        });
      }
    }
  }

  return result;
}

/** Détecte les anomalies environnementales (batterie, humidité, Tair) */
function detectEnvironmentalAnomalies(
  points: EnvironmentalPoint[],
  sensorId: string
): Anomaly[] {
  const result: Anomaly[] = [];

  for (const p of points) {
    const ts = new Date(p.timestamp);

    /* Batterie — critique d'abord, puis faible (mutuellement exclusifs) */
    if (p.battery < BATTERY_THRESHOLDS.CRITICAL_MV) {
      result.push({
        id:        makeId(sensorId, ts, "battery_critical", "battery"),
        sensorId,
        timestamp: ts,
        type:      "battery_critical",
        value:     p.battery,
        threshold: BATTERY_THRESHOLDS.CRITICAL_MV,
        field:     "battery",
      });
    } else if (p.battery < BATTERY_THRESHOLDS.LOW_MV) {
      result.push({
        id:        makeId(sensorId, ts, "battery_low", "battery"),
        sensorId,
        timestamp: ts,
        type:      "battery_low",
        value:     p.battery,
        threshold: BATTERY_THRESHOLDS.LOW_MV,
        field:     "battery",
      });
    }

    /* Humidité hors plage */
    if (
      p.humidity < VALID_RANGES.humidity.min ||
      p.humidity > VALID_RANGES.humidity.max
    ) {
      result.push({
        id:        makeId(sensorId, ts, "humidity_out_of_range", "humidity"),
        sensorId,
        timestamp: ts,
        type:      "humidity_out_of_range",
        value:     p.humidity,
        threshold: p.humidity < VALID_RANGES.humidity.min
          ? VALID_RANGES.humidity.min
          : VALID_RANGES.humidity.max,
        field:     "humidity",
      });
    }

    /* Température de l'air hors plage */
    if (
      p.tAir < VALID_RANGES.tair.min ||
      p.tAir > VALID_RANGES.tair.max
    ) {
      result.push({
        id:        makeId(sensorId, ts, "temp_out_of_range", "tAir"),
        sensorId,
        timestamp: ts,
        type:      "temp_out_of_range",
        value:     p.tAir,
        threshold: p.tAir < VALID_RANGES.tair.min
          ? VALID_RANGES.tair.min
          : VALID_RANGES.tair.max,
        field:     "tAir",
      });
    }
  }

  return result;
}

// ─── Utilitaires d'affichage ──────────────────────────────────────────────────

/** Libellés humains pour chaque type d'anomalie */
const TYPE_LABELS: Record<AnomalyType, string> = {
  battery_critical:      "Batterie critique",
  battery_low:           "Batterie faible",
  temp_out_of_range:     "Température hors plage",
  humidity_out_of_range: "Humidité hors plage",
  value_out_of_range:    "Valeur hors plage",
};

/** Couleurs Tailwind pour chaque type */
const TYPE_COLORS: Record<AnomalyType, string> = {
  battery_critical:
    "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  battery_low:
    "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
  temp_out_of_range:
    "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  humidity_out_of_range:
    "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  value_out_of_range:
    "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
};

/** Libellés de champ et unités */
const FIELD_INFO: Record<string, { label: string; unit: string }> = {
  tref0:    { label: "Tref0",    unit: "°C" },
  theat0:   { label: "Theat0",   unit: "°C" },
  tref1:    { label: "Tref1",    unit: "°C" },
  tAir:     { label: "T air",    unit: "°C" },
  battery:  { label: "Batterie", unit: "mV" },
  humidity: { label: "Humidité", unit: "%" },
};

/** Formate un timestamp en "JJ/MM HH:MM" */
function fmtShort(ts: Date): string {
  const d  = new Date(ts);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mn = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${mn}`;
}

// ─── Sous-composants ──────────────────────────────────────────────────────────

/** Badge coloré pour le type d'anomalie */
function AnomalyBadge({ type }: { type: AnomalyType }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_COLORS[type]}`}
    >
      {TYPE_LABELS[type]}
    </span>
  );
}

/** Bouton de filtre par catégorie */
function FilterButton({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={[
        "cursor-pointer flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
          : "bg-[var(--muted)] text-[var(--foreground)] hover:bg-[var(--primary)]/20",
      ].join(" ")}
    >
      {label}
      <span
        className={`rounded-full px-1.5 py-0.5 text-xs ${
          active ? "bg-[var(--primary-foreground)]/20 text-[var(--primary-foreground)]" : "bg-[var(--border)] text-[var(--muted-foreground)]"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

// ─── Composant principal ──────────────────────────────────────────────────────

export function AnomaliesSection({
  thermal,
  environmental,
  sensorId,
  selectedYear,
  selectedMonth,
  onPrevMonth,
  onNextMonth,
  canGoPrev,
  canGoNext,
  loading,
}: AnomaliesSectionProps) {
  const [filter, setFilter]       = useState<FilterCategory>("all");
  const [currentPage, setCurrentPage] = useState(1);

  /* Réinitialiser la pagination quand le filtre ou le mois changent */
  function handleFilterChange(f: FilterCategory) {
    setFilter(f);
    setCurrentPage(1);
  }

  function handlePrevMonth() {
    setCurrentPage(1);
    onPrevMonth();
  }

  function handleNextMonth() {
    setCurrentPage(1);
    onNextMonth();
  }

  /* Détection complète — ne se recalcule que si les données changent */
  const allAnomalies = useMemo<Anomaly[]>(() => {
    const thermal_  = detectThermalAnomalies(thermal, sensorId);
    const env_      = detectEnvironmentalAnomalies(environmental, sensorId);
    /* Tri par date décroissante */
    return [...thermal_, ...env_].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [thermal, environmental, sensorId]);

  /* Compteurs par catégorie (pour les boutons de filtre) */
  const counts = useMemo(() => ({
    battery:     allAnomalies.filter(a => a.type === "battery_critical" || a.type === "battery_low").length,
    temperature: allAnomalies.filter(a => a.type === "temp_out_of_range").length,
    humidity:    allAnomalies.filter(a => a.type === "humidity_out_of_range").length,
  }), [allAnomalies]);

  /* Anomalies selon le filtre actif */
  const filtered = useMemo<Anomaly[]>(() => {
    switch (filter) {
      case "battery":     return allAnomalies.filter(a => a.type === "battery_critical" || a.type === "battery_low");
      case "temperature": return allAnomalies.filter(a => a.type === "temp_out_of_range");
      case "humidity":    return allAnomalies.filter(a => a.type === "humidity_out_of_range");
      default:            return allAnomalies;
    }
  }, [allAnomalies, filter]);

  /* Pagination */
  const totalPages  = Math.max(1, Math.ceil(filtered.length / ANOMALIES_PER_PAGE));
  const page        = Math.min(currentPage, totalPages);
  const pageItems   = filtered.slice((page - 1) * ANOMALIES_PER_PAGE, page * ANOMALIES_PER_PAGE);

  return (
    <div className="flex flex-col gap-6 pt-2">
      {/* Navigation mois */}
      <NavigationControls
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        selectedDay={null}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
        onClearDay={() => {}}
        loading={loading}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
      />

      {/* Résumé + filtres */}
      <div className="flex flex-wrap items-center gap-2">
        <FilterButton
          label="Tout"
          count={allAnomalies.length}
          active={filter === "all"}
          onClick={() => handleFilterChange("all")}
        />
        <FilterButton
          label="Batterie"
          count={counts.battery}
          active={filter === "battery"}
          onClick={() => handleFilterChange("battery")}
        />
        <FilterButton
          label="Température"
          count={counts.temperature}
          active={filter === "temperature"}
          onClick={() => handleFilterChange("temperature")}
        />
        <FilterButton
          label="Humidité"
          count={counts.humidity}
          active={filter === "humidity"}
          onClick={() => handleFilterChange("humidity")}
        />
      </div>

      {/* État vide — aucune anomalie */}
      {!loading && allAnomalies.length === 0 && (
        <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-[var(--border)]">
          <p className="text-sm text-[var(--muted-foreground)]">
            Aucune anomalie détectée en {FRENCH_MONTHS[selectedMonth - 1]} {selectedYear}.
          </p>
        </div>
      )}

      {/* Aucune anomalie pour le filtre actif (mais il y en a pour d'autres) */}
      {!loading && allAnomalies.length > 0 && filtered.length === 0 && (
        <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-[var(--border)]">
          <p className="text-sm text-[var(--muted-foreground)]">
            Aucune anomalie dans cette catégorie.
          </p>
        </div>
      )}

      {/* Liste des anomalies */}
      {pageItems.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--card)]">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-[var(--muted-foreground)]">
                <th className="px-4 py-2">Date / Heure</th>
                <th className="px-4 py-2">Type</th>
                <th className="px-4 py-2">Grandeur</th>
                <th className="px-4 py-2">Valeur</th>
                <th className="px-4 py-2">Seuil</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((a) => {
                const fi = FIELD_INFO[a.field] ?? { label: a.field, unit: "" };
                return (
                  <tr
                    key={a.id}
                    className="border-b border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--muted)]/40"
                  >
                    <td className="px-4 py-2 font-mono">{fmtShort(new Date(a.timestamp))}</td>
                    <td className="px-4 py-2">
                      <AnomalyBadge type={a.type} />
                    </td>
                    <td className="px-4 py-2">{fi.label}</td>
                    <td className="px-4 py-2 font-medium">
                      {typeof a.value === "number" ? a.value.toFixed(2) : a.value} {fi.unit}
                    </td>
                    <td className="px-4 py-2 text-[var(--muted-foreground)]">
                      {a.threshold} {fi.unit}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
          <span>
            {filtered.length} anomalie{filtered.length > 1 ? "s" : ""} ·
            page {page} / {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="cursor-pointer rounded border border-[var(--border)] px-2 py-1 hover:bg-[var(--muted)] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ‹ Précédent
            </button>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="cursor-pointer rounded border border-[var(--border)] px-2 py-1 hover:bg-[var(--muted)] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Suivant ›
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
