/**
 * ThemeToggle.tsx — Bouton de bascule thème clair / sombre
 *
 * Lit la préférence sauvegardée dans localStorage (clé "ecocapt_theme").
 * Si aucune préférence n'est enregistrée, suit la préférence système.
 * Au clic, bascule la classe "dark" sur <html> et sauvegarde le choix.
 *
 * Affiché en position fixe (coin supérieur droit) via layout.tsx,
 * visible sur toutes les pages sans modifier chaque route.
 *
 * CLIENT UNIQUEMENT — utilise localStorage et document.
 */

"use client";

import { useState, useEffect } from "react";
import { Sun, Moon } from "lucide-react";

export function ThemeToggle() {
  /* État local : true = mode sombre actif */
  const [isDark, setIsDark] = useState(false);

  /**
   * Au montage : lit la préférence sauvegardée ou détecte la préférence système.
   * Le script anti-flash dans layout.tsx a déjà appliqué la classe "dark" sur <html>
   * avant ce montage — on se synchronise avec cet état réel.
   */
  useEffect(() => {
    const saved = localStorage.getItem("ecocapt_theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const dark = saved === "dark" || (!saved && prefersDark);
    setIsDark(dark);
  }, []);

  /**
   * Bascule le thème : ajoute ou retire la classe "dark" sur <html>,
   * puis sauvegarde le choix dans localStorage.
   */
  const toggle = () => {
    const next = !isDark;
    setIsDark(next);
    if (next) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("ecocapt_theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("ecocapt_theme", "light");
    }
  };

  return (
    <button
      onClick={toggle}
      aria-label={isDark ? "Passer en mode clair" : "Passer en mode sombre"}
      title={isDark ? "Mode clair" : "Mode sombre"}
      className="
        fixed top-6 right-12 z-50
        flex items-center justify-center
        h-9 w-9 rounded-full
        border border-[var(--border)]
        bg-[var(--card)]
        text-[var(--foreground)]
        shadow-md
        hover:bg-[var(--muted)]
        cursor-pointer
        transition-colors duration-200
      "
    >
      {isDark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}
