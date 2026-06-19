/**
 * DataSection.tsx — Onglet "Données brutes" du dashboard TreeTalker
 *
 * Permet d'explorer les mesures individuelles (non agrégées) du capteur :
 *   1. Navigation mois (partagée avec l'onglet Graphiques via les props)
 *   2. Sélecteur de jour (boutons pour les jours ayant des données)
 *   3. HourSelector (grille 24h, visible après sélection d'un jour)
 *   4. Table thermique  : tref0, theat0, tref1, flux de sève, type de cycle
 *   5. Table environnementale : tAir, humidité, batterie
 *   6. Bouton Export CSV (téléchargement client-side)
 *
 * L'état jour/heure est local à ce composant — il ne pollue pas les autres onglets.
 * Le mois est partagé depuis useSensorDetail via les props de navigation.
 */

"use client";

import { useState, useMemo } from "react";
import type { EnvironmentalPoint } from "@/types/sensor";
import type { DailyStats } from "@/types/statistics";
import type { ThermalPointWithSapFlow } from "@/hooks/treetalker/useSensorDetail";
import { NavigationControls } from "./NavigationControls";
import { HourSelector } from "./HourSelector";
import { FRENCH_MONTHS } from "@/lib/constants";

// ─── Props ────────────────────────────────────────────────────────────────────

interface DataSectionProps {
  /** Données thermiques du mois chargé */
  thermal: ThermalPointWithSapFlow[];
  /** Données environnementales du mois chargé */
  environmental: EnvironmentalPoint[];
  /** Agrégats journaliers (pour la liste des jours disponibles) */
  dailyStats: DailyStats[];
  /** Navigation mois — partagée avec l'onglet Graphiques */
  selectedYear: number;
  selectedMonth: number;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  canGoPrev: boolean;
  canGoNext: boolean;
  loading: boolean;
}

// ─── Utilitaires ──────────────────────────────────────────────────────────────

