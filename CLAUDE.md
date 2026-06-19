# CLAUDE.md — ECOCAPT, plateforme universelle multi-capteurs

> Fichier lu automatiquement par Claude Code au début de chaque session.
> Décrit le projet, l'architecture, les règles et la méthode de travail.
> **À lire entièrement avant toute action.**

---

## 0. Philosophie d'ingénierie (état d'esprit)

- On construit **simple maintenant**, on enrichit quand un besoin **réel** apparaît.
- On n'anticipe pas les problèmes imaginaires (principe YAGNI — *You Aren't Gonna Need It*).
- Une bonne architecture n'est pas celle qui prévoit tout, mais celle qui reste **facile à étendre**.
- En cas de doute entre une solution simple et une solution "flexible mais complexe",
  **choisis la simple** et signale que l'autre est possible plus tard.
- **La discipline d'exécution prime sur la vitesse.** Mieux vaut avancer lentement et propre
  que vite et cassé.

---

## 1. L'objectif

Une plateforme web qui visualise les données de **n'importe quel capteur IoT**,
quel que soit son format brut (TXT, JSON, CSV...).

Chaque capteur possède un **adaptateur** qui traduit son format propriétaire en un
**format JSON commun (canonique)**. Tout le reste de la plateforme travaille uniquement
sur ce format commun.

**TreeTalker est le premier capteur à intégrer.** Son code existe déjà et fonctionne
(fourni en référence, voir section 2). On l'intègre dans NOTRE architecture, on ne le copie pas tel quel.

### La règle d'or

> **Ajouter un nouveau TYPE de capteur = créer UN adaptateur. Rien d'autre dans la plateforme ne change.**

Si une tâche t'amène à modifier autre chose que l'adaptateur pour supporter un nouveau type,
c'est le signe d'une erreur — arrête-toi et signale-le.

---

## 2. Le code TreeTalker de référence

Le code TreeTalker existant et fonctionnel est **fourni directement dans la conversation**
(collé en format gitingest : arborescence + contenu de tous les fichiers) au moment des
étapes qui le concernent — principalement l'étape 3 (intégration TreeTalker), et au besoin
les étapes 7 et 8 (composants et thème).

**RÈGLE ABSOLUE sur cette référence :**

- C'est une **source de logique à RÉORGANISER**, PAS une structure à reproduire.
- Le code TreeTalker d'origine a sa propre arborescence (`lib/`, `components/sections/`, etc.)
  qui ne correspond PAS à notre architecture cible.
- Tu dois **extraire sa logique** (parsing, calculs, composants) et la **placer dans NOTRE
  architecture** décrite ci-dessous. **Ne recopie jamais sa structure de dossiers d'origine.**
- La logique métier de TreeTalker fonctionne et est testée : tu la **déplaces sans la réécrire**.
  Tu adaptes uniquement les imports et l'emplacement.

**Important sur la disponibilité du code :** le code TreeTalker collé vit dans la session en cours.
Les étapes qui ne touchent pas TreeTalker (models/, contrat, registre, qualité d'air...) n'en ont
pas besoin. Si une session concerne TreeTalker et que le code n'a pas été fourni, **demande-le
avant de commencer** plutôt que d'inventer ou de supposer son contenu.

---

## 3. Type de capteur vs capteur individuel (distinction essentielle)

Ne JAMAIS confondre ces deux notions :

- **TYPE de capteur** (ex: `treetalker`) = une technologie, un format de données.
  Possède **un adaptateur** (du code dans `src/adapters/treetalker/`).

- **Capteur individuel** (ex: le TreeTalker posé sur le chêne A) = un appareil physique réel.
  Possède **une ligne** dans la table MySQL `sensors`.

**Conséquence directe :**

| Situation | Effort développeur |
|-----------|-------------------|
| Ajouter un capteur d'un type **existant** (2ᵉ TreeTalker, 3ᵉ qualité d'air...) | **AUCUN code** — l'utilisateur remplit juste le formulaire, le même adaptateur sert |
| Ajouter un capteur d'un type **nouveau** (1er Hydrophone jamais vu) | **Créer 1 adaptateur** — dossier + fichier(s) + 1 ligne dans `index.ts` |

