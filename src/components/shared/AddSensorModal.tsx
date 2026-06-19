/**
 * AddSensorModal.tsx — Formulaire d'ajout d'un capteur
 *
 * Modal accessible via un bouton "Ajouter un capteur" sur la page d'accueil.
 *
 * Workflow :
 *   1. L'utilisateur ouvre le modal → fetch /api/adapters (types avec adaptateur)
 *   2. Le select affiche TOUS les types du catalogue (SENSOR_TYPE_CATALOG)
 *      → les types avec adaptateur sont marqués d'un astérisque (*)
 *   3. Sélectionne un type → les champs communs apparaissent
 *   4. Si le type a un adaptateur → les champs spécifiques s'ajoutent en plus
 *   5. Soumet → POST /api/sensors (params vide si pas d'adaptateur)
 *   6. onSuccess() est appelé (déclenche un refetch de la liste)
 */

"use client";

import { useState } from "react";
import { SENSOR_TYPE_CATALOG } from "@/lib/constants";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// ─── Types locaux (évite d'importer depuis le code serveur) ─────────────────

/**
 * Description d'un champ de formulaire propre à un type de capteur.
 * Correspond à SensorFieldConfig dans ISensorAdapter.ts, dupliqué ici
 * pour éviter d'importer du code serveur dans un composant client.
 */
interface FieldConfig {
  name: string;
  label: string;
  type: "text" | "url" | "number" | "select" | "textarea";
  defaultValue?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
}

/** Configuration d'un type de capteur retournée par /api/adapters */
interface AdapterInfo {
  sensorType: string;
  config: {
    displayName: string;
    description: string;
    dashboardType: "generic" | "dedicated";
    fields: FieldConfig[];
  };
}

interface AddSensorModalProps {
  /** Appelé après un ajout réussi pour déclencher un rechargement de la liste */
  onSuccess: () => void;
}

/**
 * Modal de création d'un capteur avec formulaire dynamique.
 * Les champs spécifiques au type apparaissent après la sélection du type.
 */