/** Formate un timestamp en "HH:MM:SS" */
function fmtTime(ts: Date | string): string {
  const d = new Date(ts);
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

/** Formate un timestamp en "DD/MM/YYYY HH:MM:SS" */
function fmtDatetime(ts: Date | string): string {
  const d = new Date(ts);
  const date = [d.getDate(), d.getMonth() + 1, d.getFullYear()]
    .map((n) => String(n).padStart(2, "0"))
    .join("/");
  return `${date} ${fmtTime(d)}`;
}

/** Convertit un tableau d'objets en CSV et déclenche le téléchargement */
function downloadCsv(filename: string, content: string) {
  const blob = new Blob(["﻿" + content], { type: "text/csv;charset=utf-8;" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Export CSV ───────────────────────────────────────────────────────────────

/**
 * Génère et télécharge un CSV contenant les données thermiques et
 * environnementales du filtre actif (mois entier, ou jour, ou heure).
 */
function exportToCsv(
  thermal: ThermalPointWithSapFlow[],
  environmental: EnvironmentalPoint[],
  year: number,
  month: number,
  day: number | null,
  hour: number | null
) {
  const monthStr = FRENCH_MONTHS[month - 1];
  const parts    = ["thermal", String(year), String(month).padStart(2, "0")];
  if (day)  parts.push(String(day).padStart(2, "0"));
  if (hour !== null) parts.push(`h${String(hour).padStart(2, "0")}`);

  const filename = `ecocapt_${parts.join("_")}.csv`;

  /* Entête + lignes thermiques */
  const thermalHeader = "type,horodatage,tref0_C,theat0_C,tref1_C,flux_cm3cm2h,type_mesure,cycle";
  const thermalRows   = thermal.map((p) =>
    [
      "thermal",
      fmtDatetime(p.timestamp),
      p.tref0.toFixed(4),
      p.theat0.toFixed(4),
      p.tref1.toFixed(4),
      p.sapFlow !== undefined ? p.sapFlow.toFixed(6) : "",
      p.measureType,
      p.cycleIndex ?? "",
    ].join(",")
  );

  /* Entête + lignes environnementales */
  const envHeader = "type,horodatage,tair_C,humidite_pct,batterie_mV";
  const envRows   = environmental.map((p) =>
    [
      "env",
      fmtDatetime(p.timestamp),
      p.tAir.toFixed(2),
      p.humidity.toFixed(2),
      p.battery,
    ].join(",")
  );

  const label   = day
    ? `# ${day} ${monthStr} ${year}${hour !== null ? ` — ${String(hour).padStart(2, "0")}h` : ""}`
    : `# ${monthStr} ${year}`;

  const content = [
    `# ECOCAPT — Export TreeTalker`,
    label,
    "",
    thermalHeader,
    ...thermalRows,
    "",
    envHeader,
    ...envRows,
  ].join("\n");

  downloadCsv(filename, content);
}

// ─── Composant ────────────────────────────────────────────────────────────────

export function DataSection({
  thermal,
  environmental,
  dailyStats,
  selectedYear,
  selectedMonth,
  onPrevMonth,
  onNextMonth,
  canGoPrev,
  canGoNext,
  loading,
}: DataSectionProps) {
  /* État local : jour et heure sélectionnés */
  const [selectedDay,  setSelectedDay]  = useState<number | null>(null);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  /* Quand on change de jour, on réinitialise l'heure */
  function handleSelectDay(day: number) {
    if (day === selectedDay) {
      setSelectedDay(null);
      setSelectedHour(null);
    } else {
      setSelectedDay(day);
      setSelectedHour(null);
    }
  }

  /* Jours disponibles dans le mois chargé */
  const availableDays = useMemo(
    () =>
      dailyStats
        .map((d) => new Date(d.date + "T12:00:00").getDate())
        .sort((a, b) => a - b),
    [dailyStats]
  );

  /* Données thermiques filtrées par jour (et heure si choisie) */
  const filteredThermal = useMemo(() => {
    let data = thermal;
    if (selectedDay !== null) {
      data = data.filter((p) => new Date(p.timestamp).getDate() === selectedDay);
    }
    if (selectedHour !== null) {
      data = data.filter((p) => new Date(p.timestamp).getHours() === selectedHour);
    }
    return data;
  }, [thermal, selectedDay, selectedHour]);

  /* Données environnementales filtrées par jour (et heure si choisie) */
  const filteredEnv = useMemo(() => {
    let data = environmental;
    if (selectedDay !== null) {
      data = data.filter((p) => new Date(p.timestamp).getDate() === selectedDay);
    }
    if (selectedHour !== null) {
      data = data.filter((p) => new Date(p.timestamp).getHours() === selectedHour);
    }
    return data;
  }, [environmental, selectedDay, selectedHour]);

  /* Heures disponibles pour le jour sélectionné (pour HourSelector) */
  const hoursWithData = useMemo<Set<number>>(() => {
    if (selectedDay === null) return new Set();
    const hours = new Set<number>();
    thermal
      .filter((p) => new Date(p.timestamp).getDate() === selectedDay)
      .forEach((p) => hours.add(new Date(p.timestamp).getHours()));
    environmental
      .filter((p) => new Date(p.timestamp).getDate() === selectedDay)
      .forEach((p) => hours.add(new Date(p.timestamp).getHours()));
    return hours;
  }, [thermal, environmental, selectedDay]);

  /* Intitulé du contexte actif (pour les titres de table) */
  const contextLabel = selectedDay
    ? `${selectedDay} ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}${selectedHour !== null ? ` — ${String(selectedHour).padStart(2, "0")}h` : ""}`
    : `${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`;

  return (
    <div className="flex flex-col gap-6 pt-2">
      {/* Navigation mois (partagée) */}
      <NavigationControls
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        selectedDay={null}
        onPrevMonth={() => { setSelectedDay(null); setSelectedHour(null); onPrevMonth(); }}
        onNextMonth={() => { setSelectedDay(null); setSelectedHour(null); onNextMonth(); }}
        onClearDay={() => {}}
        loading={loading}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
      />

      {/* Sélecteur de jour */}
      {availableDays.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            Choisir un jour
          </p>
          <div className="flex flex-wrap gap-1">
            {availableDays.map((day) => (
              <button
                key={day}
                onClick={() => handleSelectDay(day)}
                className={[
                  "cursor-pointer rounded px-2.5 py-1 text-xs font-mono transition-colors",
                  selectedDay === day
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "bg-[var(--muted)] text-[var(--foreground)] hover:bg-[var(--primary)]/20",
                ].join(" ")}
              >
                {String(day).padStart(2, "0")}
              </button>
            ))}
            {selectedDay !== null && (
              <button
                onClick={() => { setSelectedDay(null); setSelectedHour(null); }}
                className="cursor-pointer rounded px-2.5 py-1 text-xs text-[var(--primary)] hover:underline"
              >
                Tout le mois
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sélecteur d'heure (visible seulement si un jour est choisi) */}
      {selectedDay !== null && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
          <HourSelector
            hoursWithData={hoursWithData}
            selectedHour={selectedHour}
            onSelectHour={setSelectedHour}
          />
        </div>
      )}

      {/* Bouton export + compteur de lignes */}
      {(filteredThermal.length > 0 || filteredEnv.length > 0) && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-[var(--muted-foreground)]">
            {filteredThermal.length} mesure{filteredThermal.length > 1 ? "s" : ""} thermique{filteredThermal.length > 1 ? "s" : ""} ·{" "}
            {filteredEnv.length} mesure{filteredEnv.length > 1 ? "s" : ""} environnementale{filteredEnv.length > 1 ? "s" : ""}
          </p>
          <button
            onClick={() =>
              exportToCsv(
                filteredThermal,
                filteredEnv,
                selectedYear,
                selectedMonth,
                selectedDay,
                selectedHour
              )
            }
            className="cursor-pointer rounded border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-xs text-[var(--foreground)] hover:bg-[var(--muted)]"
          >
            Exporter CSV
          </button>
        </div>
      )}

      {/* Table thermique */}
      {filteredThermal.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--card)]">
          <div className="border-b border-[var(--border)] px-4 py-2">
            <h3 className="text-xs font-semibold text-[var(--foreground)]">
              Mesures thermiques — {contextLabel}
            </h3>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-[var(--muted-foreground)]">
                <th className="px-3 py-2">Horodatage</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Cycle</th>
                <th className="px-3 py-2">Tref0 (°C)</th>
                <th className="px-3 py-2">Theat0 (°C)</th>
                <th className="px-3 py-2">Tref1 (°C)</th>
                <th className="px-3 py-2">Flux (cm³/cm²/h)</th>
              </tr>
            </thead>
            <tbody>
              {filteredThermal.map((p, i) => (
                <tr
                  key={i}
                  className="border-b border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--muted)]/40"
                >
                  <td className="px-3 py-1.5 font-mono">{fmtTime(p.timestamp)}</td>
                  <td className="px-3 py-1.5">{p.measureType === 4 ? "T4" : "T5"}</td>
                  <td className="px-3 py-1.5">{p.cycleIndex ?? "—"}</td>
                  <td className="px-3 py-1.5">{p.tref0.toFixed(2)}</td>
                  <td className="px-3 py-1.5">{p.theat0.toFixed(2)}</td>
                  <td className="px-3 py-1.5">{p.tref1.toFixed(2)}</td>
                  <td className="px-3 py-1.5">
                    {p.sapFlow !== undefined ? p.sapFlow.toFixed(4) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Table environnementale */}
      {filteredEnv.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--card)]">
          <div className="border-b border-[var(--border)] px-4 py-2">
            <h3 className="text-xs font-semibold text-[var(--foreground)]">
              Mesures environnementales — {contextLabel}
            </h3>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-[var(--muted-foreground)]">
                <th className="px-3 py-2">Horodatage</th>
                <th className="px-3 py-2">Tair (°C)</th>
                <th className="px-3 py-2">Humidité (%)</th>
                <th className="px-3 py-2">Batterie (mV)</th>
              </tr>
            </thead>
            <tbody>
              {filteredEnv.map((p, i) => (
                <tr
                  key={i}
                  className="border-b border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--muted)]/40"
                >
                  <td className="px-3 py-1.5 font-mono">{fmtTime(p.timestamp)}</td>
                  <td className="px-3 py-1.5">{p.tAir.toFixed(2)}</td>
                  <td className="px-3 py-1.5">{p.humidity.toFixed(1)}</td>
                  <td className="px-3 py-1.5">{p.battery}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* État vide */}
      {!loading && filteredThermal.length === 0 && filteredEnv.length === 0 && (
        <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-[var(--border)]">
          <p className="text-sm text-[var(--muted-foreground)]">
            {availableDays.length === 0
              ? "Aucune donnée pour cette période."
              : selectedDay !== null
              ? "Aucune donnée pour ce filtre."
              : "Sélectionnez un jour pour explorer les mesures."}
          </p>
        </div>
      )}
    </div>
  );
}
