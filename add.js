<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>VGC Replays · ajouter une game</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,500..800&family=Source+Sans+3:wght@400;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header class="top">
    <div class="wrap bar"><strong class="logo">VGC Replays</strong><span class="tag">Ajouter</span><a class="nav" href="index.html">Matchups</a><a class="nav" href="import.html">Importer un JSON</a></div>
  </header>

  <main class="wrap">
    <h1>Ajouter une game</h1>

    <details class="card-box" id="gh-box">
      <summary><strong>1. Connexion GitHub</strong> <span id="gh-state" class="hint"></span></summary>
      <div class="row2">
        <label class="f">Dépôt (compte/nom)<input id="gh-repo" placeholder="DioXy8/mon-repo" autocomplete="off"></label>
        <label class="f">Branche<input id="gh-branch" value="main" autocomplete="off"></label>
        <label class="f">Jeton GitHub<input id="gh-token" type="password" placeholder="github_pat_…" autocomplete="off"></label>
      </div>
      <p class="hint">Jeton « fine-grained » limité à ce dépôt, droit <em>Contents : Read and write</em>. Il reste dans ton navigateur uniquement.</p>
      <div><button type="button" class="btn alt" id="gh-save">Enregistrer</button></div>
    </details>

    <section class="card-box">
      <h2>2. Vidéo</h2>
      <div class="row2">
        <label class="f">Lien YouTube<input id="yt-url" placeholder="https://www.youtube.com/watch?v=…" autocomplete="off"></label>
        <label class="f">Événement<input id="ev" placeholder="Nice Regionals 2027" autocomplete="off"></label>
        <label class="f">Date<input id="dt" type="date"></label>
      </div>
      <div><button type="button" class="btn" id="yt-load">Charger la vidéo</button></div>
      <div class="player-box" id="player-box" hidden><div id="player"></div></div>
    </section>

    <section class="card-box">
      <h2>3. La game</h2>
      <div class="row2">
        <label class="f">Joueur (mon côté)<input id="pa" autocomplete="off"></label>
        <label class="f">Adversaire<input id="pb" autocomplete="off"></label>
        <label class="f">Ronde<input id="rd" placeholder="Ronde 5, Top 8…" autocomplete="off"></label>
        <label class="f">Game<input id="gm" value="Game 1" autocomplete="off"></label>
        <label class="f">Résultat du joueur
          <select id="res"><option value="">Inconnu</option><option value="win">Victoire</option><option value="loss">Défaite</option></select>
        </label>
        <label class="f">Début de la game<input id="time" placeholder="1:02:05" autocomplete="off"></label>
      </div>
      <div><button type="button" class="btn alt" id="grab">Prendre le temps actuel de la vidéo</button></div>
    </section>

    <section class="finder" aria-label="Pokémon de la game">
      <div class="panel">
        <div class="phead"><h2>Pokémon de l'équipe alliée</h2></div>
        <input id="me-q" type="search" placeholder="Tape un nom (FR ou EN)" autocomplete="off" aria-label="Chercher un Pokémon du joueur">
        <p class="sel-row" id="me-lead"></p><p class="sel-row" id="me-back"></p>
        <div id="me-grid" class="grid"></div>
      </div>
      <div class="vs" aria-hidden="true">VS</div>
      <div class="panel">
        <div class="phead"><h2>Pokémon adverses</h2></div>
        <input id="opp-q" type="search" placeholder="Tape un nom (FR ou EN)" autocomplete="off" aria-label="Chercher un Pokémon adverse">
        <p class="sel-row" id="opp-lead"></p><p class="sel-row" id="opp-back"></p>
        <div id="opp-grid" class="grid"></div>
      </div>
    </section>
    <p class="hint">1er clic : lead (2 max, en vert). Clic suivant : derrière (en bleu). Encore un clic : retiré. Entrée ajoute le 1er résultat.</p>

    <div class="card-box">
      <div><button type="button" class="btn" id="save">Ajouter à la banque</button></div>
      <p id="status" class="status" aria-live="polite"></p>
      <ol class="done" id="done"></ol>
    </div>
  </main>

  <script src="names.js"></script>
  <script src="legal.js"></script>
  <script src="common.js"></script>
  <script src="github.js"></script>
  <script src="add.js"></script>
</body>
</html>
