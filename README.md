# 🐉 Flappy Dragon — Version 1.3

> Prends ton envol à travers un royaume de châteaux enchantés !

> 🆕 **Nouveau dans la V1.3 : 12 trophées à débloquer, chacun rapporte 10 gemmes !** Le jeu est encore au début, d'autres mises à jour arrivent.

**Flappy Dragon** est un jeu d'arcade rétro au style *fantasy pixel art*. Tu incarnes un petit dragon vert qui doit voler de nuit, sous la lune, entre des tours de château en pierre. Bats des ailes au bon moment, faufile-toi dans les passages, ramasse des gemmes précieuses… et tente de décrocher la médaille **légendaire** !

### ▶️ [Jouer maintenant](https://kxzedmaa.github.io/flappy-dragon/)

Aucune installation : le jeu se lance directement dans le navigateur, sur **ordinateur comme sur mobile**.

📱 **Sur iPhone**, pour jouer en plein écran : dans Safari, appuie sur **Partager** puis **« Sur l'écran d'accueil »**, et lance le jeu depuis son icône.

---

## 🎮 Comment jouer

| Action | Ordinateur | Mobile |
|---|---|---|
| Battre des ailes | Clic, **Espace** ou **↑** | Toucher l'écran |
| Couper / remettre le son | Touche **M** ou bouton *SON* | Bouton *SON* |
| Plein écran | Touche **F** ou bouton *PLEIN ECRAN* | Bouton *PLEIN ECRAN* (Android) |
| Ouvrir la boutique | Touche **B** ou bouton *BOUTIQUE* | Bouton *BOUTIQUE* |
| Voir les trophées | Touche **T** ou bouton *TROPHEES* | Bouton *TROPHEES* |
| Revenir au menu (après une partie) | Touche **Échap** ou bouton *MENU* | Bouton *MENU* |

Le principe est simple, la maîtrise beaucoup moins : chaque battement d'ailes fait monter le dragon, et la gravité le ramène vers le sol. Touche une tour ou le sol… et c'est la chute !

## ⭐ Points et bonus

| Élément | Effet |
|---|---|
| 🏰 Tour passée | **+1 point** |
| ❤️ Rubis | **+2 points** |
| 💎 Saphir (plus rare) | **+5 points** |
| 🛡️ Bouclier (très rare) | Protège d'**une** collision, puis quelques instants d'invincibilité |

La difficulté augmente doucement au fil de la partie : le défilement accélère et les passages entre les tours se resserrent.

## 🌍 Les mondes

Plus tu passes de tours, plus tu voyages loin. Le décor change alors en douceur et le nom du nouveau monde s'affiche à l'écran :

| Monde | À partir de | Ambiance |
|---|---|---|
| 🌙 Nuit violette | Départ | Ciel violet étoilé, châteaux illuminés |
| 🔥 Forêt en flammes | 15 tours | Ciel rouge, lune de sang, braises qui s'envolent |
| ❄️ Montagnes de glace | 30 tours | Ciel bleu glacé, tours gelées, neige qui tombe |
| 👻 Royaume des ombres | 50 tours | Nuit noire, lune verte, feux follets |

## 🏆 Trophées

12 trophées sont à débloquer. Chacun rapporte **10 gemmes** et s'annonce à l'écran avec une petite fanfare. Retrouve-les tous dans le menu **TROPHEES** :

| Trophée | Comment l'obtenir |
|---|---|
| Premier envol | Passer une tour |
| Chevalier | Faire un score de 30 |
| Champion | Faire un score de 60 |
| Légende | Faire un score de 100 |
| Crache-feu | Atteindre la Forêt en flammes |
| Brise-glace | Atteindre les Montagnes de glace |
| Seigneur noir | Atteindre le Royaume des ombres |
| Œil de lynx | Ramasser 3 saphirs dans une même partie |
| Trésor | Gagner 200 gemmes au total |
| Sauvé de justesse | Se faire sauver par un bouclier |
| Collectionneur | Acheter un dragon dans la boutique |
| Persévérant | Jouer 25 parties |

## 🏅 Médailles

À la fin de chaque partie, ton score te rapporte une médaille :

| Médaille | Score requis |
|---|---|
| 🥉 Bronze | 10 points |
| 🥈 Argent | 30 points |
| 🥇 Or | 60 points |
| 🌈 Légendaire | 100 points |

Ton **meilleur score** est sauvegardé automatiquement dans ton navigateur. Sauras-tu le battre ?

