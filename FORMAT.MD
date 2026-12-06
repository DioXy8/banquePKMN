# Formats JSON acceptés par le site

Le site lit deux formats. On les colle dans la liste de `index.js` (un export = un élément) ou on les dépose sur `import.html`.

## 1. « champions-replay » (sortie du parseur) : une game
Champs lus :
| Champ | Rôle |
|---|---|
| `source.id` (ou `source.url`), `source.title`, `source.channel`, `source.upload_date` | vidéo, titre, chaîne, date (`20261206`) |
| `game.start` | début de la game en secondes : le bouton « Regarder » ouvre la vidéo à cet instant |
| `game.winner` | `"me"` ou `"opp"` : affiché par le nom du joueur (« Gagnant : … »), jamais en victoire/défaite |
| `players.me` / `players.opp` | `name`, `lead` (2), `back` (2), `paste` |
| `turns[].start` | début du tour en secondes : cliquer sur « T3 » dans le plan ouvre la vidéo à ce tour |
| `turns[].actions` | actions du tour (side, mon, kind, move, target, pivot, `outcome.targets.<Pokémon>.hp`) |

Les autres champs (`events`, `preview`, `nicknames`…) sont conservés mais pas utilisés.

## 2. Export vgcplanner (`vgc-gameplan-planner`)
Minimum : `teams[].plans[].tabs[].selection.{me,opp}.{lead,back}` (noms Showdown en anglais ; `null` ignoré).
Champs optionnels : `teams[].player`, `plans[].opponentPlayer`, `archetype`, `event`, `round`, `date`, `vod`, `endTime`, `tabs[].vod`, `tabs[].result` (`"win"`/`"loss"`, du point de vue de `player`), `tabs[].flow` (arbre des tours ; un `start` en secondes sur un nœud rend le tour cliquable).
Si l'export contient `analysis.source` (comme celui fourni avec le parseur), la vidéo, le titre, la chaîne et la date sont repris de là, et `analysis.winner` donne le gagnant d'une game unique.

## Match (Bo3) sur une longue VOD
Un `plan` = un match, ses `tabs` = les games. `plans[].vod` = début du match (`&t=11075`), `tabs[].vod` = début de chaque game (`&t=11240`). Le lecteur propose un bouton par game. Le gagnant peut aussi être déduit du nom d'onglet (« Game 2 Leonardo win »).
