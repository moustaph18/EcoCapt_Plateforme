/**
 * HourSelector.tsx — Grille de sélection d'heure pour l'onglet Données
 *
 * Affiche 24 boutons (00h–23h). Chaque bouton indique si l'heure contient
 * des données. L'heure sélectionnée est mise en évidence. Un clic sur une
 * heure déjà sélectionnée la désélectionne (retour à "toute la journée").
 */

"use client";

// ─── Props ────────────────────────────────────────────────────────────────────

interface HourSelectorProps {
  /** Heures qui contiennent au moins un point de mesure */
  hoursWithData: Set<number>;
  /** Heure sélectionnée, null = toute la journée */
  selectedHour: number | null;
  /** Appelé avec la nouvelle heure, ou null pour désélectionner */
  onSelectHour: (hour: number | null) => void;
}

// ─── Composant ────────────────────────────────────────────────────────────────

export function HourSelector({
  hoursWithData,
  selectedHour,
  onSelectHour,
}: HourSelectorProps) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
          Sélectionner une heure
        </p>
        {selectedHour !== null && (
          /* Bouton pour revenir à la vue "toute la journée" */
          <button
            onClick={() => onSelectHour(null)}
            className="cursor-pointer text-xs text-[var(--primary)] hover:underline"
          >
            Toute la journée
          </button>
        )}
      </div>

      <div className="grid grid-cols-6 gap-1 sm:grid-cols-8 md:grid-cols-12">
        {Array.from({ length: 24 }, (_, h) => {
          const hasData    = hoursWithData.has(h);
          const isSelected = selectedHour === h;

          return (
            <button
              key={h}
              onClick={() => onSelectHour(isSelected ? null : h)}
              disabled={!hasData}
              title={hasData ? `${String(h).padStart(2, "0")}h — données disponibles` : `${String(h).padStart(2, "0")}h — aucune donnée`}
              className={[
                "rounded px-1.5 py-1 text-xs font-mono transition-colors",
                isSelected
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : hasData
                  ? "cursor-pointer bg-[var(--muted)] text-[var(--foreground)] hover:bg-[var(--primary)]/20"
                  : "cursor-not-allowed bg-transparent text-[var(--muted-foreground)] opacity-30",
              ].join(" ")}
            >
              {String(h).padStart(2, "0")}h
            </button>
          );
        })}
      </div>
    </div>
  );
}
