/**
 * drizzle.config.ts — Configuration Drizzle Kit
 *
 * Utilisé par les commandes de migration :
 *   npm run db:push     → pousse le schéma directement (dev)
 *   npm run db:generate → génère les fichiers de migration SQL
 *   npm run db:studio   → interface graphique Drizzle Studio
 *
 * Identifiants identiques à src/database/connection.ts.
 * En production, utiliser des variables d'environnement.
 */

import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/database/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    host: process.env.DB_HOST ?? "localhost",
    port: parseInt(process.env.DB_PORT ?? "3307"),
    user: process.env.DB_USER ?? "root",
    // Mot de passe vide pour XAMPP par défaut (root sans mot de passe)
    ...(process.env.DB_PASSWORD ? { password: process.env.DB_PASSWORD } : {}),
    database: process.env.DB_NAME ?? "ecocapt",
  },
});
