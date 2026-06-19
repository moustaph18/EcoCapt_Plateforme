/**
 * OverviewSection.tsx — Onglet "Vue d'ensemble" du dashboard TreeTalker
 *
 * Affiche une synthèse immédiate du capteur sans avoir à naviguer dans les graphiques :
 *   - Statut de synchronisation (données chargées ou erreur)
 *   - Dernière mesure reçue (horodatage)
 *   - État de la batterie avec alerte visuelle si faible/critique
 *   - Plage de données disponible (du premier au dernier enregistrement)
 *   - Résumé statistique du mois (flux, température, humidité)
 *   - Alertes : jours ayant au moins une anomalie détectée
 *
 * Toutes les données viennent du hook useSensorDetail — aucun fetch supplémentaire.
 */

"use client";

import type { EnvironmentalPoint } from "@/types/sensor";
import type { DailyStats } from "@/types/statistics";
import { StatsOverview } from "./StatsOverview";
import { BATTERY_THRESHOLDS, FRENCH_MONTHS } from "@/lib/constants";

// ─── Props ────────────────────────────────────────────────────────────────────

interface OverviewSectionProps {
  environmental: EnvironmentalPoint[];
  dailyStats: DailyStats[];
  globalDateRange: { start: Date; end: Date } | null;
  lastUpdated: number | null;
  error: string | null;
  loading: boolean;
  selectedYear: number;
  selectedMonth: number;
}

// ─── Utilitaires locaux ───────────────────────────────────────────────────────

/** Formate une Date en "JJ mois AAAA à HH:MM" en français */
function fmtDatetime(date: Date): string {
  const jour  = date.getDate();
  const mois  = FRENCH_MONTHS[date.getMonth()];
  const annee = date.getFullYear();
  const hh    = String(date.getHours()).padStart(2, "0");
  const mm    = String(date.getMinutes()).padStart(2, "0");
  return `${jour} ${mois} ${annee} à ${hh}:${mm}`;
}

/** Formate une Date en "JJ mois AAAA" en français (sans heure) */
function fmtDate(date: Date): string {
  return `${date.getDate()} ${FRENCH_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

// ─── Sous-composants de carte ─────────────────────────────────────────────────

/** Carte d'information générique */
function InfoCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
        {title}
      </p>
      {children}
    </div>
  );
}

/** Pastille de statut colorée */
function StatusBadge({
  color,
  label,
}: {
  color: "green" | "red" | "orange" | "gray";
  label: string;
}) {
  const colors = {
    green:  "bg-green-500",
    red:    "bg-red-500",
    orange: "bg-orange-400",
    gray:   "bg-gray-400",
  };

  return (
    <div className="flex items-center gap-2">
      <span className={`h-2.5 w-2.5 rounded-full ${colors[color]}`} />
      <span className="text-sm font-medium text-[var(--foreground)]">{label}</span>
    </div>
  );
}

// ─── Carte Statut ─────────────────────────────────────────────────────────────

function StatusCard({
  loading,
  error,
  lastUpdated,
}: {
  loading: boolean;
  error: string | null;
  lastUpdated: number | null;
}) {
  let color: "green" | "red" | "orange" | "gray";
  let label: string;
  let detail: string | null = null;

  if (loading && !lastUpdated) {
    color  = "gray";
    label  = "Chargement…";
  } else if (error) {
    color  = "red";
    label  = "Erreur de chargement";
    detail = error;
  } else if (lastUpdated) {
    color  = "green";
    label  = "Synchronisé";
    detail = `Mis à jour à ${new Date(lastUpdated).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
  } else {
    color  = "gray";
    label  = "En attente";
    detail = "Aucune donnée chargée";
  }

  return (
    <InfoCard title="Statut">
      <StatusBadge color={color} label={label} />
      {detail && (
        <p className="mt-1 text-xs text-[var(--muted-foreground)] leading-relaxed">
          {detail}
        </p>
      )}
    </InfoCard>
  );
}

// ─── Carte Dernière mesure ────────────────────────────────────────────────────

function LastReadingCard({ environmental }: { environmental: EnvironmentalPoint[] }) {
  if (environmental.length === 0) {
    return (
      <InfoCard title="Dernière mesure">
        <p className="text-sm text-[var(--muted-foreground)]">Aucune mesure disponible</p>
      </InfoCard>
    );
  }

  /* On cherche le point le plus récent dans l'ensemble des données chargées */
  const last = [...environmental].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  )[0];

  return (
    <InfoCard title="Dernière mesure">
      <p className="text-sm font-medium text-[var(--foreground)]">
        {fmtDatetime(new Date(last.timestamp))}
      </p>
      <p className="mt-1 text-xs text-[var(--muted-foreground)]">
        {last.tAir.toFixed(1)} °C · {last.humidity.toFixed(0)} % hum.
      </p>
    </InfoCard>
  );
}

