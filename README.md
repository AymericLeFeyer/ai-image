# ai-image — Image Studio

[![Vibe Design](https://img.shields.io/badge/Vibe%20Design-1.5.2-0ea5e9)](https://github.com/AymericLeFeyer/vibe-design)

Interface de génération d'images (OpenAI `gpt-image-*`) à partir de texte et/ou d'images, avec plusieurs sessions, et de réponses texte (`gpt-5.1`…) sur le contenu d'une session.

## Interface

React 19 + Vite + Tailwind 4, au design commun [Vibe Design](https://github.com/AymericLeFeyer/vibe-design) (sombre et clair, choix système par défaut).

- **Contrôle** (accueil) : un scan « objectif » des 30 derniers jours. La bague extérieure est une frise (un trait par demande, couleur du modèle, longueur selon le nombre d'images, échecs en rouge), la bague du milieu partage les images par modèle, la bague intérieure par taille ; le diaphragme s'ouvre avec le taux de réussite, et une pellicule montre les dernières images. Étiquettes HUD (modèles, tailles, réussite, dépenses, dernière création), « En bref » (fournisseur, activité, échecs, dépenses, modèle favori), indices de 0 à 100 (réussite, rapidité, économie) et tendances sur 14 jours.
- **Studio** : sessions (créer, renommer, vider, supprimer), fil des générations (télécharger, réutiliser une image comme référence, reprendre un prompt, copier une réponse texte), composeur avec images jointes (bouton, glisser-déposer, coller), options du modèle, mémoire de session, ⌘/Ctrl+Entrée.
- **Galerie** : toutes les images, toutes sessions confondues, filtrables par modèle.
- Barre latérale : état du fournisseur (clé présente, dernier appel réussi ou dernière erreur, coûts) et dépenses (session, total local estimé, mois réel via l'API Costs).

Les sessions et images sont stockées dans le navigateur (IndexedDB `imgstudio`) ; le serveur ne garde rien sur disque.

## Configuration

- `OPENAI_API_KEY` (obligatoire) : la clé reste côté serveur, qui relaie les appels.
- `OPENAI_ADMIN_KEY` (optionnelle) : affiche les dépenses réelles du mois.
- `OPENAI_BASE_URL` (optionnelle) : autre adresse compatible avec l'API d'OpenAI (tests, mandataire) ; par défaut `https://api.openai.com/v1`.

## Développement

```bash
npm install
npm run build && OPENAI_API_KEY=sk-... npm start   # http://localhost:3000
npm run dev:web     # interface avec rechargement à chaud (relaie /api vers le serveur sur le port 3000)
npm run typecheck && npm test
```

Les tests simulent OpenAI (aucun appel payant).

Déploiement : stack Dockhand `ai-image` (image GHCR construite par `.github/workflows/release.yml`, port `WEB_PORT`, défaut 3220). Le logo est servi sans authentification à `/logo.svg`.

⚠️ L'app n'a pas d'authentification : ne l'expose pas publiquement sans protection, sinon n'importe qui dépense ta clé.
