/**
 * GenericDashboard.tsx — Dashboard universel pour capteurs à format commun
 *
 * Deux modes de rendu selon la présence de rawData.displayConfig :
 *
 *   1. Mode structuré (avec displayConfig) :
 *      ├─ Onglet "Vue d'ensemble" :
 *      │    BLOC headerMetrics   — indicateurs clés (PM2.5, Temp, Hum, Batterie)
 *      │    [primaryGroup | Graphes] — particules côte à côte avec les courbes
 *      │    additionalGroups     — MQ Gaz (sans badge qualité)
 *      └─ Onglet "Anomalies" :
 *           Filtres cliquables par grandeur + liste paginée
 *
 *   2. Mode plat (sans displayConfig, fallback pour capteurs inconnus) :
 *      Grille de cartes + tous les graphiques
 *
 * CLIENT — hooks React et Chart.js interdits côté serveur.
 */

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
} from "chart.js";
import { Line } from "react-chartjs-2";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  CheckCircle,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { FRENCH_MONTHS } from "@/lib/constants";
import type { GenericDailyStats, GenericHourlyStats } from "@/types/statistics";

ChartJS.register(
  CategoryScale, LinearScale,
  LineElement, PointElement,
  Filler, Tooltip
);

// ─── Types ────────────────────────────────────────────────────────────────────

export interface GenericDashboardProps {
  sensorDbId: number;
  sensorName: string;
  sensorId:   string;
  location?:  string;
}

interface LatestReading {
  value:     number;
  unit:      string;
  quality:   "good" | "degraded" | "error";
  timestamp: string;
}

interface ApiAnomaly {
  id:        string;
  timestamp: string;
  type:      string;
  value:     number;
  field:     string;
}

/**
 * Configuration de mise en page fournie par l'adaptateur dans rawData.
 * Permet au dashboard générique d'afficher une mise en page adaptée
 * sans aucune connaissance du type de capteur.
 */
interface DisplayConfig {
  /** Bloc du haut — métriques clés */
  headerMetrics: { label: string; types: string[] };
  /** Groupe principal affiché côte à côte des graphiques */
  primaryGroup?: { label: string; types: string[] };
  /** Types dont les courbes temporelles sont affichées */
  chartsToShow: readonly string[];
  /** Blocs supplémentaires sous les graphiques */
  additionalGroups?: ReadonlyArray<{
    label:       string;
    types:       readonly string[];
    showQuality?: boolean;
  }>;
}

interface ApiResponse {
  readings: Array<{ type: string; unit: string }>;
  summary: {
    totalReadings:   number;
    globalDateRange: { start: string; end: string };
    meta?:           { anomalyCount?: number };
  };
  rawData?: {
    dailyStats?:    GenericDailyStats[];
    /** Statistiques horaires pour les graphiques 24h (1 point par heure) */
    hourlyStats?:   GenericHourlyStats[];
    latestByType?:  Record<string, LatestReading>;
    anomalies?:     ApiAnomaly[];
    anomalyCount?:  number;
    displayConfig?: DisplayConfig;
  };
}

// ─── Libellés ─────────────────────────────────────────────────────────────────

const TYPE_LABELS: Record<string, string> = {
  pm1:         "PM 1",
  pm2_5:       "PM 2.5",
  pm10:        "PM 10",
  temperature: "Température",
  humidity:    "Humidité",
  battery:     "Batterie",
  mqx1_rs:     "MQ Gaz 1",
  mqx2_rs:     "MQ Gaz 2",
};

const ANOMALY_TYPE_LABELS: Record<string, string> = {
  battery_critical:      "Batterie critique",
  battery_low:           "Batterie faible",
  temp_out_of_range:     "Température hors plage",
  humidity_out_of_range: "Humidité hors plage",
  value_out_of_range:    "Valeur hors plage",
};