// ─── Carte Batterie ───────────────────────────────────────────────────────────

function BatteryCard({ environmental }: { environmental: EnvironmentalPoint[] }) {
  if (environmental.length === 0) {
    return (
      <InfoCard title="Batterie">
        <p className="text-sm text-[var(--muted-foreground)]">Aucune donnée</p>
      </InfoCard>
    );
  }

  /* On prend le point environnemental le plus récent */
  const last = [...environmental].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  )[0];

  const voltage = last.battery;
  let color: "green" | "orange" | "red";
  let label: string;

  if (voltage < BATTERY_THRESHOLDS.CRITICAL_MV) {
    color = "red";
    label = "Critique";
  } else if (voltage < BATTERY_THRESHOLDS.LOW_MV) {
    color = "orange";
    label = "Faible";
  } else {
    color = "green";
    label = "Bonne";
  }

  return (
    <InfoCard title="Batterie">
      <div className="flex items-baseline gap-2">
        <span className="text-xl font-bold text-[var(--foreground)]">
          {voltage.toLocaleString("fr-FR")} mV
        </span>
      </div>
      <div className="mt-1">
        <StatusBadge color={color} label={label} />
      </div>
      {color !== "green" && (
        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
          Seuil critique : {BATTERY_THRESHOLDS.CRITICAL_MV} mV · Seuil faible : {BATTERY_THRESHOLDS.LOW_MV} mV
        </p>
      )}
    </InfoCard>
  );
}

// ─── Carte Plage de données ───────────────────────────────────────────────────

function DataRangeCard({
  globalDateRange,
}: {
  globalDateRange: { start: Date; end: Date } | null;
}) {
  return (
    <InfoCard title="Données disponibles">
      {globalDateRange ? (
        <>
          <p className="text-sm font-medium text-[var(--foreground)]">
            {fmtDate(globalDateRange.start)}
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">au</p>
          <p className="text-sm font-medium text-[var(--foreground)]">
            {fmtDate(globalDateRange.end)}
          </p>
        </>
      ) : (
        <p className="text-sm text-[var(--muted-foreground)]">Plage inconnue</p>
      )}
    </InfoCard>
  );
}

// ─── Bannière d'alerte anomalies ──────────────────────────────────────────────

function AnomalyAlert({
  dailyStats,
  selectedYear,
  selectedMonth,
}: {
  dailyStats: DailyStats[];
  selectedYear: number;
  selectedMonth: number;
}) {
  const daysWithAnomaly = dailyStats.filter((d) => d.hasAnomaly).length;
  if (daysWithAnomaly === 0) return null;

  return (
    <div className="rounded-lg border border-orange-300 bg-orange-50 p-3 text-sm text-orange-800 dark:border-orange-700 dark:bg-orange-950 dark:text-orange-300">
      <span className="font-semibold">
        {daysWithAnomaly} jour{daysWithAnomaly > 1 ? "s" : ""} avec anomalie
      </span>{" "}
      en {FRENCH_MONTHS[selectedMonth - 1]} {selectedYear}. Consultez l&apos;onglet{" "}
      <span className="font-semibold">Anomalies</span> pour le détail.
    </div>
  );
}

// ─── Composant principal ──────────────────────────────────────────────────────

export function OverviewSection({
  environmental,
  dailyStats,
  globalDateRange,
  lastUpdated,
  error,
  loading,
  selectedYear,
  selectedMonth,
}: OverviewSectionProps) {
  return (
    <div className="flex flex-col gap-6 pt-2">
      {/* Bannière anomalies si pertinente */}
      <AnomalyAlert
        dailyStats={dailyStats}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
      />

      {/* Grille de cartes d'information */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatusCard loading={loading} error={error} lastUpdated={lastUpdated} />
        <LastReadingCard environmental={environmental} />
        <BatteryCard environmental={environmental} />
        <DataRangeCard globalDateRange={globalDateRange} />
      </div>

      {/* Résumé statistique du mois sélectionné */}
      <div>
        <h2 className="mb-3 text-sm font-semibold text-[var(--muted-foreground)] uppercase tracking-wider">
          Statistiques — {FRENCH_MONTHS[selectedMonth - 1]} {selectedYear}
        </h2>
        <StatsOverview dailyStats={dailyStats} />
      </div>
    </div>
  );
}
