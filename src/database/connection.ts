/**
 * connection.ts — Connexion Drizzle ORM + MySQL
 *
 * Singleton : une seule instance de connexion est créée et réutilisée.
 * Les paramètres de connexion sont lus depuis les variables d'environnement
 * définies dans .env.local (jamais en dur dans le code).
 *
 * Variables attendues :
 *   DB_HOST     — adresse du serveur MySQL (ex: localhost)
 *   DB_PORT     — port MySQL (défaut : 3306)
 *   DB_USER     — nom d'utilisateur MySQL
 *   DB_PASSWORD — mot de passe MySQL
 *   DB_NAME     — nom de la base de données
 */

import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { logger } from "@/lib/logger";

/** Pool de connexions MySQL partagé entre tous les appels */
let pool: mysql.Pool | null = null;

/**
 * Retourne le pool de connexions MySQL (le crée à la première invocation).
 * Lève une erreur explicite si les variables d'environnement sont absentes.
 */
function getPool(): mysql.Pool {
  if (pool) return pool;

  const host = "localhost"; //process.env.DB_HOST;
  const user = "root"; //process.env.DB_USER;
  const password = "";//process.env.DB_PASSWORD;
  const database =  "ecocapt"; //process.env.DB_NAME;
  const port = Number(process.env.DB_PORT ?? 3307);

  // On exclut `password` de cette vérification : une chaîne vide est un mot de passe
  // valide (cas de XAMPP avec l'utilisateur root sans mot de passe).
  if (!host || !user || !database) {
    throw new Error(
      "[ECOCAPT] Variables d'environnement DB manquantes. " +
        "Vérifiez DB_HOST, DB_USER et DB_NAME dans .env.local"
    );
  }

  logger.info("Initialisation du pool de connexions MySQL", { host, port, database });

  pool = mysql.createPool({ host, port, user, password, database });
  return pool;
}

/**
 * Instance Drizzle ORM prête à l'emploi.
 * À importer dans les routes API et services backend uniquement —
 * jamais dans les composants React ou le frontend.
 */
export function getDb() {
  return drizzle(getPool());
}