## 🛒 Boutique de dragons

Les gemmes que tu ramasses ne servent pas qu'au score : elles vont aussi dans ta **cagnotte**, sauvegardée d'une partie à l'autre. Dépense-les pour débloquer de nouveaux dragons.

| Dragon | Prix |
|---|---|
| Dragon vert | Gratuit |
| Braise | 30 gemmes |
| Givre | 75 gemmes |
| Ombre | 150 gemmes |
| Roi d'Or | 300 gemmes (avec une traînée d'étincelles dorées) |

## ✨ Ce qui rend le jeu vivant

- **Un décor en parallaxe** : ciel étoilé qui scintille, lune, montagnes, châteaux illuminés et forêt de sapins qui défilent à des vitesses différentes pour donner de la profondeur.
- **Un dragon animé** qui bat des ailes et s'incline selon sa vitesse.
- **Des effets satisfaisants** : particules à chaque battement d'ailes et à chaque gemme, tremblement d'écran et flash à la mort, score qui « pop » quand il augmente.
- **Une musique dark fantasy chill** et **des sons 8-bit**, tous générés en direct par le code, façon console rétro.
- **Un écran adaptatif** : le jeu s'ajuste à toutes les tailles d'écran, en paysage comme en portrait.

## 🛠️ Fabrication

Le jeu est écrit en **HTML, CSS et JavaScript**, sans aucune bibliothèque ni image externe :

- tout le pixel art (dragon, tours, gemmes, décor) est **dessiné par le code** dans un canvas ;
- les sons et la musique sont **synthétisés** avec la Web Audio API ;
- la police rétro est *Press Start 2P* (Google Fonts).

```
index.html   → la page du jeu
style.css    → l'affichage plein écran en pixels nets
game.js      → tout le jeu : dessin, physique, sons, musique, écrans
manifest.json → le mode « appli » plein écran sur mobile
icons/       → l'icône du jeu
```

## 📝 Mises à jour

### V1.3 — 17 décembre 2026
- **12 trophées** à débloquer (score, mondes, gemmes, bouclier, boutique, parties jouées)
- Chaque trophée rapporte **10 gemmes**
- Annonce « NOUVEAU TROPHEE » avec une petite fanfare
- Nouveau menu **TROPHEES** sur l'écran titre (touche T)

### V1.2 — 6 décembre 2026
- **4 mondes** à traverser : Nuit violette, Forêt en flammes (15 tours), Montagnes de glace (30 tours) et Royaume des ombres (50 tours)
- Le ciel, la lune, les montagnes, les châteaux, la forêt, les tours et le sol changent de couleurs avec un **fondu en douceur**
- **Particules d'ambiance** propres à chaque monde : braises, neige et feux follets
- Le **nom du monde** s'affiche à l'écran avec un petit jingle quand on y entre

### V1.1 — 4 décembre 2026
- Nouvelle **boutique de dragons** : 5 dragons à débloquer (Vert, Braise, Givre, Ombre, Roi d'Or)
- Les gemmes ramassées sont gardées dans une **cagnotte** sauvegardée d'une partie à l'autre
- Le Roi d'Or laisse une traînée d'étincelles dorées
- Nouvelle **musique d'ambiance dark fantasy** (se coupe avec le bouton SON ou la touche M)
- Nouveau bouton **MENU** après une partie pour revenir à l'écran principal (ou touche **Échap**)
- Nouveau bouton **PLEIN ECRAN** (touche **F** sur ordinateur)
- Le jeu peut être ajouté à l'écran d'accueil du téléphone et s'ouvre alors en plein écran, comme une appli
- Le nombre de gemmes gagnées s'affiche à la fin de la partie
- Ajout d'un compteur de visites (sans cookies)

### V1.0 — 3 décembre 2026
- Première version du jeu : dragon, tours de château, gemmes, bouclier, médailles et meilleur score

## © Droits d'auteur

**Flappy Dragon © 2026 KxzeDMAA — tous droits réservés.**

Tu peux jouer librement au jeu à son [adresse officielle](https://kxzedmaa.github.io/flappy-dragon/). En revanche, il est interdit de copier, modifier, republier ou réutiliser le jeu (ou une partie de son code, de ses graphismes ou de ses sons) sans l'autorisation écrite de l'auteur. Voir le fichier [LICENSE](LICENSE).

---

Bon vol, et que les vents te soient favorables ! 🐉
