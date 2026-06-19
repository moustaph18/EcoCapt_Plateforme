/**
 * EditSensorModal.tsx — Formulaire de modification d'un capteur existant
 *
 * Permet de mettre à jour les champs modifiables d'un capteur :
 *   - Nom, URL distante, localisation, notes
 *   - Paramètres spécifiques au type (ex: localFilePath pour TreeTalker)
 *
 * sensorId et sensorType sont affichés en lecture seule (non modifiables).
 *
 * Envoie PATCH /api/sensors/:id et appelle onSuccess après la mise à jour.
 * Récupère les champs spécifiques au type via GET /api/adapters.
 */

"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SensorListItem } from "@/hooks/useSensorList";

// ─── Types locaux ─────────────────────────────────────────────────────────────

/** Description d'un champ de formulaire propre à un type de capteur */
interface FieldConfig {
  name: string;
  label: string;
  type: "text" | "url" | "number" | "select" | "textarea";
  defaultValue?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
}

/** Configuration d'un type retournée par /api/adapters */
interface AdapterInfo {
  sensorType: string;
  config: {
    displayName: string;
    description: string;
    dashboardType: "generic" | "dedicated";
    fields: FieldConfig[];
  };
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface EditSensorModalProps {
  /** Capteur à modifier */
  sensor: SensorListItem;
  /** Appelé après une mise à jour réussie (déclenche un refetch de la liste) */
  onSuccess: () => void;
}

// ─── Composant ────────────────────────────────────────────────────────────────

/**
 * Bouton + modal pour modifier un capteur existant.
 * Les valeurs actuelles du capteur pré-remplissent le formulaire.
 */
export function EditSensorModal({ sensor, onSuccess }: EditSensorModalProps) {
  const [open, setOpen] = useState(false);
  const [adapterFields, setAdapterFields] = useState<FieldConfig[]>([]);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // ── Pré-remplissage et chargement des champs de l'adaptateur ──────────────
  const handleOpenChange = async (isOpen: boolean) => {
    setOpen(isOpen);
    if (isOpen) {
      // Pré-remplir les champs communs
      const p = sensor.params ?? {};
      setFormData({
        name:          sensor.name,
        dataUrl:       sensor.dataUrl ?? "",
        location:      sensor.location ?? "",
        notes:         sensor.notes ?? "",
        // localFilePath est un champ commun stocké dans params
        localFilePath: typeof p.localFilePath === "string" ? p.localFilePath : "",
        // Autres champs spécifiques au type (préfixés param_)
        ...Object.fromEntries(
          Object.entries(p)
            .filter(([k]) => k !== "localFilePath")
            .map(([k, v]) => [
              `param_${k}`,
              typeof v === "string" ? v : String(v ?? ""),
            ])
        ),
      });

      // Charger les champs spécifiques au type depuis /api/adapters
      try {
        const res = await fetch("/api/adapters");
        if (res.ok) {
          const list: AdapterInfo[] = await res.json();
          const found = list.find((a) => a.sensorType === sensor.sensorType);
          setAdapterFields(found?.config.fields ?? []);
        }
      } catch {
        // Erreur silencieuse : les champs spécifiques ne s'afficheront pas
      }
    }
    if (!isOpen) {
      setSubmitError(null);
    }
  };

  // ── Mise à jour d'un champ ─────────────────────────────────────────────────
  const setField = (name: string, value: string) =>
    setFormData((prev) => ({ ...prev, [name]: value }));

  // ── Soumission du formulaire ───────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);

    try {
      // Reconstruire les params
      const params: Record<string, string> = {};

      // localFilePath — champ commun à tous les types
      if (formData.localFilePath && formData.localFilePath.trim() !== "") {
        params.localFilePath = formData.localFilePath.trim();
      }

      // Champs spécifiques au type (préfixés param_)
      adapterFields.forEach((field) => {
        const val = formData[`param_${field.name}`];
        if (val !== undefined && val !== "") {
          params[field.name] = val;
        }
      });

      const body: Record<string, unknown> = {
        name:     formData.name     ?? sensor.name,
        dataUrl:  formData.dataUrl  ?? "",
        location: formData.location || null,
        notes:    formData.notes    || null,
        params,
      };

      const res = await fetch(`/api/sensors/${sensor.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error ?? `Erreur HTTP ${res.status}`);
      }

      setOpen(false);
      onSuccess();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button className="cursor-pointer rounded-md border border-[var(--border)] px-3 py-1 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--muted)]">
          Modifier
        </button>
      </DialogTrigger>

      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Modifier le capteur</DialogTitle>
        </DialogHeader>

        {/* Infos non modifiables */}
        <div className="rounded-md bg-[var(--muted)] p-3 text-xs text-[var(--muted-foreground)]">
          <span className="font-semibold">Type :</span>{" "}
          <span className="font-mono">{sensor.sensorType}</span>
          {"  ·  "}
          <span className="font-semibold">ID physique :</span>{" "}
          <span className="font-mono">{sensor.sensorId}</span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-1">
          {/* ── Nom ────────────────────────────────────────────────────────── */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-name">Nom du capteur *</Label>
            <Input
              id="edit-name"
              value={formData.name ?? ""}
              onChange={(e) => setField("name", e.target.value)}
              required
            />
          </div>

          {/* ── URL distante ────────────────────────────────────────────────── */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-dataUrl">URL distante</Label>
            <Input
              id="edit-dataUrl"
              type="text"
              placeholder="Laisser vide pour mode local uniquement"
              value={formData.dataUrl ?? ""}
              onChange={(e) => setField("dataUrl", e.target.value)}
            />
          </div>

          {/* ── Fichier local de secours ─────────────────────────────────────── */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-localFilePath">Fichier de données local</Label>
            <Input
              id="edit-localFilePath"
              placeholder="Ex : C:/données/capteur.txt"
              value={formData.localFilePath ?? ""}
              onChange={(e) => setField("localFilePath", e.target.value)}
            />
            <p className="text-xs text-[var(--muted-foreground)]">
              Chemin absolu vers le fichier utilisé si l&apos;URL distante est inaccessible.
            </p>
          </div>

          {/* ── Localisation ─────────────────────────────────────────────────── */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-location">Localisation</Label>
            <Input
              id="edit-location"
              placeholder="Ex : Forêt communale — parcelle 12"
              value={formData.location ?? ""}
              onChange={(e) => setField("location", e.target.value)}
            />
          </div>

          {/* ── Champs spécifiques au type (ex: localFilePath) ───────────────── */}
          {adapterFields.map((field) => (
            <div key={field.name} className="flex flex-col gap-1.5">
              <Label htmlFor={`edit-param_${field.name}`}>
                {field.label}
                {field.required ? " *" : ""}
              </Label>
              <Input
                id={`edit-param_${field.name}`}
                type="text"
                placeholder={field.defaultValue ?? ""}
                value={formData[`param_${field.name}`] ?? ""}
                onChange={(e) => setField(`param_${field.name}`, e.target.value)}
                required={field.required}
              />
              {field.hint && (
                <p className="text-xs text-[var(--muted-foreground)]">{field.hint}</p>
              )}
            </div>
          ))}

          {/* ── Notes ──────────────────────────────────────────────────────── */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-notes">Notes</Label>
            <Input
              id="edit-notes"
              placeholder="Optionnel"
              value={formData.notes ?? ""}
              onChange={(e) => setField("notes", e.target.value)}
            />
          </div>

          {/* ── Erreur de soumission ────────────────────────────────────────── */}
          {submitError && (
            <p className="text-sm text-[var(--destructive)]">{submitError}</p>
          )}

          <Button type="submit" disabled={submitting} className="w-full mt-1">
            {submitting ? "Enregistrement…" : "Enregistrer les modifications"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
