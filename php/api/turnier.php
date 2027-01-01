<?php
// Stammtisch-Turnier (turnier.html): gemeinsamer Spielstand als Datei, keine Datenbank noetig.
//
// Neben diesem Skript entstehen:
//   turnier-state.php   der Spielstand
//   turnier-backup.php  eine Sicherung, alle paar Aenderungen erneuert
//   turnier-lock.php    leere Sperrdatei, damit nie zwei Aufrufe gleichzeitig schreiben
// Stand und Sicherung beginnen mit einer PHP-Zeile, die sofort abbricht - ein Aufruf im Browser
// liefert deshalb nichts, obwohl dort auch die Schiffe fuer Schiffe versenken und der Hash der
// Turnierleiter-PIN liegen. PIN vergessen: Stand und Sicherung per SFTP loeschen.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
define('HEAD', "<?php exit; ?>\n");
$GAMES = ['c4', 'bs', 'fox', 'pk', 'pf', 'ks', 'ka', 'hs', 'ha', 'sm', 'gw', 'ga', 'gd'];
define('LOGOS_N', 24);

function ok_id($id) { return is_string($id) && preg_match('/^[a-z][a-zA-Z0-9]{0,7}$/', $id) === 1; }
function ok_p($p) {
  return is_array($p) && count($p) === 2 && isset($p[0], $p[1]) && is_int($p[0]) && is_int($p[1])
    && $p[0] >= 0 && $p[0] < 8 && $p[1] >= 0 && $p[1] < 8 && $p[0] !== $p[1];
}
function ok_meta($m) {
  global $GAMES;
  if (!is_array($m) || !isset($m['rev'], $m['names'], $m['cfg']) || !is_int($m['rev'])) return false;
  if (!is_array($m['names']) || count($m['names']) !== 8) return false;
  foreach ($m['names'] as $n) if (!is_string($n) || strlen($n) > 80) return false;
  if (!is_array($m['cfg']) || !isset($m['cfg']['g']) || !is_array($m['cfg']['g'])
    || count($m['cfg']['g']) < 6 || count($m['cfg']['g']) > 7 || array_keys($m['cfg']['g']) !== range(0, count($m['cfg']['g']) - 1)) return false;
  foreach ($m['cfg']['g'] as $g) if (!in_array($g, $GAMES, true)) return false;
  if (!array_key_exists('groups', $m) || !array_key_exists('manual', $m) || !is_array($m['manual'])) return false;
  if (array_key_exists('bots', $m)) {
    if (!is_array($m['bots']) || count($m['bots']) !== 8) return false;
    foreach ($m['bots'] as $b) if (!is_bool($b)) return false;
  }
  if (array_key_exists('logos', $m)) {
    if (!is_array($m['logos']) || count($m['logos']) !== 8) return false;
    foreach ($m['logos'] as $x) if (!is_int($x) || $x < 0 || $x >= LOGOS_N) return false;
  }
  if ($m['groups'] !== null) {
    if (!ok_groups($m['groups']) || count($m['cfg']['g']) < RUNDEN[count(teilnehmer($m))]) return false;
  }
  return true;
}
function bs_valid($ships) {
  if (!is_array($ships) || count($ships) !== 5) return false;
  $lens = []; $all = [];
  foreach ($ships as $s) {
    if (!is_array($s)) return false;
    $lens[] = count($s);
    foreach ($s as $c) {
      if (!is_int($c) || $c < 0 || $c > 99 || isset($all[$c])) return false;
      $all[$c] = 1;
    }
  }
  sort($lens);
  return $lens === [2, 3, 3, 4, 5];
}
function is_bot($S, $i) {
  return is_int($i) && $i >= 0 && $i < 8 && is_array($S['meta']) && isset($S['meta']['bots'][$i]) && $S['meta']['bots'][$i] === true;
}
// Zufaellige Flotte 5-4-3-3-2, Schiffe beruehren sich nicht. Fuer Bots wuerfelt der Server,
// damit kein Geraet ihre Aufstellung kennt.
function bs_random() {
  while (true) {
    $occ = []; $ships = []; $ok = true;
    foreach ([5, 4, 3, 3, 2] as $L) {
      $placed = false;
      for ($t = 0; $t < 200 && !$placed; $t++) {
        $hor = mt_rand(0, 1) === 1;
        $x = mt_rand(0, $hor ? 10 - $L : 9);
        $y = mt_rand(0, $hor ? 9 : 10 - $L);
        $cells = [];
        for ($k = 0; $k < $L; $k++) $cells[] = ($y + ($hor ? 0 : $k)) * 10 + $x + ($hor ? $k : 0);
        $free = true;
        foreach ($cells as $c) {
          $cx = $c % 10; $cy = intdiv($c, 10);
          for ($dy = -1; $dy <= 1; $dy++) for ($dx = -1; $dx <= 1; $dx++) {
            $nx = $cx + $dx; $ny = $cy + $dy;
            if ($nx >= 0 && $nx < 10 && $ny >= 0 && $ny < 10 && isset($occ[$ny * 10 + $nx])) $free = false;
          }
        }
        if ($free) { foreach ($cells as $c) $occ[$c] = 1; $ships[] = $cells; $placed = true; }
      }
      if (!$placed) { $ok = false; break; }
    }
    if ($ok) return $ships;
  }
}
// Elfmeterschiessen: Tore, Schuesse und Sieger aus der Liste [Schuss, Sprung, Powerschuss, Tor]
function pk_state($k) {
  $g = [0, 0]; $n = [0, 0]; $used = [false, false]; $win = null;
  foreach ($k as $i => $x) { $s = $i % 2; $n[$s]++; if ($x[3]) $g[$s]++; if ($x[2]) $used[$s] = true; }
  if ($n[0] <= 5 && $n[1] <= 5) {
    if ($g[0] > $g[1] + 5 - $n[1]) $win = 0;
    elseif ($g[1] > $g[0] + 5 - $n[0]) $win = 1;
  }
  if ($win === null && $n[0] === $n[1] && $n[0] >= 5 && $g[0] !== $g[1]) $win = $g[0] > $g[1] ? 0 : 1;
  return ['used' => $used, 'win' => $win, 'shooter' => count($k) % 2];
}
function side_of($S, $h, $p) {
  if ($h === '') return -1;
  for ($i = 0; $i < 2; $i++) if ($S['seats'][$p[$i]] === $h) return $i;
  return -1;
}
function view($S, $h, $isAdm) {
  $me = null; $seats = [];
  foreach ($S['seats'] as $i => $x) { $seats[] = $x !== null; if ($h !== '' && $x === $h) $me = $i; }
  $mine = [];
  if ($me !== null) foreach ($S['sec'] as $id => $sec) {
    if (!isset($S['games'][$id])) continue;
    $side = array_search($me, $S['games'][$id]['p'], true);
    if ($side !== false && isset($sec[$side]) && $sec[$side] !== null) $mine[$id] = $sec[$side];
  }
  return ['v' => $S['v'], 'meta' => $S['meta'], 'seats' => $seats, 'me' => $me,
          'games' => (object)$S['games'], 'mine' => (object)$mine, 'votes' => $S['votes'],
          'adm' => [isset($S['admin']) && $S['admin'] !== null, $isAdm], 'kat' => q_da(), 'geo' => q_orte()];
}
function op(&$S, $a, $in, $h, $isAdm) {
  if ($a === 'claim') {
    $s = isset($in['seat']) ? $in['seat'] : null;
    if ($h === '' || !is_int($s) || $s < 0 || $s > 7) return 'bad';
    if (is_array($S['meta']) && $S['meta']['groups'] !== null && !in_array($s, teilnehmer($S['meta']), true)) return 'voll';   // das Turnier laeuft schon ohne diesen Platz
    foreach ($S['seats'] as $i => $x) if ($x === $h) { $S['seats'][$i] = null; if ($i !== $s) $S['votes'][$i] = null; }
    $S['seats'][$s] = $h;
    // Wer einen Bot-Platz nimmt, uebernimmt ihn
    if (is_bot($S, $s)) { $S['meta']['bots'][$s] = false; $S['meta']['rev']++; }
    return null;
  }
  if ($a === 'name') {
    // Wer einen Platz hat, darf den eigenen Namen eintragen
    $s = -1;
    if ($h !== '') foreach ($S['seats'] as $i => $x) if ($x === $h) $s = $i;
    if ($s < 0) return 'seat';
    if (!isset($in['name']) || !is_string($in['name'])) return 'bad';
    // nach Zeichen kuerzen, nie mitten in einem Umlaut
    $n = q_putz($in['name'], 18);
    if (!is_array($S['meta'])) {
      $S['meta'] = ['rev' => 0, 'names' => array_fill(0, 8, ''), 'bots' => array_fill(0, 8, false), 'logos' => [0, 1, 2, 3, 4, 5, 6, 7], 'groups' => null,
                    'cfg' => ['g' => ['c4', 'bs', 'fox', 'c4', 'bs', 'fox', 'fox']], 'manual' => []];
    }
    if (array_key_exists('logo', $in)) {
      $l = $in['logo'];
      if (!is_int($l) || $l < 0 || $l >= LOGOS_N) return 'bad';
      // Jedes Logo gibt es nur einmal. Liegt es auf einem Platz ohne Mitspieler, wird getauscht.
      $L = isset($S['meta']['logos']) ? $S['meta']['logos'] : [0, 1, 2, 3, 4, 5, 6, 7];
      foreach ($L as $j => $x) if ($j !== $s && $x === $l) {
        if ($S['seats'][$j] !== null) return 'logo';
        $L[$j] = $L[$s];
      }
      $L[$s] = $l; $S['meta']['logos'] = $L;
    }
    $S['meta']['names'][$s] = trim($n); $S['meta']['rev']++;
    return null;
  }
  if ($a === 'vote') {
    // Vor der Auslosung stimmt jeder Mitspieler ab, welche Spiele ihm gefallen
    global $GAMES;
    $s = -1;
    if ($h !== '') foreach ($S['seats'] as $i => $x) if ($x === $h) $s = $i;
    if ($s < 0) return 'seat';
    $g = isset($in['games']) ? $in['games'] : null;
    if (!is_array($g) || count($g) > 20) return 'bad';
    foreach ($g as $k) if (!in_array($k, $GAMES, true)) return 'bad';
    if (is_array($S['meta']) && $S['meta']['groups'] !== null) return 'late';
    $S['votes'][$s] = array_values(array_unique($g));
    return null;
  }
  if ($a === 'admin') {
    if (!$isAdm) return 'admin';
    $np = isset($in['newpin']) ? $in['newpin'] : null;
    if (!is_string($np) || strlen($np) > 64 || ($np !== '' && strlen($np) < 4)) return 'bad';
    $S['admin'] = $np === '' ? null : hash('sha256', 'turnier:' . $np);
    return null;
  }
  if ($a === 'frei') {
    // Turnierleitung macht vor dem Start einen Platz frei
    if (!$isAdm) return 'admin';
    $s = isset($in['seat']) ? $in['seat'] : null;
    if (!is_int($s) || $s < 0 || $s > 7 || !is_array($S['meta'])) return 'bad';
    if ($S['meta']['groups'] !== null) return 'late';
    $S['seats'][$s] = null; $S['votes'][$s] = null; $S['meta']['names'][$s] = '';
    if (is_bot($S, $s)) $S['meta']['bots'][$s] = false;
    $S['meta']['rev']++;
    return null;
  }
  if ($a === 'release') {
    foreach ($S['seats'] as $i => $x) if ($x === $h) { $S['seats'][$i] = null; $S['votes'][$i] = null; }
    return null;
  }
  if ($a === 'meta') {
    if (!$isAdm) return 'admin';
    $m = isset($in['meta']) ? $in['meta'] : null;
    if (!ok_meta($m)) return 'bad';
    if (($S['meta'] ? $S['meta']['rev'] : 0) !== $m['rev'] - 1) return 'conflict';
    $S['meta'] = $m; return null;
  }
  if ($a === 'reset') {
    if (!$isAdm) return 'admin';
    $m = isset($in['meta']) ? $in['meta'] : null;
    if (!ok_meta($m)) return 'bad';
    // Zwei Geraete losen gleichzeitig aus: nur die erste Auslosung zaehlt
    if (empty($in['seats']) && is_array($S['meta']) && $m['rev'] !== $S['meta']['rev'] + 1) return 'conflict';
    // Gerade hat sich noch jemand hingesetzt: neu zaehlen, sonst fehlt er im Turnier
    if (empty($in['seats']) && $m['groups'] !== null) foreach ($S['seats'] as $i => $x) if ($x !== null && !in_array($i, teilnehmer($m), true)) return 'conflict';
    $S['meta'] = $m; $S['games'] = []; $S['sec'] = [];
    if (!empty($in['seats'])) $S['seats'] = array_fill(0, 8, null);
    if (!empty($in['seats']) || $m['groups'] === null) $S['votes'] = array_fill(0, 8, null);   // neues Turnier: neu abstimmen
    return null;
  }
  if ($a === 'game') {
    $id = isset($in['id']) ? $in['id'] : null;
    if (!ok_id($id) || !array_key_exists('game', $in)) return 'bad';
    $g = $in['game'];
    if ($g === null) { if (!$isAdm) return 'admin'; unset($S['games'][$id], $S['sec'][$id]); return null; }
    if (!is_array($g) || !isset($g['t'], $g['p'], $g['rev']) || !in_array($g['t'], ['c4', 'fox', 'pf', 'lot'], true)
        || !ok_p($g['p']) || !is_int($g['rev'])) return 'bad';
    // Losentscheid: nur fuer Partien, in denen beide Plaetze Bots sind
    if ($g['t'] === 'lot' && (!isset($g['win']) || ($g['win'] !== 0 && $g['win'] !== 1)
        || !is_bot($S, $g['p'][0]) || !is_bot($S, $g['p'][1]))) return 'bad';
    $cur = isset($S['games'][$id]) ? $S['games'][$id] : null;
    $same = $cur && $cur['t'] === $g['t'] && $cur['p'][0] === $g['p'][0] && $cur['p'][1] === $g['p'][1];
    if ($g['rev'] !== ($same ? $cur['rev'] + 1 : 1)) return 'conflict';
    if (!$same && !geplant($S['meta'], $id, $g['t'], $g['p'])) return 'late';
    $S['games'][$id] = $g; unset($S['sec'][$id]); return null;
  }
  if ($a === 'bsplace') {
    $id = isset($in['id']) ? $in['id'] : null;
    $p = isset($in['p']) ? $in['p'] : null;
    $ships = isset($in['ships']) ? $in['ships'] : null;
    if (!ok_id($id) || !ok_p($p)) return 'bad';
    $bot = -1;
    if (isset($in['bot']) && is_bot($S, $in['bot'])) { $k = array_search($in['bot'], $p, true); if ($k !== false) $bot = $k; }
    if ($bot < 0 && !bs_valid($ships)) return 'bad';
    $side = $bot >= 0 ? $bot : side_of($S, $h, $p); if ($side < 0) return 'seat';
    if ($bot >= 0) $ships = bs_random();
    $g = isset($S['games'][$id]) ? $S['games'][$id] : null;
    if (!($g && $g['t'] === 'bs' && $g['p'][0] === $p[0] && $g['p'][1] === $p[1])) {
      if (!geplant($S['meta'], $id, 'bs', $p)) return 'late';
      $g = ['t' => 'bs', 'p' => [$p[0], $p[1]], 'ready' => [false, false], 'shots' => [[], []],
            'sunk' => [[], []], 'turn' => 0, 'win' => null, 'rev' => 0];
      $S['sec'][$id] = [null, null];
    }
    if ($g['ready'][0] && $g['ready'][1]) return 'late';
    if ($bot >= 0 && $g['ready'][$side]) return 'late';
    $clean = []; foreach ($ships as $s) $clean[] = array_values($s);
    $S['sec'][$id][$side] = $clean;
    $g['ready'][$side] = true; $g['rev']++;
    $S['games'][$id] = $g; return null;
  }
  if ($a === 'bsshoot') {
    $id = isset($in['id']) ? $in['id'] : null;
    $c = isset($in['cell']) ? $in['cell'] : null;
    if (!ok_id($id) || !isset($S['games'][$id], $S['sec'][$id]) || !is_int($c) || $c < 0 || $c > 99) return 'bad';
    $g = $S['games'][$id];
    if ($g['t'] !== 'bs') return 'bad';
    if (!($g['ready'][0] && $g['ready'][1]) || $g['win'] !== null) return 'late';
    $side = side_of($S, $h, $g['p']);
    if (isset($in['as']) && is_bot($S, $in['as'])) { $k = array_search($in['as'], $g['p'], true); if ($k !== false) $side = $k; }
    if ($side < 0) return 'seat';
    if ($side !== $g['turn']) return 'turn';
    foreach ($g['shots'][$side] as $s) if ($s[0] === $c) return 'bad';
    $ship = null;
    foreach ($S['sec'][$id][1 - $side] as $s) if (in_array($c, $s, true)) { $ship = $s; break; }
    $g['shots'][$side][] = [$c, $ship ? 1 : 0];
    if ($ship) {
      $hits = [];
      foreach ($g['shots'][$side] as $s) if ($s[1]) $hits[$s[0]] = 1;
      $all = true;
      foreach ($ship as $x) if (!isset($hits[$x])) { $all = false; break; }
      if ($all) {
        $g['sunk'][1 - $side][] = $ship;
        if (count($g['sunk'][1 - $side]) === 5) { $g['win'] = $side; $g['reveal'] = $S['sec'][$id]; }
      }
    } else {
      $g['turn'] = 1 - $side;
    }
    $g['rev']++;
    $S['games'][$id] = $g; return null;
  }
  if ($a === 'pkpick') {
    // Elfmeterschiessen: beide waehlen gleichzeitig und verdeckt. Erst wenn beide Wahlen da sind,
    // steht das Ergebnis im Spielstand.
    $id = isset($in['id']) ? $in['id'] : null;
    $p = isset($in['p']) ? $in['p'] : null;
    $z = isset($in['z']) ? $in['z'] : null;
    $n = isset($in['n']) ? $in['n'] : null;
    if (!ok_id($id) || !ok_p($p) || !is_int($z) || $z < 0 || $z > 5 || !is_int($n)) return 'bad';
    $side = side_of($S, $h, $p);
    if (isset($in['as']) && is_bot($S, $in['as'])) { $k = array_search($in['as'], $p, true); if ($k !== false) $side = $k; }
    if ($side < 0) return 'seat';
    $g = isset($S['games'][$id]) ? $S['games'][$id] : null;
    if (!($g && $g['t'] === 'pk' && $g['p'][0] === $p[0] && $g['p'][1] === $p[1])) {
      if ($n !== 0 || !geplant($S['meta'], $id, 'pk', $p)) return 'late';
      $g = ['t' => 'pk', 'p' => [$p[0], $p[1]], 'k' => [], 'got' => [false, false], 'win' => null, 'rev' => 0];
      $S['sec'][$id] = [null, null];
    }
    if ($g['win'] !== null || $n !== count($g['k']) || $g['got'][$side]) return 'late';
    $st = pk_state($g['k']); $o = $st['shooter'];
    $pow = isset($in['pow']) && $in['pow'] === true && $side === $o && !$st['used'][$side];
    $S['sec'][$id][$side] = [$z, $pow];
    $g['got'][$side] = true;
    if ($g['got'][0] && $g['got'][1]) {
      $shot = $S['sec'][$id][$o]; $save = $S['sec'][$id][1 - $o];
      // Gehalten: richtiges Feld immer, richtige Seite bei falscher Hoehe jedes zweite Mal (Powerschuss nie)
      $held = $shot[0] === $save[0] || (!$shot[1] && $shot[0] % 3 === $save[0] % 3 && mt_rand(0, 1) === 1);
      $g['k'][] = [$shot[0], $save[0], $shot[1], !$held];
      $g['got'] = [false, false]; $S['sec'][$id] = [null, null];
      $g['win'] = pk_state($g['k'])['win'];
    }
    $g['rev']++;
    $S['games'][$id] = $g; return null;
  }
  if (in_array($a, ['qready', 'qnext', 'qpass', 'qguess', 'qpick', 'qlie'], true)) {
    if (!isset($in['id']) || !ok_id($in['id']) || ($a === 'qready' && !(isset($in['p']) && ok_p($in['p'])))) return 'bad';
    return q_op($S, $a, $in, $h, microtime(true));
  }
  return 'bad';
}

