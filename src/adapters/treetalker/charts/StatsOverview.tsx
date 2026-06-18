/**
 * StatsOverview.tsx — Cartes de statistiques clés du mois TreeTalker
 *
 * Affiche min/moy/max pour le flux de sève, la température de l'air
 * et l'humidité sur la période sélectionnée.
 * Données issues de dailyStats[] pré-calculées côté serveur.
 */

"use client";

import type { DailyStats, Stats } from "@/types/statistics";

// ─── Utilitaires ──────────────────────────────────────────────────────────────

/** Agrège les Stats journalières d'une grandeur sur tout le mois */
function aggregateStats(daily: DailyStats[], getter: (d: DailyStats) => Stats): Stats {
  const avgs  = daily.map(d => getter(d).avg).filter((v): v is number => v !== null);
  const mins  = daily.map(d => getter(d).min).filter((v): v is number => v !== null);
  const maxes = daily.map(d => getter(d).max).filter((v): v is number => v !== null);

  if (avgs.length === 0) return { avg: null, min: null, max: null };

  return {
    avg: avgs.reduce((a, b) => a + b, 0) / avgs.length,
    min: Math.min(...mins),
    max: Math.max(...maxes),
  };
}

function fmt(v: number | null, decimals = 1): string {
  return v !== null ? v.toFixed(decimals) : "—";
}

// ─── Composant carte ──────────────────────────────────────────────────────────

function StatCard({
  label,
  unit,
  stats,
  color,
}: {
  label: string;
  unit: string;
  stats: Stats;
  color: string; // variable CSS ex: "var(--chart-sapflow)"
}) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
      <div
        className="mb-1 text-xs font-semibold uppercase tracking-wider"
        style={{ color }}
      >
        {label}
      </div>

      <div className="text-2xl font-bold text-[var(--foreground)]">
        {fmt(stats.avg)} <span className="text-sm font-normal text-[var(--muted-foreground)]">{unit}</span>
      </div>

      <div className="mt-1 flex gap-3 text-xs text-[var(--muted-foreground)]">
        <span>Min : {fmt(stats.min)}</span>
        <span>Max : {fmt(stats.max)}</span>
      </div>
    </div>
  );
}

// ─── Composant principal ──────────────────────────────────────────────────────

interface StatsOverviewProps {
  dailyStats: DailyStats[];
}

export function StatsOverview({ dailyStats }: StatsOverviewProps) {
  if (dailyStats.length === 0) {
    return (
      <p className="text-sm text-[var(--muted-foreground)]">
        Aucune donnée pour cette période.
      </p>
    );
  }

  const sapFlow  = aggregateStats(dailyStats, d => d.sapFlow);
  const tAir     = aggregateStats(dailyStats, d => d.tAir);
  const humidity = aggregateStats(dailyStats, d => d.humidity);

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard
        label="Flux de sève"
        unit="cm³/cm²/h"
        stats={sapFlow}
        color="var(--chart-sapflow)"
      />
      <StatCard
        label="Température air"
        unit="°C"
        stats={tAir}
        color="var(--chart-tair)"
      />
      <StatCard
        label="Humidité"
        unit="%"
        stats={humidity}
        color="var(--chart-humidity)"
      />
    </div>
  );
}
