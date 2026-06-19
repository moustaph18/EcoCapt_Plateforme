/**
 * NavigationControls.tsx — Contrôles de navigation mois / jour pour TreeTalker
 *
 * Barre de navigation affichant le mois courant avec boutons précédent/suivant.
 * Si un jour est sélectionné, affiche également le retour "vue mensuelle".
 */

"use client";

import { FRENCH_MONTHS } from "@/lib/constants";

interface NavigationControlsProps {
  selectedYear: number;
  selectedMonth: number; // 1–12
  selectedDay: number | null;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onClearDay: () => void;
  loading?: boolean;
  /** Faux si le mois précédent est hors de la plage des données disponibles */
  canGoPrev?: boolean;
  /** Faux si le mois suivant est hors de la plage des données disponibles */
  canGoNext?: boolean;
}

export function NavigationControls({
  selectedYear,
  selectedMonth,
  selectedDay,
  onPrevMonth,
  onNextMonth,
  onClearDay,
  loading = false,
  canGoPrev = true,
  canGoNext = true,
}: NavigationControlsProps) {
  const monthName = FRENCH_MONTHS[selectedMonth - 1];

  return (
    <div className="flex items-center gap-3 flex-wrap">
      {/* Bouton Mois précédent — désactivé si hors plage ou chargement */}
      <button
        onClick={onPrevMonth}
        disabled={loading || !canGoPrev}
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-40 disabled:cursor-not-allowed"
        aria-label="Mois précédent"
      >
        ‹
      </button>

      {/* Titre du mois */}
      <span className="min-w-32 text-center font-medium text-[var(--foreground)]">
        {monthName} {selectedYear}
      </span>

      {/* Bouton Mois suivant — désactivé si hors plage ou chargement */}
      <button
        onClick={onNextMonth}
        disabled={loading || !canGoNext}
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-40 disabled:cursor-not-allowed"
        aria-label="Mois suivant"
      >
        ›
      </button>

      {/* Indicateur jour sélectionné + retour */}
      {selectedDay !== null && (
        <div className="flex items-center gap-2 ml-2">
          <span className="text-sm text-[var(--muted-foreground)]">
            — Jour {selectedDay}
          </span>
          <button
            onClick={onClearDay}
            className="cursor-pointer rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--muted)]"
          >
            Vue mensuelle
          </button>
        </div>
      )}

      {loading && (
        <span className="ml-2 text-xs text-[var(--muted-foreground)] animate-pulse">
          Chargement…
        </span>
      )}
    </div>
  );
}