const PALETTE: Array<{ border: string; bg: string }> = [
  { border: "rgb(59, 130, 246)",  bg: "rgba(59, 130, 246, 0.08)"  },
  { border: "rgb(34, 197, 94)",   bg: "rgba(34, 197, 94, 0.08)"   },
  { border: "rgb(249, 115, 22)",  bg: "rgba(249, 115, 22, 0.08)"  },
  { border: "rgb(239, 68, 68)",   bg: "rgba(239, 68, 68, 0.08)"   },
  { border: "rgb(6, 182, 212)",   bg: "rgba(6, 182, 212, 0.08)"   },
  { border: "rgb(168, 85, 247)",  bg: "rgba(168, 85, 247, 0.08)"  },
  { border: "rgb(99, 102, 241)",  bg: "rgba(99, 102, 241, 0.08)"  },
  { border: "rgb(234, 179, 8)",   bg: "rgba(234, 179, 8, 0.08)"   },
];

// ─── Utilitaires ──────────────────────────────────────────────────────────────

function monthBounds(year: number, month: number) {
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end   = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}

function qualityColor(q: LatestReading["quality"]) {
  return q === "error" ? "text-red-500" : q === "degraded" ? "text-yellow-500" : "text-green-500";
}

function qualityLabel(q: LatestReading["quality"]) {
  return q === "error" ? "Critique" : q === "degraded" ? "Modéré" : "Bon";
}

function qualityBadgeClass(q: LatestReading["quality"]) {
  return q === "error"
    ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400"
    : q === "degraded"
    ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-400"
    : "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400";
}

function QualityIcon({ q }: { q: LatestReading["quality"] }) {
  const cls = qualityColor(q);
  if (q === "error")    return <AlertCircle   size={10} className={cls} />;
  if (q === "degraded") return <AlertTriangle size={10} className={cls} />;
  return <CheckCircle size={10} className={cls} />;
}

function formatTs(iso: string) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

function labelOf(type: string) {
  return TYPE_LABELS[type] ?? type;
}

// ─── Composant principal ──────────────────────────────────────────────────────