Plusieurs capteurs du même type **partagent le même adaptateur**.
On peut avoir 50 TreeTalker et 30 capteurs qualité d'air : ça ne fait toujours que 2 adaptateurs.

---

## 4. Stack technique

Ne change AUCUNE de ces technologies sans validation explicite.

- **Framework** : Next.js 16 (App Router)
- **UI** : React 19, TypeScript, Tailwind CSS 4
- **Composants** : Radix UI, Lucide React
- **Graphiques** : Chart.js + react-chartjs-2, chartjs-plugin-zoom
- **Dates** : Luxon
- **Validation** : Zod
- **Base de données** : MySQL via Drizzle ORM (**métadonnées uniquement**)
- **Déploiement** : Docker / Docker Compose (abordé plus tard)
- **Services externes (à venir)** : n8n (alertes), Claude API (agent IA)

---

## 5. Le pipeline (logique centrale)

```
Serveur distant (TXT/JSON/CSV)
    ↓  l'adaptateur récupère (fetch URL, ou fichier local en secours)
Adaptateur du capteur               ← un par TYPE de capteur
    ↓  traduit le format propriétaire en format commun
Format commun { idCapteur, horodatage, type, valeur, unité }
    ↓  le moteur traite (uniquement le format commun)
Moteur de traitement (stats, min/max, anomalies)
    ↓
Dashboard + cache + alertes + agent IA
```

**Point crucial** : tout ce qui est APRÈS l'adaptateur (moteur, dashboard, cache, IA)
ne connaît QUE le format commun. Ces modules ignorent qu'il existe différents types de capteurs.
C'est ce qui rend l'ajout d'un capteur indolore.

---

## 6. Architecture en 5 couches

```
COUCHE 1 — Sources de données    → serveurs distants (un par capteur)
COUCHE 2 — Adaptateurs           → src/adapters/    (un dossier par TYPE)
COUCHE 3 — Modèle commun         → src/models/      (format canonique)
COUCHE 4 — Moteur de traitement  → src/engine/      (stats, anomalies)  [BACKEND]
COUCHE 5 — Consommation          → src/components/, src/services/ (UI, n8n, IA)
```

---

## 7. Arborescence cible

```
src/
├── adapters/                       COUCHE 2 — un dossier par TYPE de capteur
│   ├── index.ts                    enregistre les adaptateurs (LE fichier à modifier, +1 ligne/type)
│   ├── ISensorAdapter.ts           le contrat universel (interface)
│   ├── registry.ts                 annuaire des adaptateurs (singleton)
│   ├── _shared/
│   │   └── fetchSource.ts          récupère URL → fallback fichier local (commun à tous)
│   ├── treetalker/
│   │   ├── TreeTalkerAdapter.ts     orchestre récupération → parsing → format commun
│   │   ├── parser.ts                logique de parsing (intégrée depuis la référence)
│   │   ├── calculator.ts            calculs de flux de sève (intégrés depuis la référence)
│   │   └── charts/                  composants graphiques dédiés TreeTalker (niveau dédié)
│   └── airquality/
│       └── AirQualityAdapter.ts     capteur qualité d'air ChirpStack (JSON)
│
├── models/                         COUCHE 3 — format commun
│   ├── SensorReading.ts            { idCapteur, horodatage, type, valeur, unité }
│   └── AdapterResult.ts            ce que tout adaptateur retourne
│
├── engine/                         COUCHE 4 — moteur (BACKEND, jamais dans le frontend)
│   ├── statistics.service.ts       statistiques (intégrées depuis la référence, généralisées)
│   ├── calculations.service.ts     fonctions de calcul réutilisables (intégrées depuis la référence)
│   └── anomaly.service.ts          détection d'anomalies générique
│
├── services/                       COUCHE 5 — services externes (à venir)
│   ├── ai/ClaudeService.ts
│   └── notifications/N8nService.ts
│
├── components/                     COUCHE 5 — visualisation
│   ├── ui/                         briques Radix (intégrées depuis la référence, neutres)
│   ├── shared/                     communs : SensorCard, SensorList, AddSensorModal
│   ├── generic-dashboard/          dashboard générique (niveau générique : courbes)
│   └── treetalker/                 composants spécifiques TreeTalker (intégrés depuis la référence)
│
├── hooks/
│   ├── useSensorList.ts            (intégré depuis la référence)
│   └── treetalker/                 useSensorDetail.ts, useAddSensor.ts
│
├── contexts/
│   └── SensorCacheContext.tsx      cache LocalStorage multi-capteurs (intégré depuis la référence)
│
├── database/
│   ├── connection.ts               connexion Drizzle + MySQL (intégrée depuis la référence)
│   └── schema.ts                   table sensors (+ sensor_type, + params JSON)
│
├── lib/                            utilitaires transversaux UNIQUEMENT
│   ├── logger.ts, constants.ts, utils.ts   (intégrés depuis la référence, neutres)
│   └── validators/api.ts           (+ validation sensorType)
│
├── types/
│   ├── sensor.ts                   (+ sensorType, + params dans SensorInfo)
│   └── statistics.ts               (intégré depuis la référence)
│
└── app/                            Next.js App Router (imposé par le framework)
    ├── page.tsx, layout.tsx        (intégrés depuis la référence sauf intégration thème)
    ├── sensors/[id]/page.tsx       rendu selon sensor_type (+ message si pas d'adaptateur)
    └── api/
        ├── adapters/route.ts       GET — découverte des adaptateurs (types + config + champs)
        │                           consommé par AddSensorModal pour le formulaire dynamique
        └── sensors/
            ├── route.ts            POST/GET (+ sensorType)
            └── [id]/
                ├── route.ts        GET/PATCH/DELETE (intégré depuis la référence)
                └── data/route.ts   délègue à l'adaptateur via le registre
```

