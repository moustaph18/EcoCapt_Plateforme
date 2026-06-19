/**
 * EnvironmentalChart.tsx — Graphiques température/humidité/batterie TreeTalker
 *
 * Affiche deux graphiques côte à côte :
 *   1. Température de l'air (tAir °C) — ligne temporelle
 *   2. Humidité relative (%) + batterie (mV, axe secondaire)
 *
 * Données issues de EnvironmentalPoint[] (rawData.environmental).
 * Couleurs invariantes selon le thème (CSS vars définies dans globals.css).
 */

"use client";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
  Title,
} from "chart.js";
import { Line } from "react-chartjs-2";
import type { EnvironmentalPoint } from "@/types/sensor";
import { FRENCH_MONTHS } from "@/lib/constants";

ChartJS.register(
  CategoryScale, LinearScale,
  LineElement, PointElement,
  Filler,
  Tooltip, Legend, Title
);

// ─── Utilitaires ──────────────────────────────────────────────────────────────

/** Formate un timestamp en "HH:MM" ou "DD/MM" selon la densité */
function fmtLabel(ts: Date | string, mode: "daily" | "monthly"): string {
  const d = new Date(ts);
  if (mode === "daily") {
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

// ─── Graphique température ────────────────────────────────────────────────────

interface TemperatureChartProps {
  environmental: EnvironmentalPoint[];
  selectedYear: number;
  selectedMonth: number;
  selectedDay?: number | null;
}

export function TemperatureChart({
  environmental,
  selectedYear,
  selectedMonth,
  selectedDay,
}: TemperatureChartProps) {
  /* Sous-ensemble : mois ou jour selon la vue active */
  const filtered = environmental.filter((p) => {
    const d = new Date(p.timestamp);
    const matchMonth =
      d.getFullYear() === selectedYear && d.getMonth() + 1 === selectedMonth;
    if (selectedDay !== undefined && selectedDay !== null) {
      return matchMonth && d.getDate() === selectedDay;
    }
    return matchMonth;
  });

  if (filtered.length === 0) {
    return <ChartEmpty label="Température air — pas de données" />;
  }

  const mode = selectedDay ? "daily" : "monthly";
  const labels = filtered.map((p) => fmtLabel(p.timestamp, mode));

  const titleText = selectedDay
    ? `Température — ${selectedDay} ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`
    : `Température — ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`;

  const data = {
    labels,
    datasets: [
      {
        label: "T air (°C)",
        data: filtered.map((p) => p.tAir),
        borderColor: "rgba(8, 145, 178, 1)",     // --chart-tair
        backgroundColor: "rgba(8, 145, 178, 0.1)",
        tension: 0.3,
        pointRadius: mode === "monthly" ? 0 : 3,
        fill: true,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: { display: false },
      title: { display: true, text: titleText },
    },
    scales: {
      y: { title: { display: true, text: "°C" } },
    },
  };

  return <Line data={data} options={options as Parameters<typeof Line>[0]["options"]} />;
}

// ─── Graphique humidité + batterie ────────────────────────────────────────────

export function HumidityBatteryChart({
  environmental,
  selectedYear,
  selectedMonth,
  selectedDay,
}: TemperatureChartProps) {
  const filtered = environmental.filter((p) => {
    const d = new Date(p.timestamp);
    const matchMonth =
      d.getFullYear() === selectedYear && d.getMonth() + 1 === selectedMonth;
    if (selectedDay !== undefined && selectedDay !== null) {
      return matchMonth && d.getDate() === selectedDay;
    }
    return matchMonth;
  });

  if (filtered.length === 0) {
    return <ChartEmpty label="Humidité / Batterie — pas de données" />;
  }

  const mode = selectedDay ? "daily" : "monthly";
  const labels = filtered.map((p) => fmtLabel(p.timestamp, mode));

  const titleText = selectedDay
    ? `Humidité & Batterie — ${selectedDay} ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`
    : `Humidité & Batterie — ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`;

  const data = {
    labels,
    datasets: [
      {
        label: "Humidité (%)",
        data: filtered.map((p) => p.humidity),
        borderColor: "rgba(124, 58, 237, 1)",    // --chart-humidity
        backgroundColor: "rgba(124, 58, 237, 0.1)",
        tension: 0.3,
        pointRadius: mode === "monthly" ? 0 : 3,
        yAxisID: "yHum",
      },
      {
        label: "Batterie (mV)",
        data: filtered.map((p) => p.battery),
        borderColor: "rgba(217, 119, 6, 1)",     // --chart-battery
        backgroundColor: "transparent",
        tension: 0.3,
        pointRadius: 0,
        borderDash: [4, 2],
        yAxisID: "yBat",
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      title: { display: true, text: titleText },
      legend: { position: "bottom" as const },
    },
    scales: {
      yHum: {
        type: "linear" as const,
        position: "left" as const,
        title: { display: true, text: "%" },
        min: 0,
        max: 100,
      },
      yBat: {
        type: "linear" as const,
        position: "right" as const,
        title: { display: true, text: "mV" },
        grid: { drawOnChartArea: false },
      },
    },
  };

  return <Line data={data} options={options as Parameters<typeof Line>[0]["options"]} />;
}

// ─── Placeholder ──────────────────────────────────────────────────────────────

function ChartEmpty({ label }: { label: string }) {
  return (
    <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-sm text-[var(--muted-foreground)]">
      {label}
    </div>
  );
}