export function GenericDashboard({
  sensorDbId,
  sensorName,
  sensorId,
  location,
}: GenericDashboardProps) {
  const now = new Date();

  const [selectedYear,  setSelectedYear]  = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [data,    setData]    = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState<string | null>(null);

  const globalStartRef = useRef<{ year: number; month: number } | null>(null);

  // Jour sélectionné pour la vue horaire (ex: "2026-06-17")
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // Auto-sélectionner le dernier jour disponible à chaque changement de mois
  useEffect(() => {
    const hs = data?.rawData?.hourlyStats ?? [];
    if (hs.length > 0) {
      setSelectedDay(hs[hs.length - 1].date);
    } else {
      setSelectedDay(null);
    }
  }, [data]);

  // ── Fetch ─────────────────────────────────────────────────────────────────

  const fetchData = useCallback(async (year: number, month: number) => {
    setLoading(true);
    setError(null);
    try {
      const { startDate, endDate } = monthBounds(year, month);
      const url =
        `/api/sensors/${sensorDbId}/data` +
        `?startDate=${encodeURIComponent(startDate)}` +
        `&endDate=${encodeURIComponent(endDate)}`;

      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? `Erreur HTTP ${res.status}`);
      }
      const json: ApiResponse = await res.json();
      setData(json);

      if (!globalStartRef.current) {
        const gStart = new Date(json.summary.globalDateRange.start);
        globalStartRef.current = { year: gStart.getFullYear(), month: gStart.getMonth() + 1 };
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  }, [sensorDbId]);

  useEffect(() => { fetchData(selectedYear, selectedMonth); }, [fetchData, selectedYear, selectedMonth]);

  // ── Navigation ────────────────────────────────────────────────────────────

  const todayYear  = now.getFullYear();
  const todayMonth = now.getMonth() + 1;
  const canGoNext  = selectedYear < todayYear || (selectedYear === todayYear && selectedMonth < todayMonth);
  const gStart     = globalStartRef.current;
  const canGoPrev  = !gStart || selectedYear > gStart.year || (selectedYear === gStart.year && selectedMonth > gStart.month);

  function goPrev() {
    if (!canGoPrev || loading) return;
    const m = selectedMonth === 1  ? 12 : selectedMonth - 1;
    const y = selectedMonth === 1  ? selectedYear - 1 : selectedYear;
    setSelectedYear(y); setSelectedMonth(m);
  }
  function goNext() {
    if (!canGoNext || loading) return;
    const m = selectedMonth === 12 ? 1  : selectedMonth + 1;
    const y = selectedMonth === 12 ? selectedYear + 1 : selectedYear;
    setSelectedYear(y); setSelectedMonth(m);
  }

  // ── Données dérivées ──────────────────────────────────────────────────────

  const latestByType  = data?.rawData?.latestByType  ?? {};
  const anomalies     = data?.rawData?.anomalies     ?? [];
  const anomalyCount  = data?.rawData?.anomalyCount  ?? 0;
  const dailyStats    = data?.rawData?.dailyStats    ?? [];
  const hourlyStats   = data?.rawData?.hourlyStats   ?? [];
  const displayConfig = data?.rawData?.displayConfig;
  const hasData       = Object.keys(latestByType).length > 0;

  // ── Rendu ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">

      {/* En-tête capteur */}
      <div className="flex flex-col gap-0.5">
        <h1 className="text-xl font-semibold text-[var(--foreground)]">{sensorName}</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          {sensorId}{location && ` · ${location}`}
        </p>
      </div>

      {/* Navigation mensuelle */}
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2">
        <button onClick={goPrev} disabled={!canGoPrev || loading} aria-label="Mois précédent"
          className="cursor-pointer rounded p-1.5 text-[var(--foreground)] hover:bg-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-40">
          <ChevronLeft size={16} />
        </button>
        <span className="flex-1 text-center text-sm font-medium text-[var(--foreground)]">
          {FRENCH_MONTHS[selectedMonth - 1]} {selectedYear}
        </span>
        <button onClick={goNext} disabled={!canGoNext || loading} aria-label="Mois suivant"
          className="cursor-pointer rounded p-1.5 text-[var(--foreground)] hover:bg-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-40">
          <ChevronRight size={16} />
        </button>
        <div className="mx-1 h-5 w-px bg-[var(--border)]" />
        <button onClick={() => fetchData(selectedYear, selectedMonth)} disabled={loading}
          className="cursor-pointer flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:bg-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-40">
          <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
          Actualiser
        </button>
      </div>

      {/* Erreur */}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /><span>{error}</span>
        </div>
      )}

      {/* Chargement */}
      {loading && (
        <div className="flex h-32 items-center justify-center text-sm text-[var(--muted-foreground)]">
          Chargement des données…
        </div>
      )}

      {/* Aucune donnée */}
      {!loading && !error && !hasData && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-8 text-center text-sm text-[var(--muted-foreground)]">
          Aucune donnée pour <span className="font-medium">{FRENCH_MONTHS[selectedMonth - 1]} {selectedYear}</span>.
        </div>
      )}

      {/* Contenu principal */}
      {!loading && hasData && (
        displayConfig ? (
          <StructuredLayout
            config={displayConfig}
            latestByType={latestByType}
            anomalies={anomalies}
            anomalyCount={anomalyCount}
            dailyStats={dailyStats}
            totalReadings={data?.summary.totalReadings ?? 0}
            hourlyStats={hourlyStats}
            selectedDay={selectedDay}
            onDayChange={setSelectedDay}
          />
        ) : (
          <FlatLayout
            latestByType={latestByType}
            dailyStats={dailyStats}
            totalReadings={data?.summary.totalReadings ?? 0}
            anomalyCount={anomalyCount}
          />
        )
      )}
    </div>
  );
}

// ─── Layout structuré (avec displayConfig) ────────────────────────────────────

