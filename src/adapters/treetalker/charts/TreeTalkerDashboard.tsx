/**
 * TreeTalkerDashboard.tsx — Dashboard dédié TreeTalker
 *
 * Composant racine du dashboard dédié. Orchestre :
 *   - Navigation mois / jour
 *   - Vue mensuelle : cartes stats + graphique flux de sève + environnement
 *   - Vue journalière : graphique horaire flux de sève + détails
 *
 * Utilise le hook useSensorDetail pour les données et l'état de navigation.
 * Les données arrivent depuis /api/sensors/[id]/data via rawData.
 *
 * CLIENT UNIQUEMENT — "use client" nécessaire car le hook utilise useState.
 */

"use client";

import { useSensorDetail } from "@/hooks/treetalker/useSensorDetail";
import { NavigationControls } from "./NavigationControls";
import { StatsOverview } from "./StatsOverview";
import { SapFlowMonthlyChart, SapFlowDailyChart } from "./SapFlowChart";
import { TemperatureChart, HumidityBatteryChart } from "./EnvironmentalChart";
import { FRENCH_MONTHS } from "@/lib/constants";

// ─── Props ────────────────────────────────────────────────────────────────────

interface TreeTalkerDashboardProps {
  /** Identifiant auto-incrémenté MySQL du capteur (depuis params.id) */
  sensorDbId: number;
  /** Nom humain du capteur (ex: "TreeTalker — Chêne A") */
  sensorName: string;
  /** Identifiant physique du capteur (ex: "84245000") */
  sensorId: string;
  /** Localisation optionnelle */
  location?: string;
}

// ─── Composant ────────────────────────────────────────────────────────────────