---

## 8. Concepts clés

### 8.1 Le contrat ISensorAdapter

Tout adaptateur implémente cette interface — seul contrat universel.

```typescript
export interface ISensorAdapter {
  // Identifiant du type — correspond à sensor_type en base (ex: "treetalker")
  readonly sensorType: string;

  // Configuration : décrit le formulaire d'ajout ET le dashboard à afficher
  readonly config: SensorTypeConfig;

  // Récupère les données distantes et les transforme en format commun
  fetchAndParse(
    sensor: SensorInfo,
    startDate?: Date,
    endDate?: Date
  ): Promise<AdapterResult>;
}
```

### 8.2 Le format commun (SensorReading)

Une mesure = une ligne. Un message contenant 5 grandeurs (ex: ChirpStack avec
pm1, pm2_5, pm10, temp, mq8_rs) produit **5 SensorReading**.

```typescript
export interface SensorReading {
  sensorId: string;      // identifiant du capteur
  timestamp: Date;       // horodatage de la mesure
  type: string;          // ex: "sapFlow", "pm2_5", "temperature"
  value: number;         // valeur numérique
  unit: string;          // ex: "°C", "µg/m³", "cm³/cm²/h"
  quality?: 'good' | 'degraded' | 'error';
  metadata?: Record<string, unknown>;  // contexte, jamais les valeurs principales
}
```

### 8.3 Récupération avec fallback (fetchSource)

Chaque adaptateur récupère le contenu brut via `_shared/fetchSource.ts` :
1. Tentative sur l'URL distante (timeout ~10s)
2. Si échec → lecture du fichier local de secours (chemin dans `sensor.params.localFilePath`)
3. Si rien → erreur explicite

Le fichier local DOIT être au même format que la source distante.
Le fallback est commun à tous ; seul le parsing du format reste propre à chaque adaptateur.

### 8.4 Visualisation à 2 niveaux

- **Niveau générique** (par défaut) : le dashboard générique affiche des courbes
  temporelles à partir du format commun. Couvre la majorité des besoins. Zéro code de graphique.
  → utilisé par **qualité d'air** et les futurs capteurs simples.

- **Niveau dédié** (si besoin spécial) : l'adaptateur fournit ses propres composants React,
  rangés dans `src/adapters/[type]/charts/`. La plateforme les affiche tels quels.
  → utilisé par **TreeTalker** (ses graphes riches existent déjà, on les intègre tels quels).

> Pas de niveau intermédiaire pour l'instant. On l'ajoutera SI un capteur réel l'exige.

### 8.5 MySQL = métadonnées uniquement