interface StructuredProps {
  config:        DisplayConfig;
  latestByType:  Record<string, LatestReading>;
  anomalies:     ApiAnomaly[];
  anomalyCount:  number;
  dailyStats:    GenericDailyStats[];
  totalReadings: number;
  /** Statistiques horaires pour les graphiques 24h */
  hourlyStats:   GenericHourlyStats[];
  /** Jour sélectionné ("YYYY-MM-DD"), null si aucun */
  selectedDay:   string | null;
  /** Callback de changement de jour */
  onDayChange:   (day: string) => void;
}

function StructuredLayout({
  config,
  latestByType,
  anomalies,
  anomalyCount,
  dailyStats,
  totalReadings,
  hourlyStats,
  selectedDay,
  onDayChange,
}: StructuredProps) {
  // Carte type → unité (pour les graphiques)
  const unitByType = new Map(
    Object.entries(latestByType).map(([t, r]) => [t, r.unit])
  );

  // ── Navigation journalière ────────────────────────────────────────────────
  // Jours distincts présents dans les stats horaires, triés croissant
  const availableDays = [...new Set(hourlyStats.map((h) => h.date))].sort();
  const dayIndex      = selectedDay ? availableDays.indexOf(selectedDay) : -1;
  const canGoDayPrev  = dayIndex > 0;
  const canGoDayNext  = dayIndex >= 0 && dayIndex < availableDays.length - 1;

  // ── Données horaires du jour sélectionné ──────────────────────────────────
  const dayHourly  = selectedDay
    ? hourlyStats.filter((h) => h.date === selectedDay)
    : [];
  const hourLabels = Array.from({ length: 24 }, (_, h) => `${h}h`);

  // Tableau de 24 valeurs (null si aucune mesure pour cette heure)
  function getHourlyValues(type: string): (number | null)[] {
    return Array.from({ length: 24 }, (_, h) => {
      const entry = dayHourly.find((s) => s.hour === h);
      return entry?.byType[type]?.avg ?? null;
    });
  }

  // Formater la date sélectionnée en "17 juin 2026"
  function formatSelectedDay(): string {
    if (!selectedDay) return "–";
    const [y, m, d] = selectedDay.split("-").map(Number);
    return `${d} ${FRENCH_MONTHS[m - 1]} ${y}`;
  }

  // Fallback : si pas de stats horaires, on utilise la vue journalière
  const useHourly   = hourlyStats.length > 0;
  const dateLabels  = dailyStats.map((d) => String(parseInt(d.date.slice(8), 10)));

  return (
    <Tabs defaultValue="overview">
      <TabsList>
        <TabsTrigger value="overview">Vue d'ensemble</TabsTrigger>
        <TabsTrigger value="anomalies">
          Anomalies
          {anomalyCount > 0 && (
            <span className="ml-1.5 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
              {anomalyCount > 99 ? "99+" : anomalyCount}
            </span>
          )}
        </TabsTrigger>
      </TabsList>

      {/* ── Onglet Vue d'ensemble ────────────────────────────────────────── */}
      <TabsContent value="overview" className="space-y-4 mt-4">

        {/* Résumé chiffré */}
        <div className="grid grid-cols-3 gap-3">
          <StatCard label="Mesures" value={totalReadings.toLocaleString("fr-FR")} />
          <StatCard label="Jours avec données" value={dailyStats.length.toString()} />
          <StatCard
            label="Anomalies"
            value={anomalyCount.toString()}
            valueClass={anomalyCount > 0 ? "text-red-500" : "text-green-500"}
          />
        </div>

        {/* BLOC headerMetrics — indicateurs clés */}
        <SectionBlock label={config.headerMetrics.label}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {config.headerMetrics.types.map((type) => {
              const r = latestByType[type];
              if (!r) return null;
              return <MetricCard key={type} type={type} latest={r} />;
            })}
          </div>
        </SectionBlock>

        {/* Navigation journalière (affichée uniquement si stats horaires disponibles) */}
        {useHourly && (
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2">
            <button
              onClick={() => canGoDayPrev && onDayChange(availableDays[dayIndex - 1])}
              disabled={!canGoDayPrev}
              aria-label="Jour précédent"
              className="cursor-pointer rounded p-1.5 text-[var(--foreground)] hover:bg-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="flex-1 text-center text-sm font-medium text-[var(--foreground)]">
              {formatSelectedDay()}
            </span>
            <button
              onClick={() => canGoDayNext && onDayChange(availableDays[dayIndex + 1])}
              disabled={!canGoDayNext}
              aria-label="Jour suivant"
              className="cursor-pointer rounded p-1.5 text-[var(--foreground)] hover:bg-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}

        {/* Graphiques PM — chacun sur sa propre ligne (vue horaire 24h ou fallback journalier) */}
        <div className="space-y-4">
          {config.chartsToShow.map((type, i) => {
            const values = useHourly
              ? getHourlyValues(type)
              : dailyStats.map((d) => d.byType[type]?.avg ?? null);
            const labels = useHourly ? hourLabels : dateLabels;
            if (values.every((v) => v === null)) return null;
            return (
              <CompactChart
                key={type}
                type={type}
                unit={unitByType.get(type) ?? ""}
                labels={labels}
                values={values}
                color={PALETTE[i % PALETTE.length]}
              />
            );
          })}
        </div>

        {/* Particules fines + blocs additionnels (MQ) côte à côte en bas */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

          {/* BLOC Particules fines */}
          {config.primaryGroup && (
            <SectionBlock label={config.primaryGroup.label} className="h-full">
              <div className="space-y-3">
                {config.primaryGroup.types.map((type) => {
                  const r = latestByType[type];
                  if (!r) return null;
                  return <ParticleRow key={type} type={type} latest={r} />;
                })}
              </div>
            </SectionBlock>
          )}

          {/* BLOCS additionnels (MQ Gaz, etc.) */}
          {config.additionalGroups?.map((group) => (
            <SectionBlock key={group.label} label={group.label} className="h-full">
              <div className="flex flex-wrap gap-4">
                {group.types.map((type) => {
                  const r = latestByType[type];
                  if (!r) return null;
                  return (
                    <MqCard
                      key={type}
                      type={type}
                      latest={r}
                      showQuality={group.showQuality ?? true}
                    />
                  );
                })}
              </div>
            </SectionBlock>
          ))}
        </div>
      </TabsContent>

      {/* ── Onglet Anomalies ─────────────────────────────────────────────── */}
      <TabsContent value="anomalies" className="mt-4">
        <AnomaliesTab anomalies={anomalies} total={anomalyCount} />
      </TabsContent>
    </Tabs>
  );
}

// ─── Layout plat (fallback sans displayConfig) ────────────────────────────────

function FlatLayout({
  latestByType,
  dailyStats,
  totalReadings,
  anomalyCount,
}: {
  latestByType:  Record<string, LatestReading>;
  dailyStats:    GenericDailyStats[];
  totalReadings: number;
  anomalyCount:  number;
}) {
  const entries  = Object.entries(latestByType);
  const unitMap  = new Map(entries.map(([t, r]) => [t, r.unit]));
  const types    = Array.from(new Set(dailyStats.flatMap((d) => Object.keys(d.byType))));
  const labels   = dailyStats.map((d) => String(parseInt(d.date.slice(8), 10)));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Mesures" value={totalReadings.toLocaleString("fr-FR")} />
        <StatCard label="Jours avec données" value={dailyStats.length.toString()} />
        <StatCard label="Anomalies" value={anomalyCount.toString()} valueClass={anomalyCount > 0 ? "text-red-500" : "text-green-500"} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {entries.map(([type, r]) => <MetricCard key={type} type={type} latest={r} />)}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {types.map((type, i) => (
          <CompactChart
            key={type}
            type={type}
            unit={unitMap.get(type) ?? ""}
            labels={labels}
            values={dailyStats.map((d) => d.byType[type]?.avg ?? null)}
            color={PALETTE[i % PALETTE.length]}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Onglet Anomalies ─────────────────────────────────────────────────────────

const MAX_ANOMALIES = 50;

function AnomaliesTab({ anomalies, total }: { anomalies: ApiAnomaly[]; total: number }) {
  const [activeField, setActiveField] = useState<string | null>(null);

  // Comptage par grandeur
  const countByField: Record<string, number> = {};
  for (const a of anomalies) {
    countByField[a.field] = (countByField[a.field] ?? 0) + 1;
  }
  const fields = Object.keys(countByField);

  const filtered = activeField ? anomalies.filter((a) => a.field === activeField) : anomalies;
  const displayed = filtered.slice(0, MAX_ANOMALIES);

  if (total === 0) {
    return (
      <div className="flex h-32 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-sm text-green-600 dark:text-green-400">
        <CheckCircle size={16} className="mr-2" />
        Aucune anomalie détectée pour cette période.
      </div>
    );
  }

  return (
    <div className="space-y-4">

      {/* Filtres cliquables par grandeur */}
      <div className="flex flex-wrap gap-2">
        {/* Bouton "Tout" */}
        <button
          onClick={() => setActiveField(null)}
          className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors ${
            !activeField
              ? "bg-[var(--foreground)] text-[var(--background)]"
              : "bg-[var(--muted)] text-[var(--muted-foreground)] hover:bg-[var(--border)]"
          }`}
        >
          Tout · {total}
        </button>

        {fields.map((field) => (
          <button
            key={field}
            onClick={() => setActiveField(activeField === field ? null : field)}
            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              activeField === field
                ? "bg-red-500 text-white"
                : "bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-950/40 dark:text-red-400 dark:hover:bg-red-950/60"
            }`}
          >
            {labelOf(field)} · {countByField[field]}
          </button>
        ))}
      </div>

      {/* Liste des anomalies */}
      <div className="rounded-lg border border-[var(--border)] overflow-hidden">
        {/* En-tête de table */}
        <div className="grid grid-cols-[1fr_1fr_auto_1fr] gap-3 border-b border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-xs font-medium text-[var(--muted-foreground)]">
          <span>Date</span>
          <span>Grandeur</span>
          <span>Valeur</span>
          <span>Type</span>
        </div>

        {/* Lignes */}
        {displayed.map((a) => (
          <div
            key={a.id}
            className="grid grid-cols-[1fr_1fr_auto_1fr] gap-3 items-center border-b border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-xs last:border-0"
          >
            <span className="text-[var(--muted-foreground)] tabular-nums">
              {formatTs(a.timestamp)}
            </span>
            <span className="font-medium text-[var(--foreground)]">
              {labelOf(a.field)}
            </span>
            <span className="font-mono text-red-500">
              {a.value.toFixed(2)}
            </span>
            <span className="text-[var(--muted-foreground)] italic">
              {ANOMALY_TYPE_LABELS[a.type] ?? a.type}
            </span>
          </div>
        ))}
      </div>

      {/* Avertissement si liste tronquée */}
      {filtered.length > MAX_ANOMALIES && (
        <p className="text-center text-xs text-[var(--muted-foreground)]">
          {filtered.length - MAX_ANOMALIES} anomalie(s) supplémentaire(s) non affichée(s) — affinez le filtre pour les voir.
        </p>
      )}
    </div>
  );
}

// ─── Composants de bloc ───────────────────────────────────────────────────────

/** Conteneur de section avec label en haut à gauche. */
function SectionBlock({
  label,
  children,
  className = "",
}: {
  label:     string;
  children:  React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-[var(--border)] bg-[var(--card)] p-4 ${className}`}>
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
        {label}
      </h2>
      {children}
    </div>
  );
}

/** Carte de métrique principale (headerMetrics). */
function MetricCard({ type, latest }: { type: string; latest: LatestReading }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3 space-y-1.5">
      <p className="text-xs text-[var(--muted-foreground)] truncate">{labelOf(type)}</p>
      <p className={`text-2xl font-bold tabular-nums ${qualityColor(latest.quality)}`}>
        {latest.value.toFixed(latest.value < 10 ? 2 : 1)}
        <span className="ml-1 text-xs font-normal text-[var(--muted-foreground)]">{latest.unit}</span>
      </p>
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${qualityBadgeClass(latest.quality)}`}>
        <QualityIcon q={latest.quality} />
        {qualityLabel(latest.quality)}
      </span>
    </div>
  );
}

/** Ligne de particule (primaryGroup) — label | valeur + unité | badge. */
function ParticleRow({ type, latest }: { type: string; latest: LatestReading }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md bg-[var(--background)] px-3 py-2.5">
      <span className="text-sm text-[var(--muted-foreground)] w-14 shrink-0">{labelOf(type)}</span>
      <span className={`flex-1 text-right text-lg font-bold tabular-nums ${qualityColor(latest.quality)}`}>
        {latest.value.toFixed(1)}
        <span className="ml-1 text-xs font-normal text-[var(--muted-foreground)]">{latest.unit}</span>
      </span>
      <span className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${qualityBadgeClass(latest.quality)}`}>
        <QualityIcon q={latest.quality} />
        {qualityLabel(latest.quality)}
      </span>
    </div>
  );
}

/** Carte MQ Gaz — valeur + unité, sans badge qualité si showQuality=false. */
function MqCard({
  type,
  latest,
  showQuality,
}: {
  type:        string;
  latest:      LatestReading;
  showQuality: boolean;
}) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3 min-w-[120px]">
      <p className="text-xs text-[var(--muted-foreground)] mb-1">{labelOf(type)}</p>
      <p className="text-2xl font-bold tabular-nums text-[var(--foreground)]">
        {latest.value.toFixed(1)}
        <span className="ml-1 text-xs font-normal text-[var(--muted-foreground)]">{latest.unit}</span>
      </p>
      {showQuality && (
        <span className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${qualityBadgeClass(latest.quality)}`}>
          <QualityIcon q={latest.quality} />
          {qualityLabel(latest.quality)}
        </span>
      )}
    </div>
  );
}

