/**
 * useSensorDetail.ts — Hook de données pour le dashboard dédié TreeTalker
 *
 * Gère tout le cycle de vie des données d'un capteur TreeTalker :
 *   - Sélection du mois et du jour consultés
 *   - Fetch des données via /api/sensors/[id]/data (plage mensuelle)
 *   - Mise en cache (SensorCacheContext) pour navigation instantanée
 *   - Pré-calcul des vues journalière et horaire côté client
 *
 * Données retournées par l'API (rawData) :
 *   thermal[]      — ThermalPoint enrichis du sapFlow pré-calculé
 *   environmental[] — EnvironmentalPoint (tAir, humidity, battery)
 *   dailyStats[]   — agrégats journaliers pré-calculés côté serveur
 *
 * CLIENT UNIQUEMENT — utilise des hooks React.
 */

"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useSensorCache } from "@/contexts/SensorCacheContext";
import { CACHE_CONFIG } from "@/lib/constants";
import type { ThermalPoint, EnvironmentalPoint } from "@/types/sensor";
import type { DailyStats } from "@/types/statistics";

// ─── Types internes ───────────────────────────────────────────────────────────

/**
 * ThermalPoint enrichi du flux de sève pré-calculé côté serveur.
 * Vient de rawData.thermal dans la réponse de l'adaptateur.
 */
export type ThermalPointWithSapFlow = ThermalPoint & { sapFlow?: number };

/** Point horaire calculé côté client depuis rawData.thermal */
export interface HourlyPoint {
  hour: number;
  avgSapFlow: number | null;
  avgTref0:   number | null;
  avgTheat0:  number | null;
  avgTref1:   number | null;
  count: number;
}

/** Ce que retourne le hook */
export interface SensorDetailResult {
  /* ── Données brutes du mois sélectionné ── */
  thermal: ThermalPointWithSapFlow[];
  environmental: EnvironmentalPoint[];
  dailyStats: DailyStats[];

  /* ── Données filtrées pour le jour sélectionné ── */
  dayThermal: ThermalPointWithSapFlow[];
  dayEnvironmental: EnvironmentalPoint[];
  hourlyData: HourlyPoint[];

  /* ── Navigation ── */
  selectedYear: number;
  selectedMonth: number; // 1–12
  selectedDay: number | null;
  setSelectedYear: (y: number) => void;
  setSelectedMonth: (m: number) => void;
  setSelectedDay: (d: number | null) => void;
  prevMonth: () => void;
  nextMonth: () => void;
  /** Faux si le mois précédent est avant le début des données disponibles */
  canGoPrev: boolean;
  /** Faux si le mois suivant est après la fin des données disponibles */
  canGoNext: boolean;

  /* ── Plage globale (toutes données disponibles) ── */
  globalDateRange: { start: Date; end: Date } | null;

  /* ── État ── */
  loading: boolean;
  error: string | null;
  lastUpdated: number | null;
  refetch: () => void;
}

// ─── Utilitaires locaux ───────────────────────────────────────────────────────