// Turnierformen fuer 2 bis 8 Leute, dieselben Tabellen wie in turnier.html.
// 2: Duell (d0 bis d4). 3 bis 6: jeder gegen jeden, dann Finalspiele. 7 und 8: zwei Gruppen, dann Finalrunde.
const RUNDEN = [2 => 5, 3 => 7, 4 => 5, 5 => 6, 6 => 6, 7 => 6, 8 => 6];
const PAAR = [
  3 => [[[0, 1]], [[2, 0]], [[1, 2]], [[1, 0]], [[0, 2]], [[2, 1]]],
  4 => [[[0, 1], [2, 3]], [[2, 0], [3, 1]], [[0, 3], [1, 2]]],
  6 => [[[0, 5], [4, 1], [2, 3]], [[5, 3], [4, 0], [1, 2]], [[5, 1], [3, 0], [2, 4]], [[4, 5], [0, 2], [1, 3]], [[2, 5], [0, 1], [3, 4]]]];
const KO = [
  3 => ['f1' => 6], 4 => ['s0' => 3, 's1' => 3, 'f1' => 4, 'f3' => 4], 5 => ['f1' => 5, 'f3' => 5], 6 => ['f1' => 5, 'f3' => 5, 'f5' => 5],
  7 => ['q1' => 3, 'q2' => 3, 'q3' => 3, 's0' => 4, 's1' => 4, 't1' => 4, 'f1' => 5, 'f3' => 5, 'f5' => 5],
  8 => ['q0' => 3, 'q1' => 3, 'q2' => 3, 'q3' => 3, 's0' => 4, 's1' => 4, 't0' => 4, 't1' => 4, 'f1' => 5, 'f3' => 5, 'f5' => 5, 'f7' => 5]];