/** Carte statistique simple. */
function StatCard({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
      <p className="text-xs text-[var(--muted-foreground)]">{label}</p>
      <p className={`mt-0.5 text-lg font-semibold ${valueClass ?? "text-[var(--foreground)]"}`}>{value}</p>
    </div>
  );
}

/** Graphique ligne compact (hauteur réduite pour la vue côte à côte). */
function CompactChart({
  type, unit, labels, values, color,
}: {
  type:   string;
  unit:   string;
  labels: string[];
  values: (number | null)[];
  color:  { border: string; bg: string };
}) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
        {labelOf(type)}{unit && <span className="ml-1 normal-case font-normal">({unit})</span>}
      </h3>
      <Line
        data={{
          labels,
          datasets: [{
            label:           `${labelOf(type)}${unit ? ` (${unit})` : ""}`,
            data:            values,
            borderColor:     color.border,
            backgroundColor: color.bg,
            borderWidth:     1.5,
            pointRadius:     labels.length > 15 ? 0 : 2,
            pointHoverRadius: 4,
            tension:         0.3,
            fill:            true,
            spanGaps:        true,
          }],
        }}
        options={{
          responsive: true,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) =>
                  ctx.parsed.y !== null ? `${ctx.parsed.y.toFixed(2)}${unit ? " " + unit : ""}` : "–",
              },
            },
          },
          scales: {
            x: { ticks: { color: "white", font: { size: 11 }, maxRotation: 0 }, grid: { display: false } },
            y: { ticks: { color: "white", font: { size: 11 } }, beginAtZero: false },
          },
        }}
      />
    </div>
  );
}
