/**
 * useSensorList.ts — Hook de récupération de la liste des capteurs
 *
 * Appelle GET /api/sensors et retourne la liste des capteurs enregistrés.
 * Utilisé par la page d'accueil pour afficher la liste et déclencher un refetch
 * après l'ajout d'un nouveau capteur.
 *
 * CLIENT UNIQUEMENT — utilise useState et useEffect.
 */

"use client";

import { useState, useEffect, useCallback } from "react";

/**
 * Représentation client-side d'un capteur (correspond au JSON retourné par /api/sensors).
 * Les dates sont des strings ISO (la sérialisation JSON transforme les Date en string).
 */
export interface SensorListItem {
  id: number;
  sensorId: string;
  sensorType: string;
  name: string;
  dataUrl: string;
  location: string | null;
  params: Record<string, unknown>;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface UseSensorListResult {
  /** Liste des capteurs enregistrés en base */
  sensors: SensorListItem[];
  /** Vrai pendant le chargement initial et les rechargements */
  loading: boolean;
  /** Message d'erreur si le fetch a échoué, null sinon */
  error: string | null;
  /** Déclenche un nouveau fetch de la liste */
  refetch: () => Promise<void>;
}

/**
 * Récupère la liste complète des capteurs depuis l'API.
 *
 * @example
 *   const { sensors, loading, error, refetch } = useSensorList();
 */
export function useSensorList(): UseSensorListResult {
  const [sensors, setSensors] = useState<SensorListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSensors = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/sensors");
      if (!res.ok) {
        throw new Error(`Erreur HTTP ${res.status} en récupérant la liste des capteurs`);
      }
      setSensors(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSensors();
  }, [fetchSensors]);

  return { sensors, loading, error, refetch: fetchSensors };
}