La table `sensors` ne stocke JAMAIS de mesures. Colonnes :
`id, sensor_id, sensor_type, name, data_url, location, params (JSON), notes, created_at, updated_at`

Les paramètres spécifiques à chaque capteur vont dans `params` (JSON),
pour éviter d'ajouter une colonne à chaque nouveau type.

### 8.6 Cache et préchargement

Cache LocalStorage (via SensorCacheContext) stockant les données **déjà au format commun**,
pour **plusieurs capteurs simultanément**. Clé : `cache_{sensorId}_{période}`.
Préchargement des périodes adjacentes et navigation instantanée : conservés, généralisés
à tous les capteurs sans code spécifique.

---

## 9. Comportement attendu de la plateforme

### Page d'accueil
Liste des capteurs **groupés par catégorie** (selon sensor_type). Chaque capteur affiche
son statut : "En ligne" si un adaptateur existe pour son type, "Pas d'adaptateur" sinon.

### Ajout d'un capteur
Formulaire dynamique : on choisit le type, les champs spécifiques apparaissent selon
`adapter.config`. Sauvegarde en MySQL (champs communs + params JSON).
Aucune mesure récupérée à ce stade.

### Page détail d'un capteur
1. Lit sensor_type → demande l'adaptateur au registre
2. L'adaptateur récupère les données (URL ou fichier local) → format commun
3. Le moteur calcule stats et anomalies
4. Le dashboard s'affiche (générique ou dédié selon le type)

### Capteur sans adaptateur
Pas de crash. Le capteur reste visible, la page affiche un message clair
"Ce type n'a pas encore d'adaptateur". Dès que l'adaptateur est créé, le dashboard apparaît.

### Thème
Interface uniforme (couleurs, polices, espacements) via variables CSS.
Bouton de bascule clair/sombre. Les couleurs des graphiques de données sont
définies par chaque adaptateur (elles ne changent pas avec le thème).

---

## 10. RÈGLES DE TRAVAIL — impératives

### 10.1 Périmètre
- **Ne modifie JAMAIS un fichier hors du périmètre de l'étape en cours.**
- Si tu penses qu'un fichier hors périmètre doit changer, **demande d'abord**.
- Ne réécris pas du code qui fonctionne "pour faire mieux". Si ça marche, on n'y touche pas.

### 10.2 Zéro régression TreeTalker
- Une fois intégré, le TreeTalker DOIT fonctionner exactement comme dans la référence.
- Quand tu intègres un fichier TreeTalker, mets à jour ses imports mais NE CHANGE PAS sa logique.
- L'API doit retourner des données compatibles avec les composants TreeTalker.

### 10.3 Plan avant code
- Pour chaque tâche : **décris d'abord ton plan et les fichiers concernés. Ne code pas encore.**
- Attends la validation avant d'implémenter.

### 10.4 Documentation et commentaires
- **Commente et documente tout** ce que tu écris (exigence explicite).
- Commentaires en **français**.
- Chaque fichier commence par un bloc expliquant son rôle.
- Chaque fonction non triviale a un commentaire expliquant ce qu'elle fait et pourquoi.
- Objectif : reprendre le code dans 6 mois sans se perdre.

### 10.5 Vérification systématique
- Après chaque étape : `npm run build` ET `npm run lint`.
- Corrige toutes les erreurs TypeScript avant de considérer l'étape terminée.
- Ne valide jamais une étape qui ne compile pas.

### 10.6 Style et conventions
- Pas de couleurs en dur : variables CSS (thème clair/sombre).
- Couleurs des graphiques : définies dans la config/composants de l'adaptateur.
- Nommage explicite : on comprend le rôle d'un fichier à son nom.
- Pas de magic numbers : constantes dans `lib/constants.ts`.
- Utilise le `logger` centralisé, jamais `console.log` directement.
- Valide toutes les entrées API avec Zod.