export function AddSensorModal({ onSuccess }: AddSensorModalProps) {
  const [open, setOpen] = useState(false);
  const [adapters, setAdapters] = useState<AdapterInfo[]>([]);
  const [selectedType, setSelectedType] = useState<string>("");
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // ── Chargement des adaptateurs à l'ouverture du modal ─────────────────────
  const handleOpenChange = async (isOpen: boolean) => {
    setOpen(isOpen);
    if (isOpen && adapters.length === 0) {
      try {
        const res = await fetch("/api/adapters");
        if (res.ok) setAdapters(await res.json());
      } catch {
        // Erreur silencieuse : le select sera vide
      }
    }
    // Réinitialiser le formulaire à la fermeture
    if (!isOpen) {
      setSelectedType("");
      setFormData({});
      setSubmitError(null);
    }
  };

  const selectedAdapter = adapters.find((a) => a.sensorType === selectedType);

  // ── Mise à jour d'un champ ─────────────────────────────────────────────────
  const setField = (name: string, value: string) =>
    setFormData((prev) => ({ ...prev, [name]: value }));

  // ── Soumission du formulaire ───────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedType) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      // Les champs spécifiques au type vont dans `params`
      const params: Record<string, string> = {};

      // Fichier local de secours — champ commun à tous les types, stocké dans params
      if (formData.localFilePath && formData.localFilePath.trim() !== "") {
        params.localFilePath = formData.localFilePath.trim();
      }

      // Champs supplémentaires propres au type (définis par l'adaptateur)
      selectedAdapter?.config.fields.forEach((field) => {
        const val = formData[`param_${field.name}`];
        if (val !== undefined && val !== "") {
          params[field.name] = val;
        }
      });

      const body = {
        sensorId:   formData.sensorId   ?? "",
        sensorType: selectedType,
        name:       formData.name        ?? "",
        dataUrl:    formData.dataUrl     ?? "",
        location:   formData.location    || undefined,
        notes:      formData.notes       || undefined,
        params,
      };

      const res = await fetch("/api/sensors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error ?? `Erreur HTTP ${res.status}`);
      }

      setOpen(false);
      setSelectedType("");
      setFormData({});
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
        <Button>+ Ajouter un capteur</Button>
      </DialogTrigger>

      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ajouter un capteur</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-2">
          {/* ── Type de capteur ────────────────────────────────────────────── */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sensorType">Type de capteur *</Label>
            <Select value={selectedType} onValueChange={setSelectedType}>
              <SelectTrigger id="sensorType">
                <SelectValue placeholder="Choisir un type…" />
              </SelectTrigger>
              <SelectContent>
                {/* Tous les types connus du catalogue, adaptateur ou non */}
                {SENSOR_TYPE_CATALOG.map((cat) => {
                  const hasAdapter = adapters.some(
                    (a) => a.sensorType === cat.sensorType
                  );
                  return (
                    <SelectItem key={cat.sensorType} value={cat.sensorType}>
                      {cat.displayName}
                      {hasAdapter ? " *" : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            {/* Légende de l'astérisque */}
            <p className="text-xs text-[var(--muted-foreground)]">
              * indique que ce type de capteur dispose déjà d&apos;un adaptateur.
            </p>

            {/* Description du type sélectionné (si adaptateur disponible) */}
            {selectedAdapter && (
              <p className="text-xs text-[var(--muted-foreground)] italic">
                {selectedAdapter.config.description}
              </p>
            )}
          </div>

          {/* ── Champs communs (affichés dès qu'un type est sélectionné) ───── */}
          {selectedType && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sensorId">Identifiant physique *</Label>
                <Input
                  id="sensorId"
                  placeholder="Ex : 84245000"
                  value={formData.sensorId ?? ""}
                  onChange={(e) => setField("sensorId", e.target.value)}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="name">Nom du capteur *</Label>
                <Input
                  id="name"
                  placeholder="Ex : TreeTalker — Chêne A"
                  value={formData.name ?? ""}
                  onChange={(e) => setField("name", e.target.value)}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dataUrl">URL distante</Label>
                <Input
                  id="dataUrl"
                  type="url"
                  placeholder="Laisser vide pour utiliser le fichier local"
                  value={formData.dataUrl ?? ""}
                  onChange={(e) => setField("dataUrl", e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="location">Localisation</Label>
                <Input
                  id="location"
                  placeholder="Ex : Forêt communale — parcelle 12"
                  value={formData.location ?? ""}
                  onChange={(e) => setField("location", e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="localFilePath">Fichier de données local</Label>
                <Input
                  id="localFilePath"
                  placeholder="Ex : C:/données/capteur.txt"
                  value={formData.localFilePath ?? ""}
                  onChange={(e) => setField("localFilePath", e.target.value)}
                />
                <p className="text-xs text-[var(--muted-foreground)]">
                  Chemin absolu vers le fichier utilisé si l&apos;URL distante est inaccessible.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="notes">Notes</Label>
                <textarea
                  id="notes"
                  rows={3}
                  placeholder="Observations, contexte, informations complémentaires…"
                  value={formData.notes ?? ""}
                  onChange={(e) => setField("notes", e.target.value)}
                  className="rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] resize-none"
                />
              </div>

              {/* ── Champs spécifiques au type ──────────────────────────────── */}
              {selectedAdapter?.config.fields.map((field) => (
                <div key={field.name} className="flex flex-col gap-1.5">
                  <Label htmlFor={`param_${field.name}`}>
                    {field.label}
                    {field.required ? " *" : ""}
                  </Label>

                  {field.type === "select" && field.options ? (
                    <Select
                      value={formData[`param_${field.name}`] ?? (field.defaultValue ?? "")}
                      onValueChange={(v) => setField(`param_${field.name}`, v)}
                    >
                      <SelectTrigger id={`param_${field.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {field.options.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id={`param_${field.name}`}
                      type={field.type === "number" ? "number" : "text"}
                      placeholder={field.defaultValue ?? ""}
                      value={formData[`param_${field.name}`] ?? ""}
                      onChange={(e) => setField(`param_${field.name}`, e.target.value)}
                      required={field.required}
                    />
                  )}

                  {field.hint && (
                    <p className="text-xs text-[var(--muted-foreground)]">{field.hint}</p>
                  )}
                </div>
              ))}

              {/* ── Erreur de soumission ────────────────────────────────────── */}
              {submitError && (
                <p className="text-sm text-[var(--destructive)]">{submitError}</p>
              )}

              <Button type="submit" disabled={submitting} className="w-full mt-1">
                {submitting ? "Ajout en cours…" : "Ajouter le capteur"}
              </Button>
            </>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