export function TreeTalkerDashboard({
  sensorDbId,
  sensorName,
  sensorId,
  location,
}: TreeTalkerDashboardProps) {
  const detail = useSensorDetail(sensorDbId);

  const {
    dailyStats,
    environmental,
    selectedYear,
    selectedMonth,
    selectedDay,
    hourlyData,
    loading,
    error,
    lastUpdated,
    prevMonth,
    nextMonth,
    canGoPrev,
    canGoNext,
    setSelectedDay,
    refetch,
  } = detail;

  // ── Format de la dernière mise à jour ──────────────────────────────────────
  const lastUpdatedStr = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <div className="flex flex-col gap-6">
      {/* ── En-tête du capteur ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--foreground)]">
            {sensorName}
          </h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            TreeTalker · {sensorId}
            {location && ` · ${location}`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {lastUpdatedStr && (
            <span className="text-xs text-[var(--muted-foreground)]">
              Mis à jour à {lastUpdatedStr}
            </span>
          )}
          <button
            onClick={refetch}
            disabled={loading}
            className="rounded border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-xs text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-40"
          >
            Actualiser
          </button>
        </div>
      </div>

      {/* ── Navigation ── */}
      <NavigationControls
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        selectedDay={selectedDay}
        onPrevMonth={prevMonth}
        onNextMonth={nextMonth}
        onClearDay={() => setSelectedDay(null)}
        loading={loading}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
      />

      {/* ── Erreur ── */}
      {error && (
        <div className="rounded-lg border border-[var(--destructive)] bg-[var(--destructive)]/10 p-4 text-sm text-[var(--destructive)]">
          <p className="font-medium">Impossible de charger les données</p>
          <p className="mt-1 text-xs opacity-80">{error}</p>
          {/* Aide contextuelle si la source n'est pas configurée */}
          {(error.includes("non configuré") || error.includes("403") || error.includes("Aucune source")) && (
            <p className="mt-2 text-xs text-[var(--foreground)] opacity-70">
              Retournez sur la{" "}
              <a href="/" className="underline hover:opacity-100">
                page d&apos;accueil
              </a>
              , cliquez sur <strong>Modifier</strong> pour ce capteur et
              renseignez le chemin du fichier de données local.
            </p>
          )}
        </div>
      )}

      {/* ── Squelette de chargement ── */}
      {loading && dailyStats.length === 0 && (
        <div className="grid gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-lg bg-[var(--muted)]" />
          ))}
        </div>
      )}

      {/* ── Contenu principal ── */}
      {!loading || dailyStats.length > 0 ? (
        <>
          {/* ── Vue mensuelle ── */}
          {selectedDay === null && (
            <>
              {/* Cartes statistiques */}
              <StatsOverview dailyStats={dailyStats} />

              {/* Graphique flux de sève (clic → vue journalière) */}
              <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
                <SapFlowMonthlyChart
                  dailyStats={dailyStats}
                  selectedYear={selectedYear}
                  selectedMonth={selectedMonth}
                  onDayClick={(day) => setSelectedDay(day)}
                />
                <p className="mt-2 text-center text-xs text-[var(--muted-foreground)]">
                  Cliquez sur un jour pour le détail horaire
                </p>
              </div>

              {/* Graphiques environnementaux */}
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
                  <TemperatureChart
                    environmental={environmental}
                    selectedYear={selectedYear}
                    selectedMonth={selectedMonth}
                    selectedDay={null}
                  />
                </div>
                <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
                  <HumidityBatteryChart
                    environmental={environmental}
                    selectedYear={selectedYear}
                    selectedMonth={selectedMonth}
                    selectedDay={null}
                  />
                </div>
              </div>
            </>
          )}

          {/* ── Vue journalière ── */}
          {selectedDay !== null && (
            <>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
                <SapFlowDailyChart
                  hourlyData={hourlyData}
                  day={selectedDay}
                  selectedMonth={selectedMonth}
                  selectedYear={selectedYear}
                />
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
                  <TemperatureChart
                    environmental={environmental}
                    selectedYear={selectedYear}
                    selectedMonth={selectedMonth}
                    selectedDay={selectedDay}
                  />
                </div>
                <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
                  <HumidityBatteryChart
                    environmental={environmental}
                    selectedYear={selectedYear}
                    selectedMonth={selectedMonth}
                    selectedDay={selectedDay}
                  />
                </div>
              </div>

              {/* Tableau horaire (résumé) */}
              {hourlyData.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--card)]">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-left text-[var(--muted-foreground)]">
                        <th className="px-3 py-2">Heure</th>
                        <th className="px-3 py-2">Flux (cm³/cm²/h)</th>
                        <th className="px-3 py-2">Tref0 (°C)</th>
                        <th className="px-3 py-2">Theat0 (°C)</th>
                        <th className="px-3 py-2">Tref1 (°C)</th>
                        <th className="px-3 py-2">N mesures</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hourlyData.map((h) => (
                        <tr
                          key={h.hour}
                          className="border-b border-[var(--border)] text-[var(--foreground)]"
                        >
                          <td className="px-3 py-1.5">
                            {String(h.hour).padStart(2, "0")}:00
                          </td>
                          <td className="px-3 py-1.5">
                            {h.avgSapFlow !== null ? h.avgSapFlow.toFixed(4) : "—"}
                          </td>
                          <td className="px-3 py-1.5">
                            {h.avgTref0 !== null ? h.avgTref0.toFixed(2) : "—"}
                          </td>
                          <td className="px-3 py-1.5">
                            {h.avgTheat0 !== null ? h.avgTheat0.toFixed(2) : "—"}
                          </td>
                          <td className="px-3 py-1.5">
                            {h.avgTref1 !== null ? h.avgTref1.toFixed(2) : "—"}
                          </td>
                          <td className="px-3 py-1.5">{h.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Note pour le mois */}
              <p className="text-center text-xs text-[var(--muted-foreground)]">
                {FRENCH_MONTHS[selectedMonth - 1]} {selectedYear} — Cliquez sur « Vue mensuelle » pour revenir
              </p>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