// Erlaubt sind eine Gruppe mit 2 bis 6 Leuten oder zwei mit 4 und 4 oder 4 und 3, niemand doppelt
function ok_groups($g) {
  if (!is_array($g) || !$g || array_keys($g) !== range(0, count($g) - 1)) return false;
  $len = []; $da = [];
  foreach ($g as $grp) {
    if (!is_array($grp) || !$grp || array_keys($grp) !== range(0, count($grp) - 1)) return false;
    foreach ($grp as $x) { if (!is_int($x) || $x < 0 || $x > 7 || isset($da[$x])) return false; $da[$x] = 1; }
    $len[] = count($grp);
  }
  return $len === [4, 4] || $len === [4, 3] || (count($len) === 1 && $len[0] >= 2 && $len[0] <= 6);
}
function teilnehmer($m) { return is_array($m) && is_array($m['groups']) ? call_user_func_array('array_merge', $m['groups']) : []; }
// Gibt es diese Partie im Turnier? Ein Geraet mit altem Stand soll keine laufende Partie ersetzen koennen.
// Geprueft werden Partie, Spiel der Runde und vor der Finalrunde die Paarung.
function geplant($m, $id, $t, $p) {
  if (!is_array($m) || !ok_groups($m['groups'])) return false;
  $G = $m['groups']; $n = count(teilnehmer($m));
  if ($n === 2) {
    if (!preg_match('/^d([0-4])$/D', $id, $x)) return false;
    $r = (int)$x[1];
    if ($p[0] !== $G[0][$r % 2] || $p[1] !== $G[0][1 - $r % 2]) return false;
  } elseif (preg_match('/^g([AB])(\d)(\d)$/D', $id, $x)) {
    $r = (int)$x[2]; $gi = $x[1] === 'A' ? 0 : 1;
    if (!isset($G[$gi])) return false;
    $g = $G[$gi]; $T = PAAR[count($G) === 2 ? 4 : (count($g) === 5 ? 6 : count($g))];
    if (!isset($T[$r][(int)$x[3]])) return false;
    $i = $T[$r][(int)$x[3]];
    if (!isset($g[$i[0]], $g[$i[1]]) || $p[0] !== $g[$i[0]] || $p[1] !== $g[$i[1]]) return false;
  } elseif (isset(KO[$n][$id])) $r = KO[$n][$id];
  else return false;
  return $t === 'lot' || $m['cfg']['g'][$r] === $t;
}
// ------------------------------------------------------------------ Quizduelle aus der Stammtisch-Gaudi
// Karriere raten (ks Stars, ka Oesterreich & Salzburg), Hoeher oder tiefer (hs, ha), Schmaeh (sm).
// Fragen und Antworten kommen aus den Dateien der Gaudi (party-karriere.php, party-vergleich.php,
// party-fragen.php im selben Ordner). Die Uhr laeuft hier: jeder Abruf eines offenen Quizduells prueft,
// ob eine Frist vorbei ist. Dieselben Regeln stehen fuer den Testmodus in turnier.html.
$QT = ['ks' => 'k', 'ka' => 'k', 'hs' => 'h', 'ha' => 'h', 'sm' => 's', 'gw' => 'g', 'ga' => 'g', 'gd' => 'g'];
$QR = ['k' => ['zeit' => 45, 'sieg' => 3, 'n' => 7, 'max' => 12, 'show' => 9], 'h' => ['zeit' => 12, 'n' => 7, 'max' => 15, 'show' => 6],
       's' => ['luege' => 75, 'wahl' => 35, 'n' => 3, 'max' => 5, 'show' => 15], 'g' => ['zeit' => 75, 'rest' => 20, 'leben' => 6000, 'max' => 8, 'show' => 19]];
