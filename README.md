<div align="center">

<img src="web/public/logo.svg" alt="" width="72" />

# Image Studio

**Générer des images avec OpenAI, session par session.**<br/>
Texte et images de référence en entrée, `gpt-image-*` en sortie, des réponses texte sur le contenu d’une session, et un centre de contrôle qui suit réussite, durée et dépenses.

[![Image Docker](https://github.com/AymericLeFeyer/ai-image/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/AymericLeFeyer/ai-image/actions/workflows/release.yml)
![Node ≥ 22](https://img.shields.io/badge/node-%E2%89%A5%2022-417e38?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-2b4593?logo=typescript&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-gpt--image-412991?logo=openai&logoColor=white)
![Auto-hébergé](https://img.shields.io/badge/auto--h%C3%A9berg%C3%A9-Docker-2f7a4d?logo=docker&logoColor=white)
[![Vibe Design](https://img.shields.io/badge/Vibe%20Design-1.9.0-0ea5e9)](https://github.com/AymericLeFeyer/vibe-design)

<br/>

<img src=".github/assets/controle.png" alt="Centre de contrôle : scan « objectif » des 30 derniers jours, En bref, indices de réussite, rapidité et économie" width="900" />

</div>

## Ce que ça fait

<table>
<tr>
<td width="50%" valign="top">

### 🎯 Le centre de contrôle
Un scan « objectif » des 30 derniers jours : chaque demande sur la frise, les images par modèle et par taille, le diaphragme ouvert selon le taux de réussite, la pellicule des dernières images, et trois indices (réussite, rapidité, économie) dont la carte explique le calcul.

</td>
<td width="50%" valign="top">

### ✨ Le Studio
Des sessions (créer, renommer, vider, supprimer), un fil des générations (télécharger, réutiliser une image comme référence, reprendre un prompt, copier une réponse) et un composeur : images jointes (bouton, glisser-déposer, coller), modèle, taille, qualité, nombre, format, fond, mémoire de session, <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>Entrée</kbd>.

</td>
</tr>
<tr>
<td valign="top">

### 💬 Du texte aussi
Une réponse texte (`gpt-5.1`, `gpt-5`, `gpt-5-mini`, `gpt-4.1`) sur le contenu de la session : l’historique part en messages, avec les 8 images les plus récentes.

</td>
<td valign="top">

### 💸 Les dépenses
Le coût estimé de chaque génération (tokens × tarif), par session et au total, et les dépenses réelles du mois via l’API Costs d’OpenAI si une clé admin est fournie.

</td>
</tr>
</table>

## En images

<table>
<tr>
<td width="50%"><img src=".github/assets/studio.png" alt="Studio : sessions, fil des générations avec modèle, taille, qualité et coût, composeur et options" /></td>
<td width="50%"><img src=".github/assets/galerie.png" alt="Galerie : toutes les images, toutes sessions confondues, filtrables par modèle" /></td>
</tr>
<tr>
<td><img src=".github/assets/hud.png" alt="Fenêtre HUD Dépenses ouverte depuis une étiquette du scan : mois (API), 30 jours estimés, coût par image" /></td>
<td><img src=".github/assets/indice.png" alt="Carte de l’indice de rapidité : la règle de calcul et la médiane mesurée" /></td>
</tr>
<tr>
<td colspan="2"><img src=".github/assets/controle-clair.png" alt="Centre de contrôle en thème clair" /></td>
</tr>
</table>

<p align="center"><img src=".github/assets/mobile-controle.png" alt="Centre de contrôle sur téléphone" width="300" /></p>

Thème sombre, clair ou celui du système ; sur téléphone, la navigation passe en bas de l’écran. Les captures sont faites sur un historique de démonstration inventé (images géométriques dessinées localement, fournisseur OpenAI simulé).

## Le centre de contrôle

Tout est calculé dans le navigateur, sur les générations gardées localement (`web/src/lib/stats.ts`).

**Le scan « objectif » (30 jours)**

- **Bague extérieure** : une frise de 30 jours, aujourd’hui en haut, dans le sens des aiguilles d’une montre. Un trait par demande, de la couleur de son modèle, d’autant plus long qu’elle a produit d’images ; les échecs sont des traits rouges courts.
- **Bague du milieu** : la part des images par modèle (`gpt-image-1.5`, `gpt-image-1`, `gpt-image-1-mini`, réponses texte).
- **Bague intérieure** : la part des images par taille (carré, paysage, portrait, auto).
- **Diaphragme** : il s’ouvre avec le taux de réussite ; au centre, le nombre d’images.
- **Pellicule** : les dernières images (clic = agrandir).
- **Étiquettes HUD** : les modèles à gauche ; tailles, réussite, dépenses et dernière création à droite. Le survol allume la zone correspondante, le clic ouvre une fenêtre HUD avec le détail (qualité et taille les plus demandées, durée médiane, derniers échecs, dépenses du mois, dernière image et lien vers sa session…).

**En bref** : une pastille par sujet, avec un état (bien, normal, à surveiller, alerte, pas de donnée). Sur ordinateur, un clic ouvre la zone du scan concernée ; sur téléphone, une fenêtre HUD.

- **OpenAI** : clé présente ou non sur le serveur, dernier appel réussi ou dernière erreur (message sans la clé).
- **Activité** : les images des 7 derniers jours contre les 7 d’avant.
- **Échecs** : les échecs sur 7 jours et le dernier message d’erreur.
- **Dépenses** : le mois réel (API Costs) et l’estimation locale sur 30 jours.
- **Modèle favori** : le modèle qui a produit le plus d’images en 30 jours, et sa qualité la plus utilisée.

**Indices (0 à 100, sur 30 jours)** : un clic sur un indice ouvre sa carte, avec le calcul et les chiffres du moment.

| Indice | Calcul |
| --- | --- |
| **Réussite** | Part des demandes (images et texte) terminées sans erreur. Une génération interrompue (page fermée pendant la génération) compte comme un échec. |
| **Rapidité** | Durée médiane d’une génération d’image réussie, de l’envoi à la réception : 100 = 15 s ou moins, 0 = 2 min ou plus, linéaire entre les deux. |
| **Économie** | Coût estimé moyen d’une image comparé à 0,25 $ (une image 1536×1024 en haute qualité avec `gpt-image-1`) : `100 − coût moyen ÷ 0,25 $ × 100`, borné entre 0 et 100. |

**Tendances (14 jours)** : images, coût estimé et échecs par jour, plus les dépenses réelles du mois par jour (API Costs).

Le coût estimé d’une image vient de l’usage renvoyé par OpenAI (tokens texte et image en entrée, tokens en sortie) multiplié par un tarif codé dans `web/src/lib/store.ts` (`PRICE`) : c’est une estimation, à vérifier sur [openai.com/api/pricing](https://openai.com/api/pricing).

## Stockage

Les sessions et les images sont stockées **dans le navigateur** (IndexedDB `imgstudio`) ; le serveur ne garde rien sur disque. En mémoire seulement, il retient l’état du relais (dernier appel réussi, dernière erreur, compteurs) pour la barre latérale et « En bref ». Les options du composeur sont gardées sur l’appareil (`localStorage`).

Changer de navigateur ou vider ses données efface donc l’historique.

## Configuration

| Variable | Rôle |
| --- | --- |
| `OPENAI_API_KEY` | **Obligatoire.** La clé reste côté serveur, qui relaie les appels (`/api/images/generations`, `/api/images/edits`, `/api/responses`) en l’ajoutant. |
| `OPENAI_ADMIN_KEY` | Optionnelle : affiche les dépenses réelles du mois (API Costs). |
| `OPENAI_BASE_URL` | Optionnelle : autre adresse compatible avec l’API d’OpenAI (tests, mandataire) ; par défaut `https://api.openai.com/v1`. |
| `PORT`, `HOST` | Écoute du serveur (défaut `3000`, `0.0.0.0`). |

## Développement

```bash
npm install
npm run build && OPENAI_API_KEY=sk-... npm start   # http://localhost:3000
npm run dev:web     # interface avec rechargement à chaud (relaie /api vers le serveur sur le port 3000)
npm run typecheck && npm test
```

React 19 + Vite + Tailwind 4, au design commun [Vibe Design](https://github.com/AymericLeFeyer/vibe-design). Le serveur (`server.js`) n’a aucune dépendance npm. Les tests simulent OpenAI avec un petit serveur local branché sur `OPENAI_BASE_URL` : aucun appel payant.

## Déploiement

Chaque push sur `main` publie l’image `ghcr.io/aymericlefeyer/ai-image` (`.github/workflows/release.yml`) ; la stack Dockhand `ai-image` la tire (`docker-compose.yml`, port `WEB_PORT`, défaut 3220). Le logo est servi sans authentification à `/logo.svg`.

## Sécurité

⚠️ L’app n’a pas d’authentification : ne l’expose pas publiquement sans protection, sinon n’importe qui dépense ta clé.

La clé OpenAI ne passe jamais par le navigateur, et les messages d’erreur gardés par le serveur sont nettoyés de tout ce qui ressemble à une clé.
