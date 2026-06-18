/**
 * layout.tsx — Layout racine de l'application ECOCAPT
 *
 * Enveloppe toute l'application avec :
 *   - Les polices Geist (variables CSS)
 *   - SensorCacheProvider — cache localStorage disponible dans toute l'UI
 */

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SensorCacheProvider } from "@/contexts/SensorCacheContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ECOCAPT — Plateforme multi-capteurs IoT",
  description: "Visualisation des données de capteurs environnementaux",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SensorCacheProvider>{children}</SensorCacheProvider>
      </body>
    </html>
  );
}
