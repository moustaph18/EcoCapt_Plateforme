/**
 * fetchSource.ts — Récupération de données avec support fichier local
 *
 * Utilisé par tous les adaptateurs pour récupérer le contenu brut
 * d'une source de données.
 *
 * Trois modes de fonctionnement, déterminés automatiquement :
 *
 *   Mode LOCAL (dataUrl vide ou absent) :
 *     → Lecture directe du fichier local, sans tentative réseau.
 *     → Utile quand la source distante n'est pas accessible.
 *     → Configurer params.localFilePath dans la fiche du capteur.
 *     → Exemple : { localFilePath: "C:\\xampp\\htdocs\\ecocapt_plateforme\\data (1).txt" }
 *
 *   Mode DISTANT avec fallback (dataUrl ET localFilePath fournis) :
 *     1. Tentative fetch sur l'URL distante (timeout FETCH_TIMEOUT_MS)
 *     2. Si échec → lecture du fichier local de secours
 *
 *   Mode DISTANT seul (dataUrl fourni, pas de localFilePath) :
 *     → Fetch uniquement, erreur si inaccessible.
 *
 * Note : Node.js gère nativement les chemins Windows (C:\...) et les espaces
 * dans les noms de fichiers — aucun traitement spécial requis.
 */

import { readFile } from "fs/promises";
import { FETCH_TIMEOUT_MS } from "@/lib/constants";
import { logger } from "@/lib/logger";

/**
 * Récupère le contenu brut depuis une URL distante.
 * Lève une erreur si le timeout est dépassé ou si la réponse n'est pas OK.
 */
async function fetchFromUrl(url: string): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    logger.api(`Fetch source distante : ${url}`);
    const response = await fetch(url, { signal: controller.signal });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }

    return await response.text();
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Lit le contenu brut depuis un fichier local.
 * Gère les chemins Windows (C:\...\data (1).txt) et Unix (/data/...).
 * Les espaces dans les noms de fichiers sont supportés nativement par Node.js.
 *
 * @param filePath Chemin absolu vers le fichier
 * @param label    Description pour les logs (ex: "fichier local de secours")
 */
async function fetchFromFile(filePath: string, label = "fichier local"): Promise<string> {
  logger.api(`Lecture ${label} : ${filePath}`);
  return readFile(filePath, "utf-8");
}

/**
 * Récupère le contenu brut d'une source de données.
 *
 * Configurer dans la fiche du capteur (table sensors, colonne params JSON) :
 *   - dataUrl       : URL distante (laisser vide pour forcer le mode local)
 *   - params.localFilePath : chemin absolu du fichier local de secours
 *
 * @param dataUrl       URL distante (undefined / "" = mode local direct)
 * @param localFilePath Chemin absolu du fichier local (Windows ou Unix)
 * @returns             Contenu brut sous forme de chaîne (à parser par l'adaptateur)
 */
export async function fetchSource(
  dataUrl: string | undefined | null,
  localFilePath?: string
): Promise<string> {

  // ── Mode local : pas d'URL distante → fichier local directement ───────────
  if (!dataUrl || dataUrl.trim() === "") {
    if (!localFilePath) {
      throw new Error(
        "[fetchSource] Aucune source configurée : ni dataUrl ni localFilePath.\n" +
          "  Renseignez au moins l'un des deux dans la fiche du capteur."
      );
    }
    try {
      const content = await fetchFromFile(localFilePath, "fichier local (mode local)");
      logger.info(`Données chargées (mode local) depuis : ${localFilePath}`);
      return content;
    } catch (err) {
      throw new Error(
        `[fetchSource] Lecture du fichier local impossible : ${localFilePath}\n` +
          `  Cause : ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // ── Mode distant : tentative URL, fallback fichier local si fourni ─────────
  try {
    return await fetchFromUrl(dataUrl);
  } catch (remoteError) {
    logger.warn(
      `Source distante inaccessible : ${dataUrl}`,
      remoteError instanceof Error ? remoteError.message : remoteError
    );

    if (localFilePath) {
      try {
        const content = await fetchFromFile(localFilePath, "fichier local de secours");
        logger.info(`Données chargées (fallback local) depuis : ${localFilePath}`);
        return content;
      } catch (localError) {
        logger.error(
          `Fichier local de secours inaccessible : ${localFilePath}`,
          localError
        );
      }
    }

    throw new Error(
      `[fetchSource] Impossible de récupérer les données du capteur.\n` +
        `  URL distante  : ${dataUrl}\n` +
        `  Fichier local : ${localFilePath ?? "non configuré"}\n` +
        `  Cause         : ${remoteError instanceof Error ? remoteError.message : String(remoteError)}`
    );
  }
}
