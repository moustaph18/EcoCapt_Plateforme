/**
 * SensorCacheContext.tsx — Cache localStorage multi-capteurs
 *
 * Fournit un cache LRU en localStorage pour les données de capteurs.
 * Deux niveaux de stockage :
 *   1. Mémoire (Map) — instantané, durée de vie = session
 *   2. localStorage  — persistant entre les rechargements, TTL = 1 heure
 *
 * Clé de cache : chaîne libre passée par le consommateur (ex: "84245000_2025_01")
 * Les clés sont préfixées par CACHE_CONFIG.KEY_PREFIX pour éviter les collisions.
 *
 * Éviction LRU : quand MAX_CACHE_ENTRIES est atteint, l'entrée la plus ancienne
 * est supprimée du localStorage avant d'écrire la nouvelle.
 *
 * CLIENT UNIQUEMENT — enveloppe les composants dans le layout.
 */

"use client";

import React, {
  createContext,
  useContext,
  useCallback,
  useRef,
} from "react";
import { CACHE_CONFIG } from "@/lib/constants";

// ─── Types ────────────────────────────────────────────────────────────────────

interface CacheEntry {
  /** Horodatage Unix (ms) de la mise en cache */
  timestamp: number;
  /** Données sérialisables (JSON) */
  data: unknown;
}

interface SensorCacheContextType {
  /** Lit une entrée du cache (mémoire ou localStorage). Retourne null si absente ou expirée. */
  getCachedData: (key: string) => unknown | null;
  /** Écrit une entrée dans le cache (mémoire + localStorage, avec éviction LRU). */
  setCachedData: (key: string, data: unknown) => void;
  /** Vide le cache. Si sensorId est fourni, ne supprime que les clés de ce capteur. */
  clearCache: (sensorId?: string) => void;
  /** Indique si une clé est présente et non expirée. */
  isCacheValid: (key: string) => boolean;
  /** Retourne le timestamp de la dernière mise à jour pour une clé. null si absente. */
  getLastUpdated: (key: string) => number | null;
}

// ─── Contexte ─────────────────────────────────────────────────────────────────

const SensorCacheContext = createContext<SensorCacheContextType | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

/** Enveloppe les composants qui ont besoin du cache. À placer dans layout.tsx. */
export function SensorCacheProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  /** Cache mémoire : évite les lectures localStorage répétées dans la même session */
  const memCache = useRef<Map<string, CacheEntry>>(new Map());

  // ── Clé localStorage ────────────────────────────────────────────────────────
  const storageKey = (key: string) => CACHE_CONFIG.KEY_PREFIX + key;

  // ── Lecture ─────────────────────────────────────────────────────────────────
  const getCachedData = useCallback((key: string): unknown | null => {
    /* 1. Mémoire */
    const mem = memCache.current.get(key);
    if (mem && Date.now() - mem.timestamp < CACHE_CONFIG.MAX_AGE_MS) {
      return mem.data;
    }

    /* 2. localStorage */
    try {
      const raw = localStorage.getItem(storageKey(key));
      if (!raw) return null;

      const entry: CacheEntry = JSON.parse(raw);
      if (Date.now() - entry.timestamp > CACHE_CONFIG.MAX_AGE_MS) {
        localStorage.removeItem(storageKey(key));
        return null;
      }

      // Réchauffe le cache mémoire
      memCache.current.set(key, entry);
      return entry.data;
    } catch {
      return null;
    }
  }, []);

  // ── Écriture ────────────────────────────────────────────────────────────────
  const setCachedData = useCallback((key: string, data: unknown) => {
    const entry: CacheEntry = { timestamp: Date.now(), data };

    /* Toujours écrire en mémoire */
    memCache.current.set(key, entry);

    /* localStorage avec éviction LRU */
    try {
      const prefix = CACHE_CONFIG.KEY_PREFIX;
      const allKeys = Object.keys(localStorage).filter((k) =>
        k.startsWith(prefix)
      );

      /* Éviction : supprime la plus ancienne si on dépasse MAX_CACHE_ENTRIES */
      if (allKeys.length >= CACHE_CONFIG.MAX_CACHE_ENTRIES) {
        const sorted = allKeys
          .map((k) => {
            try {
              const e: CacheEntry = JSON.parse(localStorage.getItem(k) ?? "{}");
              return { k, ts: e.timestamp ?? 0 };
            } catch {
              return { k, ts: 0 };
            }
          })
          .sort((a, b) => a.ts - b.ts);

        localStorage.removeItem(sorted[0].k);
      }

      localStorage.setItem(storageKey(key), JSON.stringify(entry));
    } catch {
      /* QuotaExceededError — silencieux, le cache mémoire reste fonctionnel */
    }
  }, []);

  // ── Invalidation ─────────────────────────────────────────────────────────────
  const clearCache = useCallback((sensorId?: string) => {
    memCache.current.clear();
    try {
      Object.keys(localStorage)
        .filter(
          (k) =>
            k.startsWith(CACHE_CONFIG.KEY_PREFIX) &&
            (!sensorId || k.includes(sensorId))
        )
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* Ignore */
    }
  }, []);

  // ── Validité ─────────────────────────────────────────────────────────────────
  const isCacheValid = useCallback(
    (key: string) => getCachedData(key) !== null,
    [getCachedData]
  );

  // ── Timestamp ────────────────────────────────────────────────────────────────
  const getLastUpdated = useCallback((key: string): number | null => {
    const mem = memCache.current.get(key);
    if (mem) return mem.timestamp;
    try {
      const raw = localStorage.getItem(storageKey(key));
      if (!raw) return null;
      const entry: CacheEntry = JSON.parse(raw);
      return entry.timestamp ?? null;
    } catch {
      return null;
    }
  }, []);

  return (
    <SensorCacheContext.Provider
      value={{ getCachedData, setCachedData, clearCache, isCacheValid, getLastUpdated }}
    >
      {children}
    </SensorCacheContext.Provider>
  );
}

// ─── Hook consommateur ────────────────────────────────────────────────────────

/** Accès au cache depuis n'importe quel composant enfant du Provider. */
export function useSensorCache(): SensorCacheContextType {
  const ctx = useContext(SensorCacheContext);
  if (!ctx) {
    throw new Error(
      "useSensorCache doit être utilisé à l'intérieur d'un SensorCacheProvider."
    );
  }
  return ctx;
}