### 10.7 Architecture
- Ne change pas l'architecture validée sans demander.
- Respecte la séparation des couches.
- Le moteur (`engine/`) est backend — jamais dans le frontend.
- Les composants React importent depuis `components/` et `hooks/`,
  jamais directement depuis `adapters/` ou `engine/` (sauf composants dédiés d'un adaptateur).

---

## 11. Méthode de migration TreeTalker (phase la plus délicate)

L'intégration de TreeTalker depuis la référence est l'étape la plus risquée du projet,
car déplacer du code casse ses imports. Suis cette méthode prudente **sans exception** :

- **Un module à la fois.** Ne déplace jamais plusieurs fichiers d'un coup. Intègre le parser,
  corrige ses imports, vérifie que ça compile. SEULEMENT APRÈS, passe au module suivant.
- **Compile après chaque déplacement.** Chaque fichier intégré = un `npm run build` qui passe
  avant de continuer. Si ça casse, tu sais exactement quel déplacement l'a causé.
- **Déplace en bloc, ne redécoupe pas.** Le cache (SensorCacheContext) et les composants de
  graphiques riches sont étroitement liés. Intègre-les en bloc, adapte seulement les imports.
  Ne les réécris pas, ne les redécoupe pas, ne les "améliore" pas.
- **La logique ne change jamais.** Seuls l'emplacement et les imports changent.
  Le comportement de TreeTalker à la fin doit être identique à la référence.
- **Avance par paliers fonctionnels.** À chaque palier, l'application doit redémarrer.
  On ne casse pas tout pour tout reconstruire — on migre petit à petit.

---

## 12. Ordre d'implémentation

On avance **une étape à la fois**. On ne passe à la suivante que si la précédente
compile et fonctionne.

0. [x] **Étape 0 — Squelette + briques neutres**
   Créer l'arborescence de dossiers cible (vide). Intégrer depuis la référence les briques
   qui ne dépendent d'AUCUN capteur : composants UI Radix (`components/ui/`), `lib/logger.ts`,
   `lib/constants.ts`, `lib/utils.ts`, connexion DB (`database/connection.ts`). Vérifier que
   le projet démarre (`npm run dev`).

1. [x] **`models/`** — le format commun (SensorReading, AdapterResult). Fondation de tout.

2. [x] **`adapters/`** — ISensorAdapter.ts, registry.ts, _shared/fetchSource.ts.

3. [x] **`adapters/treetalker/`** — intégration TreeTalker depuis la référence,
   en suivant la MÉTHODE DE MIGRATION (section 11), module par module :
   parser → calculator → adaptateur → composants graphiques (charts/).

4. [ ] **`adapters/airquality/`** — le nouveau capteur ChirpStack (JSON), niveau générique.

5. [ ] **`engine/`** — généraliser le moteur (stats, anomalies sur le format commun).

6. [x] **`database/` + `app/api/`** — câblage (sensor_type, params, route data qui délègue au registre).

7. [x] **`components/` + `hooks/`** — UI (dashboard générique, formulaire dynamique, intégration TreeTalker).
   Dashboard TreeTalker entièrement fonctionnel : navigation mois/jour, graphiques,
   stats, cache LocalStorage, fallback fichier local. Voir section 18 pour les correctifs
   de navigation apportés après intégration initiale.
   5 onglets implémentés dans TreeTalkerDashboard : Vue d'ensemble, Graphiques, Données
   (HourSelector + export CSV), Anomalies (détection client-side, filtres, pagination),
   Journal (log de session). Bugs corrigés : Filler plugin Chart.js, clés React dupliquées
   dans AnomaliesSection, loading bloqué sur cache hit, boutons sélectionnés blancs en dark mode.

8. [ ] **Thème** — bouton de bascule clair/sombre (variables CSS à intégrer depuis la référence globals.css).

9. [ ] **`services/`** — n8n et agent IA Claude (dépendent du format commun).

10. [ ] **Générateur** — commande `npm run new:adapter <type>` qui scaffolde un adaptateur.
        **À FAIRE EN DERNIER** : il a besoin d'un adaptateur exemplaire (qualité d'air, étape 4)
        à recopier. Écrire le générateur avant d'avoir un modèle propre produirait un squelette
        approximatif.

> Note : l'ordre des étapes 3 à 7 peut nécessiter des allers-retours (ex: certains composants
> TreeTalker dépendent du moteur). C'est normal. Avance par paliers, compile souvent, demande
> en cas de doute sur l'ordre.

---

## 13. Le générateur d'adaptateur (étape 10)

Commande de développement créant le squelette d'un nouvel adaptateur :

```bash
npm run new:adapter qualite-air
```

