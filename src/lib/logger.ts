/**
 * logger.ts — Logger centralisé ECOCAPT
 *
 * Remplace tous les console.log directs dans l'application.
 * Préfixe chaque message avec [ECOCAPT] et l'horodatage.
 * En production, les messages "debug" sont silencieux.
 */

/** Niveaux de log disponibles */
type LogLevel = "debug" | "info" | "warn" | "error";

/** Active les logs debug uniquement hors production */
const IS_DEBUG = process.env.NODE_ENV !== "production";

/**
 * Formate un message de log avec préfixe, niveau et horodatage.
 */
function format(level: LogLevel, message: string): string {
  const timestamp = new Date().toISOString();
  return `[ECOCAPT][${level.toUpperCase()}][${timestamp}] ${message}`;
}

/**
 * Sérialise les données optionnelles passées au logger.
 * Gère spécifiquement les objets Error (JSON.stringify retournerait {} sinon).
 * Les objets ordinaires sont convertis en JSON lisible.
 */
function serialize(data?: unknown): string {
  if (data === undefined) return "";
  // Les objets Error ont des propriétés non-énumérables → JSON.stringify donne {}
  // On extrait manuellement le message et la stack trace
  if (data instanceof Error) {
    const stack = data.stack ? `\n${data.stack}` : "";
    return ` ${data.name}: ${data.message}${stack}`;
  }
  try {
    return " " + JSON.stringify(data, null, 2);
  } catch {
    return " [non-sérialisable]";
  }
}

export const logger = {
  /** Log de débogage — silencieux en production */
  debug(message: string, data?: unknown): void {
    if (!IS_DEBUG) return;
    console.debug(format("debug", message) + serialize(data));
  },

  /** Log d'information général */
  info(message: string, data?: unknown): void {
    console.info(format("info", message) + serialize(data));
  },

  /** Avertissement non bloquant */
  warn(message: string, data?: unknown): void {
    console.warn(format("warn", message) + serialize(data));
  },

  /** Erreur bloquante ou inattendue */
  error(message: string, data?: unknown): void {
    console.error(format("error", message) + serialize(data));
  },

  // ─── Méthodes spécialisées (debug uniquement, silencieuses en production) ──

  /** Opération sur le cache localStorage 💾 */
  cache(message: string, data?: unknown): void {
    if (!IS_DEBUG) return;
    console.debug("💾 " + format("debug", message) + serialize(data));
  },

  /** Appel vers une API distante 🌐 */
  api(message: string, data?: unknown): void {
    if (!IS_DEBUG) return;
    console.debug("🌐 " + format("debug", message) + serialize(data));
  },

  /** Préchargement de données en arrière-plan 🔄 */
  preload(message: string, data?: unknown): void {
    if (!IS_DEBUG) return;
    console.debug("🔄 " + format("debug", message) + serialize(data));
  },

  /** Navigation temporelle (calendrier) 📅 */
  calendar(message: string, data?: unknown): void {
    if (!IS_DEBUG) return;
    console.debug("📅 " + format("debug", message) + serialize(data));
  },

  /** Rafraîchissement automatique des données ⏰ */
  refresh(message: string, data?: unknown): void {
    if (!IS_DEBUG) return;
    console.debug("⏰ " + format("debug", message) + serialize(data));
  },
};
