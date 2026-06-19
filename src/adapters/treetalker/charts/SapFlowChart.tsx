/**
 * SapFlowChart.tsx — Graphique flux de sève TreeTalker
 *
 * Deux modes :
 *   Vue mensuelle : barres jour par jour (DailyStats[])
 *   Vue journalière : ligne heure par heure (HourlyPoint[])
 *
 * Couleurs définies ici (invariantes selon le thème — section 8.4 CLAUDE.md).
 */

"use client";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
  Title,
} from "chart.js";
import { Bar, Line } from "react-chartjs-2";
import type { DailyStats } from "@/types/statistics";
import type { HourlyPoint } from "@/hooks/treetalker/useSensorDetail";
import { FRENCH_MONTHS } from "@/lib/constants";

ChartJS.register(
  CategoryScale, LinearScale,
  BarElement, LineElement, PointElement,
  Filler,
  Tooltip, Legend, Title
);

// ─── Vue mensuelle (jour par jour) ────────────────────────────────────────────

interface MonthlyProps {
  dailyStats: DailyStats[];
  selectedYear: number;
  selectedMonth: number;
  onDayClick?: (day: number) => void;
}

export function SapFlowMonthlyChart({
  dailyStats,
  selectedYear,
  selectedMonth,
  onDayClick,
}: MonthlyProps) {
  if (dailyStats.length === 0) {
    return <ChartEmpty label="Flux de sève — pas de données ce mois" />;
  }

  const labels = dailyStats.map((d) => {
    const date = new Date(d.date + "T12:00:00");
    return date.getDate().toString();
  });

  const data = {
    labels,
    datasets: [
      {
        label: "Flux de sève moy. (cm³/cm²/h)",
        data: dailyStats.map((d) => d.sapFlow.avg),
        backgroundColor: "rgba(37, 99, 235, 0.75)", // --chart-sapflow
        borderColor: "rgba(37, 99, 235, 1)",
        borderWidth: 1,
        borderRadius: 3,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: { display: false },
      title: {
        display: true,
        text: `Flux de sève — ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`,
      },
      tooltip: {
        callbacks: {
          label: (ctx: { raw: unknown }) =>
            `${Number(ctx.raw).toFixed(3)} cm³/cm²/h`,
        },
      },
    },
    scales: {
      y: { beginAtZero: true, title: { display: true, text: "cm³/cm²/h" } },
      x: { title: { display: true, text: "Jour" } },
    },
    onClick: (_: unknown, elements: { index: number }[]) => {
      if (elements.length > 0 && onDayClick) {
        const dayLabel = labels[elements[0].index];
        onDayClick(parseInt(dayLabel, 10));
      }
    },
  };

  return <Bar data={data} options={options as Parameters<typeof Bar>[0]["options"]} />;
}

// ─── Vue journalière (heure par heure) ───────────────────────────────────────

interface DailyProps {
  hourlyData: HourlyPoint[];
  day: number;
  selectedMonth: number;
  selectedYear: number;
}

export function SapFlowDailyChart({
  hourlyData,
  day,
  selectedMonth,
  selectedYear,
}: DailyProps) {
  if (hourlyData.length === 0) {
    return <ChartEmpty label="Flux de sève — pas de données ce jour" />;
  }

  const labels = hourlyData.map((h) => `${String(h.hour).padStart(2, "0")}h`);

  const data = {
    labels,
    datasets: [
      {
        label: "Flux de sève moy. (cm³/cm²/h)",
        data: hourlyData.map((h) => h.avgSapFlow),
        borderColor: "rgba(37, 99, 235, 1)",
        backgroundColor: "rgba(37, 99, 235, 0.2)",
        tension: 0.3,
        fill: true,
        pointRadius: 4,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: { display: false },
      title: {
        display: true,
        text: `Flux de sève — ${day} ${FRENCH_MONTHS[selectedMonth - 1]} ${selectedYear}`,
      },
    },
    scales: {
      y: { beginAtZero: true, title: { display: true, text: "cm³/cm²/h" } },
      x: { title: { display: true, text: "Heure" } },
    },
  };

  return <Line data={data} options={options as Parameters<typeof Line>[0]["options"]} />;
}

// ─── Placeholder vide ─────────────────────────────────────────────────────────

function ChartEmpty({ label }: { label: string }) {
  return (
    <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-sm text-[var(--muted-foreground)]">
      {label}
    </div>
  );
}