$QANS = null; $QCH = false;
const BUILD = 'f02d06e1';   // gleiche Kennung wie in turnier.html, so merkt die Seite, wenn eine neue Fassung online ist
function q_da() { static $r = null; if ($r === null) $r = is_file(__DIR__ . '/party-karriere.php') && is_file(__DIR__ . '/party-vergleich.php') && is_file(__DIR__ . '/party-fragen.php'); return $r; }
function q_orte() { static $r = null; if ($r === null) $r = is_file(__DIR__ . '/party-orte.php'); return $r; }
// Sind die Daten fuer dieses Spiel da?
function q_hat($t) { global $QT; return is_string($t) && isset($QT[$t]) && $QT[$t] === 'g' ? q_orte() : q_da(); }
function q_daten($n) { static $c = []; if (!isset($c[$n])) $c[$n] = require __DIR__ . '/party-' . $n . '.php'; return $c[$n]; }
function q_in($a, $b) { return $a + ($b - $a) * mt_rand() / mt_getrandmax(); }
function q_putz($t, $max) {
  if (!is_string($t) || preg_match('//u', $t) !== 1) return '';
  $t = preg_replace('/[\x{0000}-\x{001F}\x{007F}\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}]+/u', ' ', $t);
  $t = trim(preg_replace('/\s+/u', ' ', $t));
  if (preg_match('/^.{0,' . (int)$max . '}/us', $t, $m)) $t = $m[0];
  return trim($t);
}
// Schreibweise vereinheitlichen: Akzente weg, ae = ä = a, nur Buchstaben und Ziffern
function q_norm($t) {
  $t = strtr((string)$t, [
    'ä'=>'a','ö'=>'o','ü'=>'u','Ä'=>'a','Ö'=>'o','Ü'=>'u','ß'=>'ss','ẞ'=>'ss','á'=>'a','à'=>'a','â'=>'a','ã'=>'a','å'=>'a','ă'=>'a','ą'=>'a',
    'Á'=>'a','À'=>'a','Â'=>'a','Ã'=>'a','Å'=>'a','æ'=>'a','Æ'=>'a','ç'=>'c','ć'=>'c','č'=>'c','Ç'=>'c','Ć'=>'c','Č'=>'c','đ'=>'d','Đ'=>'d','ď'=>'d',
    'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e','ě'=>'e','ę'=>'e','É'=>'e','È'=>'e','Ê'=>'e','ğ'=>'g','Ğ'=>'g','í'=>'i','ì'=>'i','î'=>'i','ï'=>'i','ı'=>'i','İ'=>'i','Í'=>'i',
    'ł'=>'l','Ł'=>'l','ñ'=>'n','ń'=>'n','ň'=>'n','Ñ'=>'n','ó'=>'o','ò'=>'o','ô'=>'o','õ'=>'o','ø'=>'o','ő'=>'o','Ó'=>'o','Ø'=>'o','œ'=>'o',
    'ř'=>'r','Ř'=>'r','ś'=>'s','š'=>'s','ş'=>'s','ș'=>'s','Ś'=>'s','Š'=>'s','Ş'=>'s','ť'=>'t','ţ'=>'t','ț'=>'t','ú'=>'u','ù'=>'u','û'=>'u','ů'=>'u','ű'=>'u','Ú'=>'u',
    'ý'=>'y','ž'=>'z','ź'=>'z','ż'=>'z','Ž'=>'z','Ż'=>'z','-'=>' ']);
  $t = str_replace(['ae', 'oe', 'ue'], ['a', 'o', 'u'], strtolower($t));
  return trim(preg_replace('/\s+/', ' ', preg_replace('/[^a-z0-9 ]+/', '', $t)));
}
function q_gleich($a, $b) {
  if ($a === '' || $b === '') return false;
  if ($a === $b) return true;
  $l = min(strlen($a), strlen($b));
  if ($l < 5 || strlen($a) > 60 || strlen($b) > 60) return false;
  return levenshtein($a, $b) <= ($l >= 8 ? 2 : 1);
}
// "das Einhorn" und "ein Einhorn" sind dieselbe Antwort
function q_kern($t) {
  return trim(preg_replace('/^(der|die|das|den|dem|ein|eine|einen|einem|einer|eines|sein|seine|seinen|ihr|ihre|ihren|ihrer|am|im|an|in|auf|zu|zum|zur|mit)\s+/', '', q_norm($t) . ' '));
}
function q_kar($id) { foreach (q_daten('karriere') as $c) if ($c['id'] === $id) return $c; return null; }
// Stars: die bekanntesten Namen. Oesterreich & Salzburg: Oesterreicher und alle, die bei Salzburg gespielt haben.
function q_pool($t) {
  if ($t === 'sm') return array_keys(q_daten('fragen')['fragen']);
  $out = []; $star = []; $oe = [];
  foreach (q_daten('karriere') as $c) {
    $at = in_array('at', $c['tag'], true) || in_array('sbg', $c['tag'], true);
    if ($c['lv'] === 1) $star[$c['n']] = 1;
    if ($at) $oe[$c['n']] = 1;
    if ($t === 'ks' ? $c['lv'] === 1 : $at) $out[] = $c['id'];
  }
  if ($t === 'ks' || $t === 'ka') return $out;
  $out = [];
  foreach (q_daten('vergleich') as $i => $p) {
    if ($t === 'hs' ? (isset($star[$p['n']]) || (int)$p['v']['peak'] >= 80000000)
                    : ($p['nat'] === 'Österreich' || isset($oe[$p['n']]) || strpos($p['c'], 'Salzburg') !== false)) $out[] = $i;
  }
  return $out;
}
// Was schon dran war, kommt erst wieder, wenn der Vorrat aufgebraucht ist
function q_zieh(&$S, $t) {
  $all = q_pool($t);
  if (!isset($S['used'][$t])) $S['used'][$t] = [];
  $frei = array_values(array_diff($all, $S['used'][$t]));
  if (!$frei) { $S['used'][$t] = []; $frei = $all; }
  $x = $frei[mt_rand(0, count($frei) - 1)];
  $S['used'][$t][] = $x; return $x;
}
function q_vergleich($t, $x) {
  $P = q_daten('vergleich'); $pool = q_pool($t);
  // Art => [Gewicht, Mindestwert, kleinster und groesster Faktor bzw. Abstand]
  $A = $t === 'hs'
    ? ['peak' => [4, 8000000, 1.25, 3], 'fee' => [3, 8000000, 1.25, 3], 'caps' => [3, 40, 1.15, 2], 'ig' => [3, 10, 1.25, 3], 'cl' => [2, 8, 1.3, 3], 'bl' => [3, 20, 1.2, 3], 'pl' => [2, 20, 1.2, 3], 'h' => [2, 150, 4, 25], 'y' => [2, 0, 400, 3000]]
    : ['peak' => [4, 1000000, 1.3, 4], 'fee' => [3, 1000000, 1.3, 4], 'caps' => [4, 10, 1.25, 3], 'ig' => [3, 3, 1.4, 4], 'cl' => [1, 2, 1.5, 4], 'bl' => [3, 5, 1.3, 4], 'pl' => [1, 3, 1.4, 4], 'h' => [2, 150, 4, 25], 'y' => [2, 0, 400, 3000]];
  $topf = []; $hat = [];
  foreach ($A as $k => $a) {
    for ($j = 0; $j < $a[0]; $j++) $topf[] = $k;
    $hat[$k] = [];
    foreach ($pool as $i) { $v = $P[$i]['v'][$k]; if ($v !== null && ($k === 'y' || $v >= $a[1])) $hat[$k][] = $i; }
  }
  $best = null;
  for ($v = 0; $v < 3000; $v++) {
    $k = $topf[mt_rand(0, count($topf) - 1)]; $a = $A[$k]; $H = $hat[$k]; $n = count($H);
    if ($n < 2 || ($k === $x['kat'] && $v < 1500)) continue;
    $i = $H[mt_rand(0, $n - 1)]; $j = $H[mt_rand(0, $n - 1)]; if ($i === $j) continue;
    $p = $P[$i]['v'][$k]; $q = $P[$j]['v'][$k];
    if ($k === 'h') $d = abs($p - $q);
    elseif ($k === 'y') $d = abs(strtotime($p . ' UTC') - strtotime($q . ' UTC')) / 86400;
    else {
      // Wer noch spielt, koennte seit dem Datenstand aufgeholt haben: dann mehr Abstand verlangen
      $jung = $p < $q ? $P[$i]['act'] : $P[$j]['act'];
      $d = max($p, $q) / min($p, $q) - ($jung ? 0.2 : 0);
    }
    if ($d < $a[2] || $d > $a[3]) continue;
    $best = [$k, $i, $j];
    if (!in_array($i, $x['u'], true) && !in_array($j, $x['u'], true)) break;
  }
  return $best;
}
// --- Ortsraten ---
// Beide starten mit 6000 Leben. Je Ort gibt es bis zu 5000 Punkte, der Unterschied kostet den Schlechteren Leben,
// ab der dritten Runde mal g_mal. $GEO = nach so vielen Kilometern sind noch 37 Prozent der Punkte uebrig, $GEOVOLL = so nah
// gibt es alle Punkte, denn ein Foto wird oft ein Stueck neben dem Motiv gemacht.
$GEO = ['gw' => 1492, 'ga' => 60, 'gd' => 6.5]; $GEOVOLL = ['gw' => 2, 'ga' => 0.5, 'gd' => 0.15];
function g_mal($r) { $m = [1, 1, 1.5, 2, 2.5, 3, 3.5, 4]; return $m[min($r, 7)]; }
function g_km($a, $b) {
  $x = sin(deg2rad($b[0] - $a[0]) / 2); $y = sin(deg2rad($b[1] - $a[1]) / 2);
  return 12742 * asin(min(1, sqrt($x * $x + cos(deg2rad($a[0])) * cos(deg2rad($b[0])) * $y * $y)));
}
function g_pkt($t, $km) { global $GEO, $GEOVOLL; return $km <= $GEOVOLL[$t] ? 5000 : (int)round(5000 * exp(-($km - $GEOVOLL[$t]) / $GEO[$t])); }
function g_ort($id) { foreach (q_daten('orte')['orte'] as $o) if ($o['id'] === $id) return $o; return null; }
function g_pool($t) { $r = []; foreach (q_daten('orte')['orte'] as $o) if (strpos($o['in'], $t[1]) !== false) $r[] = $o; return $r; }
// Laender mit vielen Bildern sollen nicht ueberwiegen, und in einer Partie kommt jedes Land (daheim: jeder Ort) moeglichst nur einmal dran
function g_zieh(&$S, $t, &$x) {
  $all = g_pool($t); $n = []; foreach ($all as $o) $n[$o['g']] = (isset($n[$o['g']]) ? $n[$o['g']] : 0) + 1;
  $used = isset($S['used'][$t]) ? $S['used'][$t] : []; $frei = [];
  foreach ($all as $o) if (!in_array($o['id'], $used, true)) $frei[] = $o;
  if (!$frei) { $used = []; $frei = $all; }
  $neu = []; foreach ($frei as $o) if (!in_array($o['g'], $x['u'], true)) $neu[] = $o;
  if ($neu) $frei = $neu;
  $w = []; foreach ($frei as $o) $w[] = ($o['a'] === 'f' ? 1 : 2) / sqrt($n[$o['g']]);
  $z = q_in(0, array_sum($w)); $i = 0; while ($i < count($w) - 1 && ($z -= $w[$i]) > 0) $i++;
  $used[] = $frei[$i]['id']; $S['used'][$t] = $used; $x['u'][] = $frei[$i]['g']; return $frei[$i]['id'];
}
// Computer: manchmal ziemlich genau, sonst irgendwo in der Gegend
function g_bot($t, $id) {
  global $GEO; $o = g_ort($id); $p = [$o['la'], $o['lo']];
  if (mt_rand(0, 99) < 30) { $d = $GEO[$t] * q_in(0.02, 0.3) / 111.2; $w = q_in(0, 2 * M_PI); return [max(-85, min(85, $p[0] + $d * cos($w))), $p[1] + $d * sin($w) / cos(deg2rad($p[0]))]; }
  $L = []; foreach (g_pool($t) as $q) if ($q['id'] !== $id) $L[] = [g_km($p, [$q['la'], $q['lo']]), $q['la'], $q['lo']];
  usort($L, function ($a, $b) { return $a[0] < $b[0] ? -1 : ($a[0] > $b[0] ? 1 : 0); });
  $q = $L[mt_rand(0, (int)ceil(count($L) * 0.3) - 1)]; return [$q[1], $q[2]];
}
// Hat einer getippt, laeuft fuer den anderen nur mehr eine kurze Frist
function g_rest(&$g, $now) { global $QR; if ($g['got'][0] !== $g['got'][1]) $g['bis'] = min($g['bis'], $now + $QR['g']['rest']); }
function g_bild($o) {
  if ($o['a'] === 's') {
    $b = q_daten('orte')['basis'][$o['b']]; $i = preg_replace('/^(.{8})(.{4})(.{4})(.{4})(.{12})$/', '$1-$2-$3-$4-$5', $o['i']);
    $u = strpos($b, '^') !== false ? str_replace('^', preg_replace('/^(..)(..)(..)(..)-/', '$1/$2/$3/$4/', $i), $b) : str_replace('@', $i, $b);
    // w = Koordinaten, nicht im Klartext, damit der Ort nicht gleich im ersten Blick auf die Daten steht
    $w = []; foreach ([$o['la'] + 90, $o['lo'] + 180] as $v) $w[] = strrev(base_convert((string)(int)round($v * 1e5), 10, 36));
    return ['a' => 's', 'u' => 'https://' . $u, 'id' => $i, 'az' => $o['az'], 'c' => $o['c'], 'w' => implode('.', $w)];
  }
  $i = strrpos($o['f'], '/') + 1; $f = rawurlencode(substr($o['f'], $i));
  return ['a' => $o['a'], 'u' => 'https://upload.wikimedia.org/wikipedia/commons/thumb/' . substr($o['f'], 0, $i) . $f . '/' . ($o['a'] === 'p' ? 1280 : 1920) . 'px-' . $f];
}
function g_link($o) {
  return $o['a'] === 's' ? 'https://api.panoramax.xyz/?focus=pic&pic=' . g_bild($o)['id'] : 'https://commons.wikimedia.org/wiki/File:' . rawurlencode(substr($o['f'], strrpos($o['f'], '/') + 1));
}
function q_sieger($d) {
  $P = q_daten('vergleich'); $x = $P[$d[1]]['v'][$d[0]]; $y = $P[$d[2]]['v'][$d[0]];
  if ($d[0] === 'y') return $x < $y ? 0 : 1;   // frueher geboren = aelter
  return $x > $y ? 0 : 1;
}
function q_runde(&$S, $id, $now) {
  global $QT, $QR;
  $g = &$S['games'][$id]; $x = &$S['sec'][$id]; $k = $QT[$g['t']];
  $g['got'] = [false, false]; $x['bot'] = [null, null];
  if ($k === 'k') {
    $x['q'] = q_zieh($S, $g['t']); $x['bad'] = []; $x['ok'] = null; $x['zu'] = [0, 0];
    $g['ph'] = 'play'; $g['ab'] = $now + 3; $g['bis'] = $g['ab'] + $QR['k']['zeit'];
  } elseif ($k === 'g') {
    if (!isset($x['u'])) $x['u'] = [];
    $x['q'] = g_zieh($S, $g['t'], $x); $x['tipp'] = [null, null]; $x['erg'] = null;
    $g['ph'] = 'play'; $g['ab'] = $now + 4; $g['bis'] = $g['ab'] + $QR['g']['zeit'];
  } elseif ($k === 'h') {
    if (!isset($x['u'])) { $x['u'] = []; $x['zeit'] = [0, 0]; $x['kat'] = ''; }
    $x['q'] = q_vergleich($g['t'], $x); $x['kat'] = $x['q'][0]; $x['u'][] = $x['q'][1]; $x['u'][] = $x['q'][2]; $x['tipp'] = [null, null];
    $g['ph'] = 'play'; $g['ab'] = $now + 2; $g['bis'] = $g['ab'] + $QR['h']['zeit'];
  } else {
    $x['q'] = q_zieh($S, $g['t']); $x['text'] = [null, null]; $x['opt'] = []; $x['tipp'] = [null, null];
    $g['ph'] = 'lie'; $g['ab'] = $now; $g['bis'] = $now + $QR['s']['luege'];
  }
}
// Runde aufloesen: $plus = Punkte dieser Runde. Danach steht vielleicht schon der Sieger fest.
function q_show(&$S, $id, $now, $plus) {
  global $QT, $QR;
  $g = &$S['games'][$id]; $x = &$S['sec'][$id]; $k = $QT[$g['t']]; $R = $QR[$k]; $n = $g['r'] + 1;
  $g['pts'] = [$g['pts'][0] + $plus[0], $g['pts'][1] + $plus[1]]; $g['log'][] = $plus;
  $g['ph'] = 'show'; $g['ab'] = $now; $g['bis'] = $now + $R['show']; $g['got'] = [false, false]; $x['bot'] = [null, null];
  $d = $g['pts'][0] - $g['pts'][1]; $lead = $d > 0 ? 0 : 1;
  if ($k === 'g') {
    $g['pts'] = [max(0, $g['pts'][0]), max(0, $g['pts'][1])];
    if (!$g['pts'][1 - $lead] || $n >= $R['max']) $g['win'] = $d !== 0 ? $lead : mt_rand(0, 1);
    return;
  }
  if ($k === 'k' ? $g['pts'][$lead] >= $R['sieg'] : ($k === 'h' ? abs($d) > max(0, $R['n'] - $n) : false)) $g['win'] = $lead;
  elseif ($n >= $R['n'] && $d !== 0) $g['win'] = $lead;
  elseif ($n >= $R['max']) $g['win'] = $k === 'h' && $x['zeit'][0] != $x['zeit'][1] ? ($x['zeit'][0] < $x['zeit'][1] ? 0 : 1) : mt_rand(0, 1);
}
function q_wahl(&$S, $id, $now) {
  global $QR;
  $g = &$S['games'][$id]; $x = &$S['sec'][$id]; $f = q_daten('fragen')['fragen'][$x['q']];
  $opt = [['x' => $f['a'], 'von' => [], 'wahr' => 1]];
  foreach ($x['text'] as $i => $t) {
    if ($t === null) continue;
    $gl = -1; foreach ($opt as $k => $o) if ($k && q_kern($o['x']) === q_kern($t)) $gl = $k;
    if ($gl >= 0) $opt[$gl]['von'][] = $i; else $opt[] = ['x' => $t, 'von' => [$i], 'wahr' => 0];
  }
  $d = $f['d']; shuffle($d);   // das Haus hilft mit eigenen Luegen aus
  while (count($opt) < 5 && $d) {
    $t = array_pop($d); $neu = true;
    foreach ($opt as $o) if (q_kern($o['x']) === q_kern($t)) $neu = false;
    if ($neu) $opt[] = ['x' => $t, 'von' => [], 'wahr' => 0];
  }
  shuffle($opt);
  $x['opt'] = $opt; $x['bot'] = [null, null];
  $g['ph'] = 'pick'; $g['got'] = [false, false]; $g['ab'] = $now; $g['bis'] = $now + $QR['s']['wahl'];
}
function q_loesen(&$S, $id, $now) {
  global $QT, $QR;
  $x = &$S['sec'][$id]; $k = $QT[$S['games'][$id]['t']]; $p = [0, 0];
  if ($k === 'k') { if ($x['ok']) $p[$x['ok'][0]] = 1; }
  elseif ($k === 'g') {
    $o = g_ort($x['q']); $t = $S['games'][$id]['t']; $x['erg'] = [null, null];
    foreach ([0, 1] as $i) if ($x['tipp'][$i]) { $km = g_km($x['tipp'][$i], [$o['la'], $o['lo']]); $x['erg'][$i] = [round($km, 2), g_pkt($t, $km)]; }
    $a = $x['erg'][0] ? $x['erg'][0][1] : 0; $b = $x['erg'][1] ? $x['erg'][1][1] : 0;
    if ($a !== $b) $p[$a < $b ? 0 : 1] = -(int)round(abs($a - $b) * g_mal($S['games'][$id]['r']));
  }
  elseif ($k === 'h') {
    $w = q_sieger($x['q']);
    foreach ([0, 1] as $i) { $x['zeit'][$i] += $x['tipp'][$i] ? $x['tipp'][$i][1] : $QR['h']['zeit']; if ($x['tipp'][$i] && $x['tipp'][$i][0] === $w) $p[$i] = 1; }
  } else foreach ($x['tipp'] as $i => $n) {
    if ($n === null) continue;
    $o = $x['opt'][$n];
    if ($o['wahr']) $p[$i] += 2; else foreach ($o['von'] as $j) if ($j !== $i) $p[$j] += 1;
  }
  q_show($S, $id, $now, $p);
}
// Computer: mittelstark. Bei Beginn eines Schritts wird festgelegt, wann und was er macht.
function q_bot($S, $id, $i, $now) {
  global $QT;
  $g = $S['games'][$id]; $x = $S['sec'][$id]; $k = $QT[$g['t']];
  if ($k === 'k') return mt_rand(0, 99) < 50 ? [$g['ab'] + q_in(14, 42), 1] : [$g['ab'] + q_in(30, 44), 0];   // 1 = weiss es, 0 = gibt auf
  if ($k === 'h') { $w = q_sieger($x['q']); return [$g['ab'] + q_in(2, 8), mt_rand(0, 99) < 62 ? $w : 1 - $w]; }
  if ($k === 'g') return [$g['ab'] + q_in(12, 40), g_bot($g['t'], $x['q'])];
  if ($g['ph'] === 'lie') { $d = q_daten('fragen')['fragen'][$x['q']]['d']; return [$now + q_in(6, 16), $d[mt_rand(0, count($d) - 1)]]; }
  $w = 0; $a = [];
  foreach ($x['opt'] as $j => $o) { if ($o['wahr']) $w = $j; elseif (!in_array($i, $o['von'], true)) $a[] = $j; }
  return [$now + q_in(4, 12), mt_rand(0, 99) < 45 || !$a ? $w : $a[mt_rand(0, count($a) - 1)]];
}
// Fristen und Computer-Zuege. true, wenn sich etwas geaendert hat.
function q_tick(&$S, $id, $now) {
  global $QT;
  if (!isset($S['games'][$id], $S['sec'][$id]) || !isset($QT[$S['games'][$id]['t']]) || $S['games'][$id]['win'] !== null || !q_hat($S['games'][$id]['t'])) return false;
  $g = &$S['games'][$id]; $x = &$S['sec'][$id]; $k = $QT[$g['t']]; $ch = false;
  foreach ([0, 1] as $i) {
    if (!is_bot($S, $g['p'][$i]) || $g['got'][$i]) continue;
    if ($g['ph'] === 'wait' || $g['ph'] === 'show') { $g['got'][$i] = true; $ch = true; continue; }
    if (!$x['bot'][$i]) { $x['bot'][$i] = q_bot($S, $id, $i, $now); $ch = true; }
    // hat der Gegner schon aufgegeben, soll niemand auf den Computer warten muessen
    if ($k === 'k' && $g['got'][1 - $i] && $x['bot'][$i][0] > $now + 4) { $x['bot'][$i][0] = $now + q_in(1.5, 4); $ch = true; }
    if ($k === 'g' && $g['got'][1 - $i] && $x['bot'][$i][0] > $now + 5) { $x['bot'][$i][0] = $now + q_in(1.5, 5); $ch = true; }
    if ($now < $x['bot'][$i][0]) continue;
    // gewertet wird der geplante Zeitpunkt, nicht der des naechsten Abrufs
    $at = $x['bot'][$i][0]; $a = $x['bot'][$i][1]; $ch = true; $g['got'][$i] = true;
    if ($k === 'k') { if ($a) { $x['ok'] = [$i, round($at - $g['ab'], 1)]; q_loesen($S, $id, $now); $g['rev']++; return true; } }
    elseif ($k === 'g') { $x['tipp'][$i] = [$a[0], $a[1]]; g_rest($g, $at); }
    elseif ($k === 'h') $x['tipp'][$i] = [$a, max(0, $at - $g['ab'])]; elseif ($g['ph'] === 'lie') $x['text'][$i] = $a; else $x['tipp'][$i] = $a;
  }
  $both = $g['got'][0] && $g['got'][1]; $late = $now - $g['bis'];
  if ($g['ph'] === 'wait') { if ($both) { q_runde($S, $id, $now); $ch = true; } }
  elseif ($g['ph'] === 'show') { if ($both || $late > 0) { $g['r']++; q_runde($S, $id, $now); $ch = true; } }
  elseif ($g['ph'] === 'lie') { if ($both || $late > 3) { q_wahl($S, $id, $now); $ch = true; } }
  elseif ($both || $late > ($k === 'k' ? 1 : ($k === 'g' ? 1.8 : 0.7))) { q_loesen($S, $id, $now); $ch = true; }
  if ($ch) $g['rev']++;
  return $ch;
}
function q_op(&$S, $a, $in, $h, $now) {
  global $QT, $QR, $QANS, $QCH;
  $id = $in['id'];
  if (!q_hat($a === 'qready' ? (isset($in['t']) ? $in['t'] : null) : (isset($S['games'][$id]) ? $S['games'][$id]['t'] : null))) return 'daten';
  if ($a === 'qready') {
    $p = $in['p']; $t = isset($in['t']) ? $in['t'] : null;
    if (!is_string($t) || !isset($QT[$t])) return 'bad';
    $side = side_of($S, $h, $p); if ($side < 0) return 'seat';
    $g = isset($S['games'][$id]) ? $S['games'][$id] : null;
    if (!($g && $g['t'] === $t && $g['p'][0] === $p[0] && $g['p'][1] === $p[1])) {
      if (!geplant($S['meta'], $id, $t, $p)) return 'late';
      $S['games'][$id] = ['t' => $t, 'p' => [$p[0], $p[1]], 'ph' => 'wait', 'r' => 0, 'pts' => $QT[$t] === 'g' ? [$QR['g']['leben'], $QR['g']['leben']] : [0, 0], 'got' => [false, false], 'log' => [], 'ab' => 0, 'bis' => 0, 'win' => null, 'rev' => 0];
      $S['sec'][$id] = ['bot' => [null, null]];
    }
    if ($S['games'][$id]['win'] !== null) return 'late';
    if ($S['games'][$id]['ph'] !== 'wait') return null;
    $S['games'][$id]['got'][$side] = true; $S['games'][$id]['rev']++;
    q_tick($S, $id, $now); return null;
  }
  if (!isset($S['games'][$id], $S['sec'][$id]) || !isset($QT[$S['games'][$id]['t']])) return 'bad';
  $side = side_of($S, $h, $S['games'][$id]['p']); if ($side < 0) return 'seat';
  if (q_tick($S, $id, $now)) $QCH = true;   // eine Frist war vorbei: das muss auch gespeichert werden, wenn die Antwort zu spaet kommt
  $g = &$S['games'][$id]; $x = &$S['sec'][$id]; $k = $QT[$g['t']];
  if (!isset($in['r']) || $in['r'] !== $g['r'] || $g['win'] !== null) return 'late';
  if ($a === 'qnext') { if ($g['ph'] !== 'show') return 'late'; $g['got'][$side] = true; }
  elseif ($a === 'qpass') { if ($k !== 'k' || $g['ph'] !== 'play') return 'late'; $g['got'][$side] = true; }
  elseif ($a === 'qguess') {
    if ($k !== 'k' || $g['ph'] !== 'play' || $g['got'][$side] || $now < $g['ab']) return 'late';
    if ($now < $x['zu'][$side]) { $QANS = 'pause'; return null; }   // nach einem falschen Tipp kurz gesperrt
    $roh = isset($in['x']) && is_string($in['x']) ? substr($in['x'], 0, 160) : ''; $t = q_norm($roh);
    if (strlen($t) < 2) { $QANS = 'kurz'; return null; }
    foreach (q_kar($x['q'])['al'] as $y) if (q_gleich($t, q_norm($y))) {
      $QANS = 'richtig'; $x['ok'] = [$side, round($now - $g['ab'], 1)]; q_loesen($S, $id, $now); $g['rev']++; return null;
    }
    $QANS = 'falsch'; $x['zu'][$side] = $now + 1.4; $x['bad'][] = [$side, q_putz($roh, 28)]; if (count($x['bad']) > 16) array_shift($x['bad']);
  } elseif ($a === 'qpick' && $k === 'h') {
    if ($g['ph'] !== 'play' || $g['got'][$side] || $now < $g['ab'] - 0.3) return 'late';
    if (!isset($in['k']) || ($in['k'] !== 0 && $in['k'] !== 1)) return 'bad';
    $x['tipp'][$side] = [$in['k'], max(0, $now - $g['ab'])]; $g['got'][$side] = true;
  } elseif ($a === 'qpick' && $k === 'g') {
    if ($g['ph'] !== 'play' || $g['got'][$side] || $now < $g['ab'] - 0.3) return 'late';
    foreach (['la' => 90, 'lo' => 180] as $n => $m) if (!isset($in[$n]) || !(is_int($in[$n]) || is_float($in[$n])) || abs($in[$n]) > $m) return 'bad';
    $x['tipp'][$side] = [$in['la'], $in['lo']]; $g['got'][$side] = true; g_rest($g, $now);
  } elseif ($a === 'qpick' && $k === 's') {
    if ($g['ph'] !== 'pick' || $g['got'][$side]) return 'late';
    if (!isset($in['k']) || !is_int($in['k']) || !isset($x['opt'][$in['k']]) || in_array($side, $x['opt'][$in['k']]['von'], true)) return 'bad';
    $x['tipp'][$side] = $in['k']; $g['got'][$side] = true;
  } elseif ($a === 'qlie') {
    if ($k !== 's' || $g['ph'] !== 'lie' || $g['got'][$side]) return 'late';
    $t = q_putz(isset($in['x']) ? $in['x'] : '', 60);
    if ($t === '') { $QANS = 'leer'; return null; }
    if (q_gleich(q_kern($t), q_kern(q_daten('fragen')['fragen'][$x['q']]['a']))) { $QANS = 'wahr'; return null; }
    $x['text'][$side] = $t; $g['got'][$side] = true;
  } else return 'bad';
  $g['rev']++; q_tick($S, $id, $now); return null;
}
// Vereine und Hinweise gehen erst kurz vor ihrer Zeit hinaus: [Zahl der Vereine, Hinweisstufe]
function q_takt($n) { global $QR; return round(min(3.5, $QR['k']['zeit'] * 0.55 / max(1, $n - 1)), 2); }
function q_frei($g, $n, $now) {
  global $QR;
  if ($g['ph'] !== 'play') return [$n, 2];
  $t = $now + 1.3 - $g['ab']; $a = $t / $QR['k']['zeit'];
  return [max(0, min($n, (int)floor($t / q_takt($n)) + 1)), $a >= 0.8 ? 2 : ($a >= 0.6 ? 1 : 0)];
}
// Was ein Geraet vom offenen Quizduell sehen darf
function q_view($S, $id, $side, $now) {
  global $QT;
  if (!isset($S['games'][$id], $S['sec'][$id]) || !isset($QT[$S['games'][$id]['t']])) return null;
  $g = $S['games'][$id]; $x = $S['sec'][$id]; $k = $QT[$g['t']];
  $o = ['id' => $id, 'z' => round($now, 2), 'r' => $g['r'], 'ph' => $g['ph'], 'st' => $g['rev'] . '.0'];
  if ($g['ph'] === 'wait' || !q_hat($g['t'])) return $o;
  if ($k === 'k') {
    $c = q_kar($x['q']); $n = count($c['s']); $f = q_frei($g, $n, $now);
    $o['st'] = $g['rev'] . '.' . ($f[0] * 10 + $f[1]); $o['s'] = array_slice($c['s'], 0, $f[0]); $o['sn'] = $n; $o['takt'] = q_takt($n); $o['bad'] = $x['bad'];
    if ($f[1] > 0) $o['tip'] = $c['pos'] . ', ' . $c['nat'];
    if ($f[1] > 1) $o['maske'] = preg_replace('/(?<=\S)[^\s\-\'„“()]/u', '_', trim(preg_replace('/\s*\(.*\)|„.*?“\s*/u', '', $c['n'])));
    if ($g['ph'] === 'show') { $o['l'] = ['n' => $c['n'], 'y' => $c['y'], 'nat' => $c['nat'], 'pos' => $c['pos'], 'caps' => $c['caps']]; $o['ok'] = $x['ok']; }
  } elseif ($k === 'g') {
    $t = g_ort($x['q']); if (!$t) return $o;
    $o['bild'] = g_bild($t); $o['mal'] = g_mal($g['r']); $o['mein'] = $side >= 0 ? $x['tipp'][$side] : null;
    if ($g['ph'] === 'show') {
      $o['ort'] = ['n' => $t['n'], 'g' => $g['t'] === 'gw' ? $t['g'] : '', 'la' => $t['la'], 'lo' => $t['lo'], 'von' => $t['von'], 'li' => $t['li'], 'q' => g_link($t), 'wo' => $t['a'] === 's' ? 'Panoramax' : 'Wikimedia Commons'];
      $o['tipp'] = $x['tipp']; $o['erg'] = $x['erg'];
    }
  } elseif ($k === 'h') {
    $P = q_daten('vergleich'); $d = $x['q']; $o['art'] = $d[0]; $o['k'] = [];
    foreach ([$d[1], $d[2]] as $i) $o['k'][] = ['n' => $P[$i]['n'], 'c' => $P[$i]['c'], 't' => $P[$i]['t'], 'nat' => $P[$i]['nat']];
    $o['mein'] = $side >= 0 && $x['tipp'][$side] ? $x['tipp'][$side][0] : null;
    if ($g['ph'] === 'show') {
      $o['w'] = [$P[$d[1]]['v'][$d[0]], $P[$d[2]]['v'][$d[0]]]; $o['sieg'] = q_sieger($d);
      $o['tipp'] = [$x['tipp'][0] ? $x['tipp'][0][0] : null, $x['tipp'][1] ? $x['tipp'][1][0] : null];
    }
  } else {
    $f = q_daten('fragen')['fragen'][$x['q']]; $o['q'] = $f['q'];
    if ($g['ph'] === 'lie') $o['mein'] = $side >= 0 ? $x['text'][$side] : null;
    if ($g['ph'] === 'pick') {
      $o['opt'] = []; foreach ($x['opt'] as $p) $o['opt'][] = ['x' => $p['x'], 'mein' => $side >= 0 && in_array($side, $p['von'], true)];
      $o['mein'] = $side >= 0 ? $x['tipp'][$side] : null;
    }
    if ($g['ph'] === 'show') { $o['opt'] = $x['opt']; $o['tipp'] = $x['tipp']; $o['info'] = $f['i']; }
  }
  return $o;
}