Génère automatiquement :
- Le dossier `src/adapters/qualite-air/`
- Le fichier squelette (imports, implémentation ISensorAdapter, config vide,
  fetchAndParse avec le fallback déjà branché, un `// TODO` pour le parsing)
- La ligne d'enregistrement dans `src/adapters/index.ts`

Le développeur remplit ensuite uniquement la logique de parsing (le `// TODO`).
C'est la seule chose qu'un humain doit écrire — la machine ne peut pas deviner
comment décoder un format inconnu.

Note technique : ce générateur est un script Node de développement, pas une fonction
de l'application web en production. Un nouvel adaptateur devient actif après redéploiement.

---

## 14. Ce qu'il ne faut PAS faire (récapitulatif)

- ❌ Recopier la structure de dossiers d'origine de TreeTalker (référence à RÉORGANISER)
- ❌ Réécrire la logique TreeTalker en l'intégrant (on déplace, on n'améliore pas)
- ❌ Déplacer plusieurs modules d'un coup pendant la migration (un seul à la fois, compiler entre chaque)
- ❌ Stocker des mesures dans MySQL
- ❌ Mettre de la logique métier dans les routes API (elles délèguent à `engine/` et `adapters/`)
- ❌ Écrire des couleurs en dur dans les composants
- ❌ Coder un graphique générique pour chaque nouveau capteur (le dashboard générique le fait)
- ❌ Confondre "ajouter un capteur d'un type existant" (zéro code) et "créer un nouveau type" (un adaptateur)
- ❌ Faire plusieurs étapes d'un coup
- ❌ Laisser des erreurs TypeScript s'accumuler
- ❌ Changer l'architecture ou la stack sans demander
- ❌ Sur-concevoir : ajouter de la flexibilité pour des besoins non encore rencontrés

---

## 15. Maintenance de ce fichier

Ce document est **vivant**. Mets-le à jour au fil du projet :
- Quand une étape de la section 12 est terminée et validée, coche-la ✅.
- Quand un nouvel adaptateur est ajouté, note-le dans la section 7 et la liste des types supportés.
- Quand une décision d'architecture est prise en cours de route, note-la ici.
- Si tu changes la structure d'un dossier, mets à jour la section 7 (arborescence).

**À la fin de chaque session de travail, propose les mises à jour du CLAUDE.md
correspondant à ce qui a été fait.** Ainsi, à la session suivante, tu sais exactement
où en est le projet au lieu de le redécouvrir.

---

## 16. Comment démarrer une session

Au tout début de la première session, AVANT de coder, fais ceci :

1. **Lis ce fichier en entier.** Si l'étape concerne TreeTalker (étape 3, ou composants/thème
   aux étapes 7-8), vérifie que le code TreeTalker a été fourni dans la conversation ;
   sinon, demande-le avant de commencer.
2. **Résume ta compréhension** : c'est quoi le projet, l'objectif, la règle d'or, et l'étape
   en cours. (Cela permet de vérifier que tu as bien compris avant d'agir.)
3. **Annonce l'étape** sur laquelle on travaille (selon la section 12).
4. **Décris ton plan** pour cette étape et les fichiers concernés. NE CODE PAS ENCORE.
5. **Attends la validation** avant d'implémenter.

Pour les sessions suivantes : lis ce fichier (il contient l'avancement à jour grâce à la
section 15), identifie la prochaine étape non cochée, et reprends à l'étape 4 ci-dessus.

---

## 17. Rappel final

Toute la conception a déjà été faite et validée. Ton rôle est d'**implémenter fidèlement**,
étape par étape, proprement et en documentant. Si quelque chose n'est pas clair ou semble
contredire ce document, **demande avant d'agir**. Mieux vaut une question qu'une mauvaise
direction sur 200 lignes.

---

## 18. Décisions techniques prises en cours de route

### 18.1 Parsing défensif des colonnes JSON Drizzle/mysql2
`src/app/api/sensors/[id]/data/route.ts`

Le driver mysql2 peut retourner une colonne de type `JSON` sous forme de **string** au
lieu d'un objet déjà parsé (comportement non documenté, dépend de la version du driver
et de la config). La route `data` parse désormais `row.params` défensivement :

