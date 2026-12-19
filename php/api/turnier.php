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
$GAMES = ['c4', 'bs', 'fox'];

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
  if (!is_array($m['cfg']) || !isset($m['cfg']['g']) || !is_array($m['cfg']['g']) || count($m['cfg']['g']) !== 6) return false;
  foreach ($m['cfg']['g'] as $g) if (!in_array($g, $GAMES, true)) return false;
  if (!array_key_exists('groups', $m) || !array_key_exists('manual', $m) || !is_array($m['manual'])) return false;
  if (isset($m['bots'])) {
    if (!is_array($m['bots']) || count($m['bots']) !== 8) return false;
    foreach ($m['bots'] as $b) if (!is_bool($b)) return false;
  }
  if ($m['groups'] !== null) {
    if (!is_array($m['groups']) || count($m['groups']) !== 2) return false;
    foreach ($m['groups'] as $grp) {
      if (!is_array($grp) || count($grp) !== 4) return false;
      foreach ($grp as $x) if (!is_int($x)) return false;
    }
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
          'games' => (object)$S['games'], 'mine' => (object)$mine,
          'adm' => [isset($S['admin']) && $S['admin'] !== null, $isAdm]];
}
function op(&$S, $a, $in, $h, $isAdm) {
  if ($a === 'claim') {
    $s = isset($in['seat']) ? $in['seat'] : null;
    if ($h === '' || !is_int($s) || $s < 0 || $s > 7) return 'bad';
    foreach ($S['seats'] as $i => $x) if ($x === $h) $S['seats'][$i] = null;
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
    $n = trim($in['name']);
    $n = function_exists('mb_substr') ? mb_substr($n, 0, 18, 'UTF-8') : substr($n, 0, 18);
    if (!is_array($S['meta'])) {
      $S['meta'] = ['rev' => 0, 'names' => array_fill(0, 8, ''), 'bots' => array_fill(0, 8, false), 'groups' => null,
                    'cfg' => ['g' => ['c4', 'bs', 'fox', 'c4', 'bs', 'fox']], 'manual' => []];
    }
    $S['meta']['names'][$s] = trim($n); $S['meta']['rev']++;
    return null;
  }
  if ($a === 'admin') {
    if (!$isAdm) return 'admin';
    $np = isset($in['newpin']) ? $in['newpin'] : null;
    if (!is_string($np) || strlen($np) > 64 || ($np !== '' && strlen($np) < 4)) return 'bad';
    $S['admin'] = $np === '' ? null : hash('sha256', 'turnier:' . $np);
    return null;
  }
  if ($a === 'release') {
    foreach ($S['seats'] as $i => $x) if ($x === $h) $S['seats'][$i] = null;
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
    $S['meta'] = $m; $S['games'] = []; $S['sec'] = [];
    if (!empty($in['seats'])) $S['seats'] = array_fill(0, 8, null);
    return null;
  }
  if ($a === 'game') {
    $id = isset($in['id']) ? $in['id'] : null;
    if (!ok_id($id) || !array_key_exists('game', $in)) return 'bad';
    $g = $in['game'];
    if ($g === null) { if (!$isAdm) return 'admin'; unset($S['games'][$id], $S['sec'][$id]); return null; }
    if (!is_array($g) || !isset($g['t'], $g['p'], $g['rev']) || !in_array($g['t'], ['c4', 'fox', 'lot'], true)
        || !ok_p($g['p']) || !is_int($g['rev'])) return 'bad';
    // Losentscheid: nur fuer Partien, in denen beide Plaetze Bots sind
    if ($g['t'] === 'lot' && (!isset($g['win']) || ($g['win'] !== 0 && $g['win'] !== 1)
        || !is_bot($S, $g['p'][0]) || !is_bot($S, $g['p'][1]))) return 'bad';
    $cur = isset($S['games'][$id]) ? $S['games'][$id] : null;
    $same = $cur && $cur['t'] === $g['t'] && $cur['p'][0] === $g['p'][0] && $cur['p'][1] === $g['p'][1];
    if ($g['rev'] !== ($same ? $cur['rev'] + 1 : 1)) return 'conflict';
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
  return 'bad';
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

// Ist der Stand unlesbar (etwa nach einem abgebrochenen Schreibvorgang), gilt die Sicherung.
$S = load_state($file);
if ($S === null) $S = load_state($backup);
if ($S === null) $S = ['v' => 1, 'meta' => null, 'seats' => array_fill(0, 8, null), 'games' => [], 'sec' => [], 'admin' => null];
if (!array_key_exists('admin', $S)) $S['admin'] = null;

$pin = (isset($in['pin']) && is_string($in['pin'])) ? $in['pin'] : '';
$isAdm = $S['admin'] === null || hash_equals($S['admin'], hash('sha256', 'turnier:' . $pin));

if ($a === 'get') {
  $v = isset($in['v']) && is_int($in['v']) ? $in['v'] : 0;
  echo json_encode($v === $S['v'] ? ['v' => $S['v'], 'same' => true] : view($S, $h, $isAdm), JSON_UNESCAPED_UNICODE);
} else {
  $err = op($S, $a, $in, $h, $isAdm);
  if ($err === null) {
    $S['v']++;
    $out = $S; $out['games'] = (object)$S['games']; $out['sec'] = (object)$S['sec'];
    $json = HEAD . json_encode($out, JSON_UNESCAPED_UNICODE);
    // Erst vollstaendig daneben schreiben, dann umbenennen: so gibt es nie einen halben Stand.
    $tmp = __DIR__ . '/turnier-state-tmp.php';
    $ok = @file_put_contents($tmp, $json) === strlen($json) && @rename($tmp, $file);
    if (!$ok) $ok = @file_put_contents($file, $json) === strlen($json);
    if (!$ok) $err = 'storage';
    elseif ($S['v'] % 10 === 0) @copy($file, $backup);
  }
  $isAdm = $S['admin'] === null || hash_equals($S['admin'], hash('sha256', 'turnier:' . $pin));
  $res = view($S, $h, $isAdm);
  if ($err !== null) $res['err'] = $err;
  echo json_encode($res, JSON_UNESCAPED_UNICODE);
}
flock($lock, LOCK_UN);
fclose($lock);