function load_state($f) {
  if (!is_file($f)) return null;
  $txt = @file_get_contents($f);
  if ($txt === false || strlen($txt) <= strlen(HEAD)) return null;
  $S = json_decode(substr($txt, strlen(HEAD)), true);
  return (is_array($S) && isset($S['v'], $S['seats'], $S['games'], $S['sec'])) ? $S : null;
}

$raw = file_get_contents('php://input');
if (strlen($raw) > 200000) { echo '{"err":"bad"}'; exit; }
$in = json_decode($raw, true);
if (!is_array($in)) $in = [];
$a = isset($_GET['a']) ? (string)$_GET['a'] : 'get';
$h = (isset($in['tok']) && is_string($in['tok']) && $in['tok'] !== '') ? hash('sha256', $in['tok']) : '';

$file = __DIR__ . '/turnier-state.php';
$backup = __DIR__ . '/turnier-backup.php';
$lock = @fopen(__DIR__ . '/turnier-lock.php', 'c');
if (!$lock) { echo '{"err":"storage"}'; exit; }
flock($lock, $a === 'get' ? LOCK_SH : LOCK_EX);

function hole_stand($file, $backup) {
  // Ist der Stand unlesbar (etwa nach einem abgebrochenen Schreibvorgang), gilt die Sicherung.
  $S = load_state($file);
  if ($S === null) $S = load_state($backup);
  if ($S === null) $S = ['v' => 1, 'meta' => null, 'seats' => array_fill(0, 8, null), 'games' => [], 'sec' => [], 'admin' => null];
  if (!array_key_exists('admin', $S)) $S['admin'] = null;
  if (!isset($S['used']) || !is_array($S['used'])) $S['used'] = [];
  if (!isset($S['votes']) || !is_array($S['votes']) || count($S['votes']) !== 8) $S['votes'] = array_fill(0, 8, null);
  return $S;
}
function sichere_stand($S, $file, $backup) {
  $out = $S; $out['games'] = (object)$S['games']; $out['sec'] = (object)$S['sec']; $out['used'] = (object)$S['used'];
  $body = json_encode($out, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
  if ($body === false) return false;   // lieber gar nicht schreiben als einen leeren Stand
  $json = HEAD . $body;
  // Erst vollstaendig daneben schreiben, dann umbenennen: so gibt es nie einen halben Stand.
  $tmp = __DIR__ . '/turnier-state-tmp.php';
  $ok = @file_put_contents($tmp, $json) === strlen($json) && @rename($tmp, $file);
  if (!$ok) $ok = @file_put_contents($file, $json) === strlen($json);
  if ($ok && $S['v'] % 10 === 0) @copy($file, $backup);
  return $ok;
}
// Wer ist noch da? Jedes Geraet mit Platz frischt alle paar Sekunden seine Datei turnier-da-N.php auf (sie ist leer).
// Geliefert wird eine Bitmaske der Plaetze, von denen seit ueber 90 Sekunden nichts kam.
function wer_fehlt($S, $h) {
  $weg = 0; $now = time();
  foreach ($S['seats'] as $i => $x) {
    if ($x === null) continue;
    $f = __DIR__ . '/turnier-da-' . $i . '.php'; $t = @filemtime($f);
    if ($h !== '' && $x === $h) { if ($t === false || $now - $t > 8) @touch($f); }
    elseif ($t !== false && $now - $t > 90 && !is_bot($S, $i)) $weg |= 1 << $i;
  }
  return $weg;
}
$S = hole_stand($file, $backup);
$pin = (isset($in['pin']) && is_string($in['pin'])) ? $in['pin'] : '';
$adm = function ($S) use ($pin) { return $S['admin'] === null || hash_equals($S['admin'], hash('sha256', 'turnier:' . $pin)); };
// q = Quizduell, das auf diesem Geraet gerade offen ist: Uhr weiterdrehen und seinen Inhalt mitschicken
$q = isset($in['q']) && ok_id($in['q']) ? $in['q'] : '';
$quiz = function ($S) use ($q, $h) {
  if ($q === '' || !isset($S['games'][$q])) return null;
  return q_view($S, $q, side_of($S, $h, $S['games'][$q]['p']), microtime(true));
};

if ($a === 'get') {
  if ($q !== '') {
    $probe = $S;
    if (q_tick($probe, $q, microtime(true))) {
      // Eine Frist ist vorbei: jetzt mit voller Sperre noch einmal lesen und weiterschalten
      flock($lock, LOCK_UN); flock($lock, LOCK_EX);
      $S = hole_stand($file, $backup);
      // laesst sich nicht speichern: beim gespeicherten Stand bleiben, sonst sieht jeder etwas anderes
      if (q_tick($S, $q, microtime(true))) { $S['v']++; if (!sichere_stand($S, $file, $backup)) $S = hole_stand($file, $backup); }
    }
  }
  $v = isset($in['v']) && is_int($in['v']) ? $in['v'] : 0;
  $z = $quiz($S);
  if ($v === $S['v']) {
    $res = ['v' => $S['v'], 'same' => true];
    if ($z !== null && $z['st'] !== (isset($in['qs']) ? $in['qs'] : '')) $res['quiz'] = $z;
  } else { $res = view($S, $h, $adm($S)); if ($z !== null) $res['quiz'] = $z; }
} else {
  $err = op($S, $a, $in, $h, $adm($S));
  if ($err === null || $QCH) { $S['v']++; if (!sichere_stand($S, $file, $backup)) { $err = 'storage'; $QANS = null; $S = hole_stand($file, $backup); } }
  $res = view($S, $h, $adm($S));
  if ($err !== null) $res['err'] = $err;
  if ($QANS !== null) $res['ans'] = $QANS;
  $z = $quiz($S); if ($z !== null) $res['quiz'] = $z;
}
$res['weg'] = wer_fehlt($S, $h); $res['b'] = BUILD;
echo json_encode($res, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
flock($lock, LOCK_UN);
fclose($lock);