/** Moyenne d'un tableau de nombres (ignore les null/undefined). */
function avg(values: (number | undefined)[]): number | null {
  const valid = values.filter((v): v is number => v !== undefined && !isNaN(v));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

/**
 * Filtre un tableau de points par mois (0-indexé côté JS → 1-indexé côté hook).
 * Les timestamps en JSON sont des strings ISO → reconvertis en Date ici.
 */
function filterMonth<T extends { timestamp: Date | string }>(
  data: T[],
  year: number,
  month: number
): T[] {
  return data.filter((p) => {
    const d = new Date(p.timestamp);
    return d.getFullYear() === year && d.getMonth() + 1 === month;
  });
}

/**
 * Filtre par jour dans un tableau déjà filtré par mois.
 */
function filterDay<T extends { timestamp: Date | string }>(
  data: T[],
  day: number
): T[] {
  return data.filter((p) => new Date(p.timestamp).getDate() === day);
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * @param sensorDbId  Identifiant auto-incrémenté MySQL du capteur (params.id de la page)
 */
export function useSensorDetail(sensorDbId: number): SensorDetailResult {
  const cache = useSensorCache();

  /* ── Navigation ─────────────────────────────────────────────────────────── */
  const now = new Date();
  const [selectedYear,  setSelectedYear]  = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedDay,   setSelectedDay]   = useState<number | null>(null);

  /**
   * Période de départ (mois/année du premier rendu — c.-à-d. aujourd'hui).
   * L'auto-navigation n'est autorisée QUE si la période affichée correspond
   * encore à cette période initiale. Dès qu'on navigue (manuellement ou via
   * auto-nav), selectedYear/selectedMonth changent et la condition devient
   * fausse — l'auto-nav ne peut plus se déclencher.
   *
   * Après chaque auto-nav réussie, on invalide ce ref ({ year: -1 }) pour
   * bloquer tout redéclenchement même si l'utilisateur revient sur la période
   * initiale. Immune au double-montage de React Strict Mode : le ref persiste
   * à travers les deux cycles du Strict Mode.
   */
  const initialPeriodRef = useRef({ year: now.getFullYear(), month: now.getMonth() + 1 });

  /* ── Données brutes du mois (depuis le cache ou l'API) ──────────────────── */
  const [thermal,       setThermal]       = useState<ThermalPointWithSapFlow[]>([]);
  const [environmental, setEnvironmental] = useState<EnvironmentalPoint[]>([]);
  const [dailyStats,    setDailyStats]    = useState<DailyStats[]>([]);
  const [globalRange,   setGlobalRange]   = useState<{ start: Date; end: Date } | null>(null);
  const [loading,       setLoading]       = useState(false);
  const [error,         setError]         = useState<string | null>(null);
  const [lastUpdated,   setLastUpdated]   = useState<number | null>(null);
  const [fetchTick,     setFetchTick]     = useState(0); // incrémenté par refetch()

  /* Clé de cache pour le mois sélectionné */
  const cacheKey = `${sensorDbId}_${selectedYear}_${String(selectedMonth).padStart(2, "0")}`;

  /* ── Fetch du mois sélectionné ──────────────────────────────────────────── */
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      /* Vérification du cache */
      const cached = cache.getCachedData(cacheKey);
      if (cached) {
        const c = cached as {
          thermal: ThermalPointWithSapFlow[];
          environmental: EnvironmentalPoint[];
          dailyStats: DailyStats[];
          globalRange: { start: string; end: string } | null;
        };
        setThermal(c.thermal);
        setEnvironmental(c.environmental);
        setDailyStats(c.dailyStats);
        setGlobalRange(
          c.globalRange
            ? { start: new Date(c.globalRange.start), end: new Date(c.globalRange.end) }
            : null
        );
        setLastUpdated(cache.getLastUpdated(cacheKey));
        // Si un fetch précédent a été annulé (cancelled=true → setLoading(false) sauté),
        // loading peut être resté true. On le remet à false ici car les données sont prêtes.
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      // Quand on bascule vers un autre mois (auto-navigation), on ne doit pas
      // retirer le spinner : l'utilisateur verrait brièvement le mauvais mois vide.
      // Ce flag empêche le finally de mettre loading=false pendant ce saut.
      let autoNavigating = false;

      try {
        /* Plage du mois complet */
        const start = new Date(selectedYear, selectedMonth - 1, 1);
        const end   = new Date(selectedYear, selectedMonth,     0, 23, 59, 59);

        const url = `/api/sensors/${sensorDbId}/data` +
          `?startDate=${start.toISOString()}&endDate=${end.toISOString()}`;

        const res = await fetch(url);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? `HTTP ${res.status}`);
        }

        const result = await res.json();
        if (cancelled) return;

        /* Extraction de rawData (peuplé par TreeTalkerAdapter) */
        const raw = (result.rawData ?? {}) as {
          thermal?: ThermalPointWithSapFlow[];
          environmental?: EnvironmentalPoint[];
          dailyStats?: DailyStats[];
        };

        const th  = raw.thermal      ?? [];
        const env = raw.environmental ?? [];
        const ds  = raw.dailyStats   ?? [];

        /* Plage globale depuis le summary */
        const gr = result.summary?.globalDateRange
          ? {
              start: new Date(result.summary.globalDateRange.start),
              end:   new Date(result.summary.globalDateRange.end),
            }
          : null;

        setThermal(th);
        setEnvironmental(env);
        setDailyStats(ds);
        setGlobalRange(gr);

        // ── Auto-navigation vers la dernière période avec données ─────────────
        // Déclenché UNIQUEMENT si :
        //   1. Le mois affiché est vide (aucune donnée thermique ni environnementale)
        //   2. La plage globale est connue (gr !== null)
        //   3. On se trouve encore sur la période initiale (aujourd'hui)
        //      → dès qu'on navigue, selectedYear/Month ≠ initialPeriodRef → condition fausse
        //
        // Après déclenchement, on invalide initialPeriodRef ({ year: -1 }) pour
        // qu'un retour ultérieur sur la période initiale ne relance pas l'auto-nav.
        // Immunisé contre le double-montage de React Strict Mode : contrairement
        // à un flag booléen, on compare des valeurs de state qui ne changent pas
        // entre les deux cycles du Strict Mode.
        if (
          th.length === 0 && env.length === 0 && gr !== null &&
          selectedYear === initialPeriodRef.current.year &&
          selectedMonth === initialPeriodRef.current.month
        ) {
          const latestYear  = gr.end.getFullYear();
          const latestMonth = gr.end.getMonth() + 1;
          if (latestYear !== selectedYear || latestMonth !== selectedMonth) {
            initialPeriodRef.current = { year: -1, month: -1 }; // invalider pour ne plus se déclencher
            autoNavigating = true;
            setSelectedYear(latestYear);
            setSelectedMonth(latestMonth);
            return;
          }
        }

        /* Mise en cache */
        cache.setCachedData(cacheKey, {
          thermal: th,
          environmental: env,
          dailyStats: ds,
          globalRange: gr
            ? { start: gr.start.toISOString(), end: gr.end.toISOString() }
            : null,
        });
        setLastUpdated(Date.now());
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Erreur inconnue");
        }
      } finally {
        // Si auto-navigation en cours, garder loading=true : le fetch suivant l'enlèvera
        if (!cancelled && !autoNavigating) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sensorDbId, selectedYear, selectedMonth, fetchTick]);

  /* ── Vue journalière (filtrage côté client) ─────────────────────────────── */
  const dayThermal = useMemo(
    () => selectedDay !== null ? filterDay(filterMonth(thermal, selectedYear, selectedMonth), selectedDay) : [],
    [thermal, selectedYear, selectedMonth, selectedDay]
  );

  const dayEnvironmental = useMemo(
    () => selectedDay !== null ? filterDay(filterMonth(environmental, selectedYear, selectedMonth), selectedDay) : [],
    [environmental, selectedYear, selectedMonth, selectedDay]
  );

  /* ── Vue horaire (agrégats par heure depuis dayThermal) ─────────────────── */
  const hourlyData = useMemo((): HourlyPoint[] => {
    if (dayThermal.length === 0) return [];

    const byHour = new Map<number, ThermalPointWithSapFlow[]>();
    dayThermal.forEach((p) => {
      const h = new Date(p.timestamp).getHours();
      (byHour.get(h) ?? byHour.set(h, []).get(h)!).push(p);
    });

    return Array.from(byHour.entries())
      .sort(([a], [b]) => a - b)
      .map(([hour, pts]) => ({
        hour,
        avgSapFlow: avg(pts.map((p) => p.sapFlow)),
        avgTref0:   avg(pts.map((p) => p.tref0)),
        avgTheat0:  avg(pts.map((p) => p.theat0)),
        avgTref1:   avg(pts.map((p) => p.tref1)),
        count: pts.length,
      }));
  }, [dayThermal]);

  /* ── Bornes de navigation (basées sur globalRange) ─────────────────────── */

  /**
   * Vrai si on peut reculer d'un mois.
   *
   * Navigation libre tant que globalRange n'est pas connu (données pas encore
   * chargées ou erreur en cours). Dès qu'une période réussit, globalRange est
   * défini et devient la borne inférieure exacte.
   */
  const canGoPrev = useMemo(() => {
    if (!globalRange) return true;  // Plage inconnue → navigation libre
    const prevYear  = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
    const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
    const minYear   = globalRange.start.getFullYear();
    const minMonth  = globalRange.start.getMonth() + 1;
    return prevYear > minYear || (prevYear === minYear && prevMonth >= minMonth);
  }, [globalRange, selectedYear, selectedMonth]);

  /**
   * Vrai si le mois suivant n'est pas dans le futur.
   * La borne supérieure est toujours le mois courant (aujourd'hui) :
   * on ne peut jamais naviguer au-delà du mois en cours, quelle que soit
   * la date de fin des données.
   */
  const canGoNext = useMemo(() => {
    const today    = new Date();
    const maxYear  = today.getFullYear();
    const maxMonth = today.getMonth() + 1;
    const nextYear  = selectedMonth === 12 ? selectedYear + 1 : selectedYear;
    const nextMonth = selectedMonth === 12 ? 1 : selectedMonth + 1;
    return nextYear < maxYear || (nextYear === maxYear && nextMonth <= maxMonth);
  }, [selectedYear, selectedMonth]);

  /* ── Navigation mois ────────────────────────────────────────────────────── */

  // IMPORTANT : on calcule les nouvelles valeurs AVANT d'appeler les setters.
  // Mettre setSelectedYear() à l'intérieur d'un callback de setSelectedMonth()
  // provoque un double appel en React Strict Mode (développement), ce qui ferait
  // sauter l'année de +2 au lieu de +1.
  //
  // La navigation manuelle invalide automatiquement l'auto-nav car elle change
  // selectedYear/selectedMonth → plus jamais égaux à initialPeriodRef.
  const prevMonth = useCallback(() => {
    if (!canGoPrev) return;
    setSelectedDay(null);
    const newMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
    const newYear  = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
    setSelectedMonth(newMonth);
    setSelectedYear(newYear);
  }, [canGoPrev, selectedMonth, selectedYear]);

  const nextMonth = useCallback(() => {
    if (!canGoNext) return;
    setSelectedDay(null);
    const newMonth = selectedMonth === 12 ? 1 : selectedMonth + 1;
    const newYear  = selectedMonth === 12 ? selectedYear + 1 : selectedYear;
    setSelectedMonth(newMonth);
    setSelectedYear(newYear);
  }, [canGoNext, selectedMonth, selectedYear]);

  const refetch = useCallback(() => {
    cache.clearCache(String(sensorDbId));
    setFetchTick((t) => t + 1);
  }, [cache, sensorDbId]);

  const handleSetSelectedMonth = useCallback((m: number) => {
    setSelectedDay(null);
    setSelectedMonth(m);
  }, []);

  const handleSetSelectedYear = useCallback((y: number) => {
    setSelectedDay(null);
    setSelectedYear(y);
  }, []);

  /* ── Préchargement des mois adjacents ───────────────────────────────────── */
  // Déclenché automatiquement 2 secondes après chaque chargement réussi.
  // Peuple silencieusement le cache LocalStorage pour le mois précédent et
  // le mois suivant, de sorte que la navigation ‹ / › soit instantanée.
  //
  // silentFetch est défini à l'intérieur de l'effet (pas de useCallback) pour
  // capturer les valeurs courantes de `sensorDbId` et `cache` sans les lister
  // dans les dépendances — même motif que le useEffect principal (load).
  useEffect(() => {
    // Attendre un chargement réussi ET que globalRange soit connu
    if (!lastUpdated || loading || !globalRange) return;

    /**
     * Appelle l'API pour (year, month) et stocke le résultat dans le cache.
     * Aucune mise à jour de state — l'utilisateur ne voit rien se passer.
     */
    const silentFetch = async (year: number, month: number) => {
      const key = `${sensorDbId}_${year}_${String(month).padStart(2, "0")}`;

      // Éviter un fetch inutile si le mois est déjà en cache
      if (cache.isCacheValid(key)) return;

      try {
        const start = new Date(year, month - 1, 1);
        const end   = new Date(year, month,     0, 23, 59, 59);

        const url = `/api/sensors/${sensorDbId}/data` +
          `?startDate=${start.toISOString()}&endDate=${end.toISOString()}`;

        const res = await fetch(url);
        if (!res.ok) return; // Échec silencieux : pas d'erreur affichée

        const result = await res.json();
        const raw = (result.rawData ?? {}) as {
          thermal?:       ThermalPointWithSapFlow[];
          environmental?: EnvironmentalPoint[];
          dailyStats?:    DailyStats[];
        };

        // Conserver la plage globale telle quelle (chaînes ISO, comme le cache principal)
        const gr = result.summary?.globalDateRange
          ? {
              start: result.summary.globalDateRange.start as string,
              end:   result.summary.globalDateRange.end   as string,
            }
          : null;

        cache.setCachedData(key, {
          thermal:       raw.thermal       ?? [],
          environmental: raw.environmental ?? [],
          dailyStats:    raw.dailyStats    ?? [],
          globalRange:   gr,
        });
      } catch {
        // Erreur silencieuse : le préchargement est une optimisation, pas critique
      }
    };

    const preloadTimer = setTimeout(() => {
      // ── Mois précédent ────────────────────────────────────────────────────
      const prevYear  = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
      const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;

      // Ne précharger que si ce mois est dans la plage de données disponibles.
      // Si prevMonthStart < globalRange.start, aucune donnée n'y existe.
      const prevMonthStart = new Date(prevYear, prevMonth - 1, 1);
      if (prevMonthStart >= globalRange.start) {
        silentFetch(prevYear, prevMonth);
      }

      // ── Mois suivant ──────────────────────────────────────────────────────
      setTimeout(() => {
        const nextYear  = selectedMonth === 12 ? selectedYear + 1 : selectedYear;
        const nextMonth = selectedMonth === 12 ? 1 : selectedMonth + 1;

        // Ne pas précharger un mois dans le futur (cohérent avec canGoNext)
        const today          = new Date();
        const nextMonthStart = new Date(nextYear, nextMonth - 1, 1);
        if (nextMonthStart <= today) {
          silentFetch(nextYear, nextMonth);
        }
      }, CACHE_CONFIG.PRELOAD_BETWEEN_MONTHS_MS);
    }, CACHE_CONFIG.PRELOAD_INITIAL_DELAY_MS);

    return () => clearTimeout(preloadTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastUpdated, loading, globalRange, selectedYear, selectedMonth]);

  return {
    thermal,
    environmental,
    dailyStats,
    dayThermal,
    dayEnvironmental,
    hourlyData,
    selectedYear,
    selectedMonth,
    selectedDay,
    setSelectedYear: handleSetSelectedYear,
    setSelectedMonth: handleSetSelectedMonth,
    setSelectedDay,
    prevMonth,
    nextMonth,
    canGoPrev,
    canGoNext,
    globalDateRange: globalRange,
    loading,
    error,
    lastUpdated,
    refetch,
  };
}