```typescript
if (typeof row.params === "string") {
  params = JSON.parse(row.params);
} else if (typeof row.params === "object" && row.params !== null) {
  params = row.params as Record<string, unknown>;
}
```

À appliquer partout où une colonne JSON de Drizzle est lue côté API.

### 18.2 Navigation TreeTalker : `initialPeriodRef` immunisé contre React Strict Mode
`src/hooks/treetalker/useSensorDetail.ts`

**Problème** : l'auto-navigation initiale (page vide → dernier mois avec données) utilisait
un flag `hasNavigatedRef = useRef(false)`. En React Strict Mode (développement), le composant
est remonté deux fois lors du premier montage. Le flag booléen ne suffit pas car le ref
persiste entre les deux cycles du Strict Mode mais le double-mounting crée des effets
secondaires imprévisibles sur le `loading` state.

**Solution retenue** : `initialPeriodRef = useRef({ year, month })` mémorise la période
de départ (= aujourd'hui). L'auto-nav ne se déclenche que si `selectedYear/Month` correspond
encore à cette période initiale. Après déclenchement, `initialPeriodRef.current = { year: -1 }`
invalide toute future auto-nav — même si l'utilisateur revient manuellement sur la période
initiale. Immune au Strict Mode car la comparaison porte sur les valeurs de state (stables
entre les deux cycles), pas sur un flag mutable.

### 18.3 Calcul year/month hors des updaters de state (React Strict Mode)
`src/hooks/treetalker/useSensorDetail.ts`

En React Strict Mode, les fonctions passées à `setState(fn => ...)` sont invoquées deux fois.
Si `setSelectedYear` était appelé à l'intérieur du callback de `setSelectedMonth`, l'année
sautait de +2 au lieu de +1. Règle appliquée : **toujours calculer les nouvelles valeurs
AVANT les setters, puis appeler chaque setter avec une valeur scalaire directe** — jamais
d'effets de bord à l'intérieur d'un updater fonctionnel.

### 18.4 Bornes de navigation du dashboard TreeTalker
`src/hooks/treetalker/useSensorDetail.ts`

- `canGoPrev` : libre (retourne `true`) tant que `globalRange` n'est pas connu. Dès qu'une
  période charge avec succès, `globalRange` est défini et devient la borne inférieure exacte.
- `canGoNext` : toujours borné par le **mois courant** (aujourd'hui), jamais par la fin des
  données. L'utilisateur peut naviguer dans les mois vides futurs jusqu'à aujourd'hui.
- Les boutons ‹ et › sont désactivés pendant le chargement (`loading = true`) pour éviter
  les doubles-clics qui empileraient des fetches.

### 18.5 Mise à jour automatique du fichier de secours (À IMPLÉMENTER)

**Idée validée, implémentation différée.**

Quand `fetchSource` réussit à récupérer les données depuis l'URL distante, le contenu
téléchargé est écrit sur le disque dans un dossier dédié, remplaçant l'ancienne version.
Si le capteur n'a pas encore de `localFilePath` configuré, les métadonnées sont mises à jour
en base pour pointer vers ce nouveau fichier.

**Comportement cible :**
- Fetch URL réussi → écriture dans `data/cache/{sensorId}.txt` (écrase l'ancien)
- Si `params.localFilePath` est absent → mise à jour MySQL une seule fois avec ce chemin fixe
- Les accès suivants : si URL inaccessible → `fetchSource` trouve le fichier à jour en secours

**Règles d'implémentation :**
- Dossier `data/cache/` à la racine du projet, ajouté au `.gitignore` (données, pas du code)
- Chemin fixe par capteur (`{sensorId}.txt`) → pas de mise à jour DB répétée, seulement à la 1ʳᵉ fois
- L'écriture se fait dans l'adaptateur ou la route API **après** que `fetchSource` a réussi —
  pas à l'intérieur de `fetchSource` elle-même (qui reste une fonction de lecture pure)
- Écrire seulement si le fichier existant a plus de 1 heure (éviter les écritures en rafale
  lors du préchargement des mois adjacents)

**Pourquoi c'est utile :** si l'URL fonctionne une semaine puis tombe en panne, le fichier
de secours contient les données du dernier accès réussi — pas une version figée au moment
de la création du capteur.