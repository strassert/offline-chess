<?php
// Sauguater Rutsch (rutsch.html): Silvester-Partyspiel, ein Fernseher und 2 bis 8 Handys.
// Im selben Raum laeuft auch das Paar-Duell: zwei Paare, vier Handys, Seilziehen ueber dem Gatschloch.
//
// Jede Runde ist eine Datei  rutsch-raum-XXXX.php  neben diesem Skript. Sie beginnt mit einer
// PHP-Zeile, die sofort abbricht - ein Aufruf im Browser liefert also nichts. Raeume, die laenger
// als 20 Stunden niemand angefasst hat, raeumt das Skript beim naechsten neuen Raum selbst weg.
// Es laeuft kein Dienst im Hintergrund: Jeder Abruf schaut nach, ob eine Phase abgelaufen ist.
ini_set('display_errors', '0');                // eine Warnung im Text wuerde die Antwort unlesbar machen
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
define('HEAD', "<?php exit; ?>\n");
define('MAXP', 8);
define('GRACE', 2500);                       // so lange duerfen Ergebnisse nach Schluss noch eintrudeln
define('GESCHICK', ['zero', 'kork', 'fang', 'linie', 'sim', 'rakete', 'prost']);
define('MIT_SCHNEE', ['kork', 'fang', 'linie', 'sim']);
define('PLATZ', [100, 60, 35, 20, 15, 10, 5, 5]);

function now_ms() { return (int) floor(microtime(true) * 1000); }
function out($x) { echo json_encode($x, JSON_UNESCAPED_UNICODE); exit; }
function fail($m) { out(['ok' => false, 'err' => $m, 'now' => now_ms()]); }
function raum($c) { return __DIR__ . '/rutsch-raum-' . $c . '.php'; }
function txt($s, $n) {
  if (!is_string($s)) return '';
  $s = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $s);
  if ($s === null) return '';
  $s = trim(preg_replace('/\s+/u', ' ', $s));
  return preg_match('/^.{0,' . $n . '}/us', $s, $m) ? trim($m[0]) : '';
}
function zahl($x, $lo, $hi) { return is_numeric($x) ? max($lo, min($hi, (int) round($x))) : $lo; }

$B = json_decode(file_get_contents('php://input', false, null, 0, 80000), true);
if (!is_array($B)) $B = [];
$a = isset($B['a']) ? $B['a'] : '';
$now = now_ms();

// ---------------------------------------------------------------- neuer Raum
if ($a === 'neu') {
  $alt = glob(__DIR__ . '/rutsch-raum-*.php') ?: [];
  foreach ($alt as $f) if (@filemtime($f) < time() - 72000) @unlink($f);
  if (count($alt) > 80) fail('Gerade sind zu viele Runden offen. Probier es später noch einmal.');
  $abc = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  for ($i = 0; $i < 50; $i++) {
    $c = '';
    for ($k = 0; $k < 4; $k++) $c .= $abc[random_int(0, strlen($abc) - 1)];
    $h = @fopen(raum($c), 'x');
    if ($h) break;
  }
  if (empty($h)) fail('Der Server darf hier nichts speichern (Schreibrecht im Ordner api fehlt).');
  $n = isset($B['n']) && is_array($B['n']) ? $B['n'] : [];
  $S = ['v' => 1, 'code' => $c, 'phase' => 'lobby', 't0' => $now, 'te' => 0, 't1' => 0, 'pl' => [], 'round' => -1,
    'list' => [], 'g' => null, 'cfg' => ['len' => 10, 'mn' => true, 'modus' => 'rutsch', 'paar' => 0], 'pause' => false, 'snow' => null,
    'tv' => 0, 'tvon' => false, 'used' => [], 'skN' => 0, 'mal' => 0, 'rolle' => random_int(0, 1), 'petz' => null, 'teams' => null, 'seil' => 0, 'fz' => 0, 'chef' => 0,
    'n' => [], 'regel' => null];
  foreach (['satz', 'wer', 'skala', 'vorn', 'alle', 'ichdu', 'alibi', 'bieten', 'tabu', 'mal'] as $k) $S['n'][$k] = zahl(isset($n[$k]) ? $n[$k] : 1, 1, 500);
  fwrite($h, HEAD . json_encode($S, JSON_UNESCAPED_UNICODE));
  fclose($h);
  out(['ok' => true, 'code' => $c, 'now' => now_ms()]);
}

// ---------------------------------------------------------------- Raum oeffnen
$c = isset($B['c']) && is_string($B['c']) ? strtoupper($B['c']) : '';
if (!preg_match('/^[A-Z]{4}$/', $c) || !is_file(raum($c))) fail('weg');
$H = fopen(raum($c), 'c+');
if (!$H || !flock($H, LOCK_EX)) fail('Der Server ist gerade überlastet.');
$S = json_decode(substr(stream_get_contents($H), strlen(HEAD)), true);
if (!is_array($S)) fail('weg');
$dirty = false;

function save() {
  global $H, $S;
  $x = HEAD . json_encode($S, JSON_UNESCAPED_UNICODE);
  rewind($H); ftruncate($H, 0); fwrite($H, $x); fflush($H);
}

// ---------------------------------------------------------------- Hilfen
function cnt() { global $S; return count($S['pl']); }
function aktiv() {                            // wer spielt diese Runde mit und ist gerade da
  global $S; $r = [];
  for ($i = 0; $i < $S['g']['n']; $i++) if (isset($S['pl'][$i]) && $S['pl'][$i]['on']) $r[] = $i;
  return $r;
}
function alle_da($set) {
  $ak = aktiv();
  if (!$ak) return false;
  foreach ($ak as $i) if (!array_key_exists($i, $set)) return false;
  return true;
}
function ziehen($art) {                       // Frage ohne Wiederholung, bis alle dran waren
  global $S;
  if (!isset($S['used'][$art])) $S['used'][$art] = [];
  $frei = array_values(array_diff(range(0, $S['n'][$art] - 1), $S['used'][$art]));
  if (!$frei) { $S['used'][$art] = []; $frei = range(0, $S['n'][$art] - 1); }
  $q = $frei[random_int(0, count($frei) - 1)];
  $S['used'][$art][] = $q;
  return $q;
}
function striche($a) {                        // Zeichnung pruefen: Farbe, Breite, Punkte 0 bis 300
  $st = []; $pts = 0;
  if (is_array($a)) foreach (array_slice($a, 0, 120) as $s) {
    if (!is_array($s) || !isset($s['p']) || !is_array($s['p'])) continue;
    $q = []; foreach (array_slice($s['p'], 0, 600) as $z) $q[] = zahl($z, 0, 300);
    if (count($q) % 2) array_pop($q);
    $pts += count($q); if ($pts > 6000) break;
    if ($q) $st[] = ['c' => zahl(isset($s['c']) ? $s['c'] : 0, 0, 5), 'w' => zahl(isset($s['w']) ? $s['w'] : 5, 2, 20), 'p' => $q];
  }
  return $st;
}
// Reihung: kleinster oder groesster Wert gewinnt, Gleichstand teilt den Platz. null = nicht mitgespielt.
function reihen($v, $klein) {
  $p = [];
  foreach ($v as $i => $x) {
    if ($x === null) { $p[$i] = 0; continue; }
    $vor = 0;
    foreach ($v as $y) if ($y !== null && ($klein ? $y < $x : $y > $x)) $vor++;
    $p[$i] = PLATZ[min($vor, 7)];
  }
  return $p;
}
function mitternacht($now) {                  // 0 normal, 1 keine neue Runde mehr, 2 alles steht
  global $S;
  if (!$S['cfg']['mn']) return 0;
  $d = new DateTime('@' . intdiv($now, 1000));
  $d->setTimezone(new DateTimeZone('Europe/Vienna'));
  $md = $d->format('md'); $s = (int) $d->format('H') * 3600 + (int) $d->format('i') * 60 + (int) $d->format('s');
  if ($md === '1231' && $s >= 86380) return 2;
  if ($md === '1231' && $s >= 86220) return 1;
  if ($md === '0101' && $s < 75) return 2;
  return 0;
}

// ---------------------------------------------------------------- Ablauf
function spielplan($len, $n, $mal) {
  $vor = [6 => ['kork', 'wer', 'linie', 'satz', 'rakete', 'zero'],
    10 => ['kork', 'wer', 'linie', 'satz', 'rakete', 'skala', 'fang', 'blei', 'wer', 'zero'],
    15 => ['kork', 'wer', 'linie', 'satz', 'rakete', 'skala', 'fang', 'blei', 'prost', 'wer', 'sim', 'satz', 'rakete', 'skala', 'zero']];
  $a = $vor[$len];
  if ($mal > 0 || $n < 3) {                   // ab dem zweiten Spiel mischen, Geschick bleibt auf Geschick-Plaetzen
    $g = GESCHICK; shuffle($g); $r = ['wer', 'skala']; shuffle($r); $k = ['satz', 'blei']; shuffle($k); $z = [0, 0, 0]; $l = '';
    foreach ($a as $i => $x) {
      if ($n < 3 && $x !== 'skala' && !in_array($x, GESCHICK, true)) $x = 'kork';      // zu zweit gibt es nichts abzustimmen
      if (in_array($x, GESCHICK, true)) { $y = $g[$z[0]++ % 7]; if ($y === $l) $y = $g[$z[0]++ % 7]; $a[$i] = $l = $y; }
      elseif ($x === 'wer' || $x === 'skala') $a[$i] = $n < 3 ? 'skala' : $r[$z[1]++ % 2];
      else $a[$i] = $k[$z[2]++ % 2];
    }
  }
  return $a;
}
function runde($now) {
  global $S;
  $S['round']++;
  $id = $S['list'][$S['round']];
  $n = cnt();
  $g = ['id' => $id, 'n' => $n, 'sub' => 0, 'subs' => 1, 'in' => [], 'live' => [], 'rdy' => [], 'seed' => random_int(1, 999999999),
        'pts' => array_fill(0, $n, 0), 'res' => null, 'vote' => []];
  if ($id === 'prost' || $id === 'rakete') $g['subs'] = 2;
  if ($id === 'wer') { $g['subs'] = 3; $g['qs'] = [ziehen('wer'), ziehen('wer'), ziehen('wer')]; }
  if ($id === 'skala') {
    $g['subs'] = min(3, $n); $g['qs'] = []; $g['wen'] = [];
    for ($i = 0; $i < $g['subs']; $i++) { $g['qs'][] = ziehen('skala'); $g['wen'][] = $S['skN'] % $n; $S['skN']++; }
  }
  if ($id === 'satz') {                       // zu dritt ist die genannte Person die Jury, sonst gaebe es staendig Patt
    $g['qs'] = [ziehen('satz')]; $g['wen'] = [$S['skN']++ % $n];
    if ($n === 3) $g['jury'] = $g['wen'][0];
  }
  if ($id === 'blei') {                       // jeder deutet fuer jemand anderen
    $o = range(0, $n - 1); shuffle($o); $g['ziel'] = [];
    foreach ($o as $k => $i) $g['ziel'][$i] = $o[($k + 1) % $n];
    ksort($g['ziel']);
  }
  if ($id === 'sim') {
    $g['seq'] = []; $l = -1;
    for ($i = 0; $i < 14; $i++) { do { $x = random_int(0, 3); } while ($x === $l && random_int(0, 3)); $g['seq'][] = $l = $x; }
    $g['lebt'] = range(0, $n - 1); $g['lvl'] = array_fill(0, $n, 0); $g['subs'] = 9;
  }
  if ($S['teams']) $g = paarrunde($g);
  $S['g'] = $g; $S['phase'] = 'intro'; $S['t0'] = $now; $S['te'] = $S['t1'] = $now + 40000;
}
function spielen($now) {
  global $S;
  $g = &$S['g'];
  $g['in'] = []; $g['live'] = []; $g['res'] = null;
  if (isset($g['jury'])) $g['in'][$g['jury']] = false;
  $dauer = ['zero' => [4000, 13000], 'kork' => [4000, 8000], 'fang' => [4000, 25000], 'linie' => [4000, 20000], 'prost' => [3500, 12000],
            'wer' => [300, 25000], 'skala' => [300, 30000], 'satz' => [300, 80000], 'blei' => [300, 130000]];
  $S['phase'] = 'play';
  if ($S['teams']) { paarstart($now); return; }
  if ($g['id'] === 'sim') {
    $L = 3 + $g['sub'];
    $S['t0'] = $now + 2600; $S['te'] = $S['t0'] + $L * 700 + 500 + $L * 900 + 5000;
  } elseif ($g['id'] === 'rakete') {
    if ($g['sub'] === 0 || !isset($g['h'])) { $ak = aktiv() ?: [0]; $g['h'] = $ak[random_int(0, count($ak) - 1)]; }
    $g['von'] = null; $g['wurf'] = 0;
    $S['t0'] = $now + 4000; $g['boom'] = $S['t0'] + random_int(14000, 27000); $S['te'] = 0;
  } else {
    $S['t0'] = $now + $dauer[$g['id']][0]; $S['te'] = $S['t0'] + $dauer[$g['id']][1];
  }
  $S['t1'] = $g['id'] === 'rakete' ? $g['boom'] : $S['te'] + GRACE;
}
function zeigen($now, $ms) { global $S; $S['phase'] = 'reveal'; $S['t0'] = $now; $S['te'] = $S['t1'] = $now + $ms; }

function auswerten($now) {                    // ein Teil-Durchgang ist fertig
  global $S;
  if ($S['teams']) { paarwertung($now); return; }
  $g = &$S['g']; $id = $g['id']; $n = $g['n'];
  $val = []; for ($i = 0; $i < $n; $i++) $val[$i] = isset($g['in'][$i]) && $g['in'][$i] !== false ? $g['in'][$i] : null;
  $p = array_fill(0, $n, 0); $x = [];
  if ($id === 'zero') $p = reihen(array_map(function ($v) { return $v === null ? null : abs($v); }, $val), true);
  if ($id === 'kork') $val = array_map(function ($v) { return $v ? $v : null; }, $val);      // gar nicht gerubbelt zaehlt nicht
  if ($id === 'kork' || $id === 'fang') $p = reihen($val, false);
  if ($id === 'linie') { $p = reihen($val, true); $x['spur'] = (object) (isset($g['spur']) ? $g['spur'] : []); }
  if ($id === 'prost') {
    $t = array_values(array_filter($val, function ($v) { return $v !== null; })); sort($t);
    $x['mitte'] = null;
    if (count($t) > 1) {
      $k = count($t); $mit = $k % 2 ? $t[intdiv($k, 2)] : ($t[$k / 2 - 1] + $t[$k / 2]) / 2;
      $sp = end($t) - $t[0]; $x['mitte'] = $mit; $x['spanne'] = $sp; $x['alle'] = $k === $n && $sp <= 250;
      foreach ($val as $i => $v) if ($v !== null) $p[$i] = (int) round(max(0, 50 - max(0, abs($v - $mit) - 60) / 14)) + ($x['alle'] ? 15 : 0);
    }
  }
  if ($id === 'rakete') {
    $x['aus'] = $g['h'];
    foreach ($p as $i => $_) if ($i !== $g['h'] && $S['pl'][$i]['on']) $p[$i] = 55;
  }
  if ($id === 'wer') {
    $st = array_fill(0, $n, 0);
    foreach ($val as $v) if ($v !== null) $st[$v]++;
    $mx = max($st); $x['st'] = $st; $x['top'] = [];
    if ($mx >= 2) { foreach ($st as $i => $s) if ($s === $mx) $x['top'][] = $i; }
    foreach ($val as $i => $v) if ($v !== null && in_array($v, $x['top'], true)) $p[$i] = 40;
  }
  if ($id === 'skala') {
    $w = $g['wen'][$g['sub']]; $x['wen'] = $w; $x['wahr'] = $val[$w];
    if ($val[$w] !== null) {
      $sum = 0; $k = 0;
      foreach ($val as $i => $v) if ($i !== $w && $v !== null) { $p[$i] = max(0, 45 - abs($v - $val[$w])); $sum += $p[$i]; $k++; }
      if ($k) $p[$w] = (int) round($sum / $k);
    }
  }
  if ($id === 'satz' || $id === 'blei') {
    $st = array_fill(0, count($g['ent']), 0);
    foreach ($g['vote'] as $v) $st[$v]++;
    $mx = $st ? max($st) : 0; $top = array_keys($st, $mx, true); $x['sieg'] = null; $x['gleich'] = false;
    if ($mx > 0) { $x['sieg'] = $top[random_int(0, count($top) - 1)]; $x['gleich'] = count($top) > 1; }   // bei Gleichstand entscheidet das Los
    if (isset($g['jury'])) { foreach ($g['ent'] as $k => $e) $p[$e['p']] = $k === $x['sieg'] ? 100 : 40; if ($mx > 0) $p[$g['jury']] = 50; }
    else foreach ($g['ent'] as $k => $e) $p[$e['p']] = $st[$k] * 50 + ($k === $x['sieg'] ? 40 : 0);
    $x['st'] = $st;
  }
  if ($id === 'sim') $p = reihen($g['lvl'], false);
  foreach ($p as $i => $q) $g['pts'][$i] += $q;
  $g['res'] = ['val' => $val, 'p' => $p, 'x' => $x];
  $ms = ['zero' => 5000 + 550 * $n, 'kork' => 8000, 'fang' => 5000 + 550 * $n, 'linie' => 10500 + 550 * $n, 'prost' => 7000, 'sim' => 5000 + 550 * $n, 'rakete' => 5500, 'wer' => 4800 + 900 * $n, 'skala' => 9000];
  zeigen($now, isset($ms[$id]) ? $ms[$id] : 9500);
}
function einreichungen($now) {                // Texte und Bilder einsammeln, mischen, dann herzeigen oder abstimmen
  global $S;
  $g = &$S['g']; $e = [];
  foreach ($g['in'] as $i => $v) if ($v) $e[] = ['p' => $i] + $v;
  shuffle($e);
  $g['ent'] = $e; $g['vote'] = [];
  if (count($e) < 2) { auswerten($now); return; }
  $S['phase'] = 'show'; $g['k'] = 0; $S['t0'] = $now; $S['te'] = $S['t1'] = $now + zeigdauer($e[0]);
}
function zeigdauer($e) { return isset($e['text']) ? 6000 + 75 * strlen($e['text']) : 13000 + 45 * strlen($e['dt'] . $e['was']); }
function abstimmen($now) { global $S; $S['phase'] = 'vote'; $S['t0'] = $now; $S['te'] = $now + 35000; $S['t1'] = $S['te'] + GRACE; }
function hang($now) {                         // zurueck auf den Rodelhang, Meter gutschreiben
  global $S;
  $g = &$S['g']; $mal = $S['round'] === count($S['list']) - 1 ? 2 : 1;
  $mx = max($g['pts']);
  foreach ($S['pl'] as $i => &$p) {
    $p['prev'] = $p['score']; $p['gain'] = ($i < $g['n'] ? $g['pts'][$i] : 0) * $mal; $p['score'] += $p['gain'];
    if ($i < $g['n'] && $mx > 0 && $g['pts'][$i] === $mx) $p['wins'][$g['id']] = (isset($p['wins'][$g['id']]) ? $p['wins'][$g['id']] : 0) + 1;
  }
  unset($p);
  $S['phase'] = 'stand'; $S['t0'] = $now; $S['snow'] = null; $S['petz'] = ['by' => [], 'hit' => null];
  $next = $S['round'] + 1; $ms = 9000;
  if ($next < count($S['list']) && in_array($S['list'][$next], MIT_SCHNEE, true)) {
    $lo = null; $wer = [];
    foreach ($S['pl'] as $i => $p) if ($p['on']) { if ($lo === null || $p['score'] < $lo) { $lo = $p['score']; $wer = [$i]; } elseif ($p['score'] === $lo) $wer[] = $i; }
    if ($wer) { $S['snow'] = ['by' => $wer[random_int(0, count($wer) - 1)], 'to' => null]; $ms = 16000; }
  }
  // Nach jeder zweiten Runde eine neue Sauregel, abwechselnd fuer den Fuehrenden und fuer alle
  if ($S['round'] % 2 === 1 && $next < count($S['list'])) {
    $hi = 0; foreach ($S['pl'] as $i => $p) if ($p['score'] > $S['pl'][$hi]['score']) $hi = $i;
    $k = $S['round'] % 4 === 1 ? 'vorn' : 'alle';
    $S['regel'] = ['k' => $k, 'q' => ziehen($k), 'wen' => $hi, 'r' => $S['round']]; $ms += 7000;
  }
  $S['te'] = $S['t1'] = $now + $ms;
}
function schritt($now, $weiter) {             // true, wenn sich die Phase geaendert hat
  global $S;
  $ph = $S['phase']; $mn = mitternacht($now);
  if ($mn === 2) { if (!$S['fz']) { $S['fz'] = $now; return true; } }
  elseif ($S['fz']) {
    if ($ph !== 'play' || $S['g']['id'] === 'satz' || $S['g']['id'] === 'blei') { $S['te'] += $now - $S['fz']; $S['t1'] += $now - $S['fz']; }
    $S['fz'] = 0; return true;
  }
  $steht = $mn === 2 && !($ph === 'play' && !in_array($S['g']['id'], ['satz', 'blei'], true));
  $aus = !$steht && ($now >= $S['t1'] || $weiter);
  // Sind fast alle Handys weg (Kinder wach, Raclette fertig), wartet das Spiel, statt allein weiterzulaufen
  $da = 0; foreach ($S['pl'] as $p) if ($p['on']) $da++;
  if ($da < 2 && !$weiter && ($ph === 'intro' || $ph === 'stand')) return false;
  if ($ph === 'intro') { if ($aus || (!$steht && alle_da($S['g']['rdy']))) { spielen($now); return true; } return false; }
  if ($ph === 'play') {
    $g = &$S['g']; $id = $g['id'];
    if ($S['teams']) { if ($steht || !paarfertig($now)) return false; auswerten($now); return true; }
    if ($id === 'rakete') {
      if ($now >= $g['boom']) { auswerten($now); return true; }
      if ($now > $S['t0'] && !$S['pl'][$g['h']]['on']) {     // Traeger hat das Handy zugemacht
        $ak = aktiv(); if ($ak) { $g['von'] = $g['h']; $g['h'] = $ak[random_int(0, count($ak) - 1)]; $g['wurf']++; return true; }
      }
      return false;
    }
    if ($id === 'sim') {
      $off = array_filter($g['lebt'], function ($i) use ($g) { global $S; return $S['pl'][$i]['on'] && !isset($g['in'][$i]); });
      if ($now < $S['t1'] && $off) return false;
      if ($now < $S['t0']) return false;
      $L = 3 + $g['sub']; $soll = array_slice($g['seq'], 0, $L); $neu = [];
      foreach ($g['lebt'] as $i) if (isset($g['in'][$i]) && $g['in'][$i] === $soll) { $neu[] = $i; $g['lvl'][$i] = $L; }
      $g['lebt'] = $neu;
      if (count($neu) <= ($g['n'] > 1 ? 1 : 0) || $g['sub'] >= 8) { auswerten($now); return true; }
      $g['sub']++; spielen($now); return true;
    }
    if ($now >= $S['t1'] && !$steht || alle_da($g['in'])) {
      if ($id === 'satz' || $id === 'blei') einreichungen($now); else auswerten($now);
      return true;
    }
    return false;
  }
  if ($ph === 'show') {
    if (!$aus) return false;
    if (++$S['g']['k'] >= count($S['g']['ent'])) abstimmen($now);
    else { $S['t0'] = $now; $S['te'] = $S['t1'] = $now + zeigdauer($S['g']['ent'][$S['g']['k']]); }
    return true;
  }
  if ($ph === 'vote') { if ($aus || (!$steht && (isset($S['g']['jury']) ? isset($S['g']['vote'][$S['g']['jury']]) : alle_da($S['g']['vote'])))) { auswerten($now); return true; } return false; }
  if ($ph === 'reveal') {
    if (!$aus) return false;
    $g = &$S['g'];
    if ($g['id'] !== 'sim' && $g['sub'] + 1 < $g['subs']) { $g['sub']++; spielen($now); } elseif ($S['teams']) paarstand($now); else hang($now);
    return true;
  }
  if ($ph === 'stand') {
    if ($S['pause'] || $mn) return false;
    if (!$aus) return false;
    if ($S['round'] + 1 >= count($S['list'])) {
      if ($S['teams'] === null && $S['tvon']) { $S['phase'] = 'gala'; $S['t0'] = $now; $S['te'] = $S['t1'] = $now + 21000; } else finale($now);
    } else runde($now);
    return true;
  }
  if ($ph === 'gala' && $aus) { finale($now); return true; }
  return false;
}
function finale($now) { global $S; $S['phase'] = 'final'; $S['t0'] = $now; $S['te'] = $S['t1'] = 0; $S['mal']++; }
function tick($now, $weiter = false) {
  global $S; $ch = false;
  foreach ($S['pl'] as &$p) { $on = $now - $p['seen'] < 9000; if ($on !== $p['on']) { $p['on'] = $on; $ch = true; } }
  unset($p);
  $tv = $now - $S['tv'] < 9000; if ($tv !== $S['tvon']) { $S['tvon'] = $tv; $ch = true; }
  $chef = 0; foreach ($S['pl'] as $i => $p) if ($p['on']) { $chef = $i; break; }
  if ($chef !== $S['chef']) { $S['chef'] = $chef; $ch = true; }
  for ($i = 0; $i < 5; $i++) { if (!schritt($now, $weiter && $i === 0)) break; $ch = true; }
  return $ch;
}

// ---------------------------------------------------------------- Paar-Duell
define('PAARE', [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]]);
define('PAARPLAN', [6 => ['ichdu', 'laby', 'bieten', 'bombe'], 10 => ['ichdu', 'laby', 'bieten', 'alibi', 'tabu', 'mal', 'bombe'],
  15 => ['ichdu', 'laby', 'bieten', 'alibi', 'tabu', 'mal', 'ichdu', 'laby', 'bieten', 'bombe']]);
define('PAARZUG', ['zug', 'gebot', 'zeigt', 'zaehl', 'wort', 'bild', 'bum']);
function team($i) { global $S; return in_array($i, $S['teams'][0], true) ? 0 : 1; }
function paarrunde($g) {
  global $S; $id = $g['id']; $g['tp'] = [0, 0]; $g['w'] = null; $r = $S['rolle']++;
  if ($id === 'ichdu') { $g['subs'] = 5; $g['qs'] = []; for ($i = 0; $i < 5; $i++) $g['qs'][] = ziehen('ichdu'); }
  if ($id === 'alibi') $g['qs'] = [ziehen('alibi')];
  if ($id === 'laby') { $g['lotse'] = [$S['teams'][0][$r % 2], $S['teams'][1][$r % 2]]; $g['pos'] = [[0, 0, 99], [0, 0, 99]]; $g['da'] = null; }
  if ($id === 'bieten') { $g['qs'] = [ziehen('bieten')]; $g['st'] = 'bieten'; $g['hoch'] = 0; $g['ht'] = null; $g['dran'] = $r % 2; $g['zahl'] = 0; }
  if ($id === 'tabu' || $id === 'mal') { $g['subs'] = 2; $g['erst'] = $r % 2; $g['zeiger'] = $S['teams'][$r % 2][random_int(0, 1)]; $g['wq'] = ziehen($id); $g['wi'] = 0; $g['ev'] = [0, 0, 0]; $g['bild'] = []; }
  if ($id === 'bombe') { $g['rol'] = $r % 2; $g['b'] = [0, 0]; $g['f'] = [0, 0]; $g['so'] = [0, 0]; $g['irr'] = [null, null]; }
  return $g;
}
function paarstart($now) {
  global $S; $g = &$S['g']; $id = $g['id'];
  $d = ['ichdu' => [300, 20000], 'alibi' => [300, 50000], 'laby' => [4500, 90000], 'bieten' => [300, 25000], 'tabu' => [4500, 45000], 'mal' => [4500, 60000], 'bombe' => [4500, 150000]];
  if (($id === 'tabu' || $id === 'mal') && $g['sub'] === 1) { $t = 1 - $g['erst']; $g['zeiger'] = $S['teams'][$t][random_int(0, 1)]; $g['wq'] = ziehen($id); $g['wi']++; $g['ev'] = [0, 0, 0]; $g['bild'] = []; }
  $S['t0'] = $now + $d[$id][0]; $S['te'] = $S['t0'] + $d[$id][1]; $S['t1'] = $S['te'] + GRACE;
}
function paarfertig($now) {
  global $S, $dirty; $g = &$S['g']; $id = $g['id'];
  if ($id === 'ichdu' || $id === 'alibi') return $now >= $S['t1'] || alle_da($g['in']);
  if ($id === 'laby') return $g['da'] !== null || $now >= $S['t1'];
  if ($id === 'bombe') return max($g['b']) >= 3 || $now >= $S['t1'];
  if ($id === 'bieten') {
    if ($g['st'] === 'bieten') {
      if ($now >= $S['te']) { if ($g['hoch'] > 0) paarlos($now); else { $g['hoch'] = 4; $g['ht'] = $g['dran']; $g['dran'] = 1 - $g['dran']; $S['te'] = $now + 20000; $S['t1'] = $S['te'] + GRACE; } $S['v']++; $dirty = true; }
      return false;
    }
    return $g['zahl'] >= $g['hoch'] || $now >= $S['t1'];
  }
  return $now >= $S['te'];
}
function paarlos($now) { global $S; $g = &$S['g']; $g['st'] = 'tun'; $g['zahl'] = 0; $S['t0'] = $now + 6000; $S['te'] = $S['t0'] + 25000; $S['t1'] = $S['te'] + 4000; }
function paarzug($a, $B, $me, $now) {
  global $S; $g = &$S['g']; $id = $g['id']; $t = team($me); $x = isset($B['x']) ? $B['x'] : null;
  if ($a === 'zug' && $id === 'laby' && $g['lotse'][$t] !== $me && $now >= $S['t0'] && is_array($x) && count($x) === 3) {
    $g['pos'][$t] = [zahl($x[0], 0, 99), zahl($x[1], 0, 999), zahl($x[2], 0, 99)];
    if ($g['pos'][$t][2] === 0 && $g['da'] === null) $g['da'] = $t;
    return true;
  }
  if ($a === 'gebot' && $id === 'bieten' && $g['st'] === 'bieten' && $g['dran'] === $t && is_int($x) && $x > $g['hoch'] && $x <= max(12, $g['hoch'] + 6)) {
    $g['hoch'] = $x; $g['ht'] = $t; $g['dran'] = 1 - $t; $S['te'] = $now + 20000; $S['t1'] = $S['te'] + GRACE; return true;
  }
  if ($a === 'zeigt' && $id === 'bieten' && $g['st'] === 'bieten' && $g['dran'] === $t && $g['hoch'] > 0) { paarlos($now); return true; }
  if ($a === 'zaehl' && $id === 'bieten' && $g['st'] === 'tun' && $g['ht'] !== $t && $now >= $S['t0'] && ($x === 1 || $x === -1)) {
    if ($x === -1) { if (isset($g['sperre']) && $now < $g['sperre']) return false; $g['sperre'] = $now + 1200; }      // beide Schiedsrichter druecken gern gleichzeitig
    $g['zahl'] = max(0, $g['zahl'] + $x); return true; }
  if ($a === 'wort' && ($id === 'tabu' || $id === 'mal') && $now >= $S['t0'] && isset($B['w']) && $B['w'] === $g['wi']) {
    $zt = team($g['zeiger']);
    if (($x === 0 || $x === 1) && $me !== $g['zeiger']) return false;
    if ($x === 2 && ($t === $zt || $id !== 'tabu')) return false;
    if (!in_array($x, [0, 1, 2], true)) return false;
    if ($x === 2) { if (isset($g['sperre']) && $now < $g['sperre']) return false; $g['sperre'] = $now + 1800; }
    if ($x === 0) $g['tp'][$zt]++; if ($x === 2) $g['tp'][$zt] = max(0, $g['tp'][$zt] - 1);
    $g['ev'][$x]++; $g['wi']++; $g['wq'] = ziehen($id); $g['bild'] = []; return true;
  }
  if ($a === 'bild' && $id === 'mal' && $me === $g['zeiger'] && isset($B['w']) && $B['w'] === $g['wi'] && is_array($x)) { $g['bild'] = striche($x); return true; }
  if ($a === 'bum' && $id === 'bombe' && $now >= $S['t0'] && isset($B['w']) && $B['w'] === $g['b'][$t] && $g['b'][$t] < 3 && $S['teams'][$t][($g['rol'] + $g['b'][$t] + 1) % 2] === $me) {
    if ($x === 1) { $g['b'][$t]++; $g['so'][$t] = 0; } elseif ($x === 0) { $g['f'][$t]++; $g['so'][$t] = 0; $g['irr'][$t] = [$g['b'][$t], zahl(isset($B['soll']) ? $B['soll'] : 0, 0, 5), zahl(isset($B['ist']) ? $B['ist'] : 0, 0, 5)]; } else $g['so'][$t] = zahl(isset($B['n']) ? $B['n'] : 0, 0, 4);
    return true;
  }
  return false;
}
function paarwertung($now) {
  global $S; $g = &$S['g']; $id = $g['id']; $x = []; $ende = $g['sub'] + 1 >= $g['subs'];
  $val = []; for ($i = 0; $i < 4; $i++) $val[$i] = isset($g['in'][$i]) && $g['in'][$i] !== false ? $g['in'][$i] : null;
  if ($id === 'ichdu') {
    $x['sagt'] = [null, null, null, null]; $x['einig'] = [false, false];
    foreach ($S['teams'] as $t => $z) {
      foreach ([0, 1] as $k) if ($val[$z[$k]] !== null) $x['sagt'][$z[$k]] = $val[$z[$k]] === 0 ? $z[$k] : $z[1 - $k];
      if ($x['sagt'][$z[0]] !== null && $x['sagt'][$z[0]] === $x['sagt'][$z[1]]) { $x['einig'][$t] = true; $g['tp'][$t]++; }
    }
  }
  if ($id === 'alibi') foreach ($S['teams'] as $t => $z) if ($val[$z[0]] !== null && $val[$z[1]] !== null) for ($k = 0; $k < 3; $k++) if ($val[$z[0]][$k] === $val[$z[1]][$k]) $g['tp'][$t]++;
  $w = $g['tp'][0] === $g['tp'][1] ? null : ($g['tp'][0] > $g['tp'][1] ? 0 : 1);
  if ($id === 'laby') { $w = $g['da']; if ($w === null && $g['pos'][0][2] !== $g['pos'][1][2]) $w = $g['pos'][0][2] < $g['pos'][1][2] ? 0 : 1; }
  if ($id === 'bieten') { $x['ok'] = $g['zahl'] >= $g['hoch']; $w = $x['ok'] ? $g['ht'] : 1 - $g['ht']; }
  if ($id === 'bombe') { $s = [$g['b'][0] * 10 + $g['so'][0], $g['b'][1] * 10 + $g['so'][1]]; $w = $s[0] === $s[1] ? null : ($s[0] > $s[1] ? 0 : 1); }
  if ($ende) $g['w'] = $w;
  $g['res'] = ['val' => $val, 'p' => [0, 0, 0, 0], 'x' => $x, 'ende' => $ende];
  zeigen($now, ['ichdu' => 7000, 'alibi' => 31000, 'laby' => 8500, 'bieten' => 6500, 'tabu' => 6000, 'mal' => 6000, 'bombe' => 6500][$id]);
}
function paarstand($now) {
  global $S; $g = $S['g'];
  if ($g['w'] !== null) { $S['seil'] += ($g['w'] === 0 ? 1 : -1) * ($g['id'] === 'bombe' ? 2 : 1); if ($S['seil'] === 0 && $S['round'] + 1 >= count($S['list'])) $S['seil'] = $g['w'] === 0 ? 1 : -1; }
  $S['phase'] = 'stand'; $S['t0'] = $now; $S['snow'] = null; $S['regel'] = null; $S['petz'] = null; $S['te'] = $S['t1'] = $now + ($S['round'] + 1 >= count($S['list']) ? 4500 : 8500);
}
function paarsicht($g, $me) {
  global $S; $r = ['tp' => $g['tp'], 'w' => $g['w']];
  foreach (['lotse', 'pos', 'da', 'st', 'hoch', 'ht', 'dran', 'zahl', 'zeiger', 'wi', 'ev', 'bild', 'rol', 'b', 'f', 'so', 'irr', 'erst'] as $k) if (array_key_exists($k, $g)) $r[$k] = $g[$k];
  if (isset($g['wq']) && $me >= 0 && ($me === $g['zeiger'] || team($me) !== team($g['zeiger']))) $r['wort'] = $g['wq'];
  return $r;
}

// ---------------------------------------------------------------- was ein Geraet sehen darf
function sicht($me, $now) {
  global $S;
  $pl = [];
  foreach ($S['pl'] as $p) $pl[] = ['name' => $p['name'], 'col' => $p['col'], 'hat' => $p['hat'], 'score' => $p['score'], 'prev' => $p['prev'],
    'gain' => $p['gain'], 'on' => $p['on'], 'fw' => $p['fw'], 're' => $p['re'], 'wins' => (object) $p['wins']];
  $V = ['v' => $S['v'], 'code' => $S['code'], 'phase' => $S['phase'], 't0' => $S['t0'], 'te' => $S['te'], 'pl' => $pl, 'round' => $S['round'],
    'rounds' => count($S['list']), 'cfg' => $S['cfg'], 'pause' => $S['pause'], 'snow' => $S['snow'], 'regel' => $S['regel'], 'tv' => $S['tvon'], 'chef' => $S['chef'],
    'petz' => $S['petz'] ? ['by' => (object) $S['petz']['by'], 'hit' => $S['petz']['hit']] : null, 'teams' => $S['teams'], 'seil' => $S['seil'],
    'me' => $me, 'mn' => mitternacht($now), 'g' => null];
  if ($S['g'] && $S['phase'] !== 'lobby') {
    $g = $S['g']; $ph = $S['phase'];
    $G = ['id' => $g['id'], 'n' => $g['n'], 'sub' => $g['sub'], 'subs' => $g['subs'], 'seed' => $g['seed'], 'pts' => $g['pts'],
      'rdy' => array_keys($g['rdy']), 'in' => array_keys($g['in']), 'live' => (object) $g['live'], 'voted' => array_keys($g['vote'])];
    if (isset($g['qs'])) $G['q'] = $g['qs'][min($g['sub'], count($g['qs']) - 1)];
    if (isset($g['wen'])) $G['wen'] = $g['wen'][min($g['sub'], count($g['wen']) - 1)];
    if (isset($g['ziel'])) $G['ziel'] = $g['ziel'];
    if ($g['id'] === 'sim') { $G['seq'] = array_slice($g['seq'], 0, 3 + $g['sub']); $G['lebt'] = $g['lebt']; $G['lvl'] = $g['lvl']; }
    if ($g['id'] === 'rakete' && isset($g['h'])) { $G['h'] = $g['h']; $G['von'] = $g['von']; $G['wurf'] = $g['wurf']; }
    if (isset($g['k'])) $G['k'] = $g['k'];
    if (isset($g['jury'])) $G['jury'] = $g['jury'];
    if ($S['teams']) $G += paarsicht($g, $me);
    if (isset($g['ent']) && in_array($ph, ['show', 'vote', 'reveal'], true)) {
      $G['ent'] = []; $G['mein'] = -1;
      foreach ($g['ent'] as $k => $e) { if ($e['p'] === $me) $G['mein'] = $k; if ($ph !== 'reveal') unset($e['p']); $G['ent'][] = $e; }
      if ($ph === 'reveal') $G['vote'] = (object) $g['vote'];
    }
    if ($ph === 'reveal') $G['res'] = $g['res'];
    $V['g'] = $G;
  }
  return $V;
}

// ---------------------------------------------------------------- Aufrufe
$me = -1; $tok = isset($B['t']) && is_string($B['t']) ? $B['t'] : '';
if ($tok !== '') foreach ($S['pl'] as $i => $p) if (hash_equals($p['tok'], $tok)) $me = $i;
if ($me >= 0 && $now - $S['pl'][$me]['seen'] > 2500) { $S['pl'][$me]['seen'] = $now; $dirty = true; }
if (!empty($B['tv']) && $now - $S['tv'] > 2500) { $S['tv'] = $now; $dirty = true; }
$ch = tick($now);
$extra = [];
$passt = $S['g'] && isset($B['r'], $B['s']) && $B['r'] === $S['round'] && $B['s'] === $S['g']['sub'];
$dabei = $S['g'] && $me >= 0 && $me < $S['g']['n'];
$darf = $me >= 0 && $me === $S['chef'] || !empty($B['tv']);       // Spielleiter am Handy oder die Tastatur am Fernseher

switch ($a) {
  case 'p': break;
  case 'rein':
    if ($me >= 0) break;
    $name = txt(isset($B['name']) ? $B['name'] : '', 14);
    if ($name === '') fail('Ohne Namen geht es nicht.');
    if (cnt() >= MAXP) fail('Mehr als acht Schweindl passen nicht auf den Hang.');
    foreach ($S['pl'] as $p) if (mb_strtolower_safe($p['name']) === mb_strtolower_safe($name)) fail('Den Namen gibt es schon.');
    $frei = array_values(array_diff(range(0, 7), array_column($S['pl'], 'col')));
    $col = isset($B['col']) && in_array($B['col'], $frei, true) ? $B['col'] : $frei[0];
    $lo = 0; foreach ($S['pl'] as $i => $p) $lo = $i ? min($lo, $p['score']) : $p['score'];
    $tok = bin2hex(random_bytes(9));
    /* Jeder Hut nur einmal, sonst sind die Koepfe am Fernseher nicht auseinanderzuhalten */
    $hat = zahl(isset($B['hat']) ? $B['hat'] : 0, 0, 7); $huete = array_column($S['pl'], 'hat'); for ($k = 0; $k < 8 && in_array($hat, $huete, true); $k++) $hat = ($hat + 1) % 8;
    $S['pl'][] = ['tok' => $tok, 'name' => $name, 'col' => $col, 'hat' => $hat, 'score' => $lo, 'prev' => $lo,
      'gain' => 0, 're' => [0, 0, 0, 0], 'seen' => $now, 'on' => true, 'fw' => 0, 'wins' => []];
    $me = cnt() - 1; $extra['tok'] = $tok; $ch = true; tick($now);
    break;
  case 'ich':                                  // Hut oder Farbe wechseln
    if ($me < 0) break;
    if (isset($B['hat'])) { $h = zahl($B['hat'], 0, 7); if (!in_array($h, array_column($S['pl'], 'hat'), true)) $S['pl'][$me]['hat'] = $h; }
    if (isset($B['col']) && is_int($B['col']) && $B['col'] >= 0 && $B['col'] < 8 && !in_array($B['col'], array_column($S['pl'], 'col'), true)) $S['pl'][$me]['col'] = $B['col'];
    $ch = true; break;
  case 'raus':
    if (!$darf && !(isset($B['p']) && $B['p'] === $me)) break;
    if ($S['phase'] === 'lobby' && isset($B['p']) && isset($S['pl'][$B['p']])) {
      array_splice($S['pl'], $B['p'], 1); $ch = true;
      $me = -1; foreach ($S['pl'] as $i => $p) if ($tok !== '' && hash_equals($p['tok'], $tok)) $me = $i;
      tick($now);
    }
    break;
  case 'cfg':
    if (!$darf || $S['phase'] !== 'lobby') break;
    if (isset($B['len']) && in_array($B['len'], [6, 10, 15], true)) $S['cfg']['len'] = $B['len'];
    if (isset($B['mn'])) $S['cfg']['mn'] = (bool) $B['mn'];
    if (isset($B['modus'])) $S['cfg']['modus'] = $B['modus'] === 'paar' ? 'paar' : 'rutsch';
    if (isset($B['paar'])) $S['cfg']['paar'] = zahl($B['paar'], 0, 2);
    $ch = true; break;
  case 'los':
    if (!$darf || $S['phase'] !== 'lobby') break;
    if ($S['cfg']['modus'] === 'paar') { if (cnt() !== 4) fail('Fürs Paar-Duell braucht es genau vier Schweindl.'); }
    elseif (cnt() < 2) fail('Zum Rutschen braucht es mindestens zwei Schweindl.');
    foreach ($S['pl'] as &$p) { $p['score'] = $p['prev'] = $p['gain'] = $p['fw'] = 0; $p['wins'] = []; } unset($p);
    $S['round'] = -1; $S['pause'] = false; $S['snow'] = null; $S['regel'] = null; $S['petz'] = null; $S['seil'] = 0;
    if ($S['cfg']['modus'] === 'paar') { $S['teams'] = PAARE[$S['cfg']['paar']]; $S['list'] = PAARPLAN[$S['cfg']['len']]; }
    else { $S['teams'] = null; $S['list'] = spielplan($S['cfg']['len'], cnt(), $S['mal']); }
    runde($now); $ch = true; break;
  case 'nochmal':
    if (!$darf || $S['phase'] !== 'final') break;
    if (isset($B['modus'])) $S['cfg']['modus'] = $B['modus'] === 'paar' ? 'paar' : 'rutsch';
    $S['teams'] = null; $S['phase'] = 'lobby'; $S['g'] = null; $S['round'] = -1; $S['list'] = []; $S['te'] = $S['t1'] = 0; $S['t0'] = $now; $ch = true; break;
  case 'rdy':
    if ($dabei && $passt && $S['phase'] === 'intro') { $S['g']['rdy'][$me] = 1; $ch = true; tick($now); }
    break;
  case 'weiter':
    if (!$darf || !$passt || !isset($B['ph']) || $B['ph'] !== $S['phase']) break;
    if (in_array($S['phase'], ['intro', 'reveal', 'stand', 'show', 'gala'], true)) { $S['pause'] = false; tick($now, true); $ch = true; }
    break;
  case 'pause': if ($darf) { $S['pause'] = !empty($B['an']); if (!$S['pause'] && $S['phase'] === 'stand') $S['te'] = $S['t1'] = max($S['t1'], $now + 1500); $ch = true; } break;
  case 'live':
    if ($dabei && $passt && $S['phase'] === 'play' && isset($B['x'])) { $S['g']['live'][$me] = zahl($B['x'], -99, 9999); $ch = true; }
    break;
  case 'in':
    if (!$dabei || !$passt || $S['phase'] !== 'play' || isset($S['g']['in'][$me])) break;
    $x = isset($B['x']) ? $B['x'] : null; $v = null;
    switch ($S['g']['id']) {
      case 'zero': $v = $x === null ? null : zahl($x, -10000, 5000); break;
      case 'kork': $v = zahl($x, 0, 900); break;
      case 'fang': $v = zahl($x, -99, 400); break;
      case 'linie':
        if (is_array($x) && isset($x['p']) && is_array($x['p'])) { $q = []; foreach (array_slice($x['p'], 0, 160) as $z) $q[] = zahl($z, 0, 1000); $S['g']['spur'][$me] = $q; }
        $v = zahl(is_array($x) ? (isset($x['v']) ? $x['v'] : 499) : $x, 0, 499); break;
      case 'ichdu': $v = $x === 0 || $x === 1 ? $x : null; break;
      case 'alibi': if (is_array($x) && count($x) === 3) { $v = []; foreach ($x as $q) $v[] = zahl($q, 0, 3); } break;
      case 'prost': $v = $x === null ? null : zahl($x, $S['t0'] - 500, $S['te'] + 1000) - $S['t0']; break;
      case 'wer': $v = is_int($x) && $x >= 0 && $x < $S['g']['n'] ? $x : null; break;
      case 'skala': $v = zahl($x, 0, 100); break;
      case 'sim':
        if (!in_array($me, $S['g']['lebt'], true)) break;
        $v = []; if (is_array($x)) foreach (array_slice($x, 0, 14) as $q) $v[] = zahl($q, 0, 3); break;
      case 'satz': $q = txt($x, 90); if ($q !== '') $v = ['text' => $q]; break;
      case 'blei':
        if (!is_array($x)) break;
        $st = striche(isset($x['st']) ? $x['st'] : null);
        $was = txt(isset($x['was']) ? $x['was'] : '', 40); $dt = txt(isset($x['dt']) ? $x['dt'] : '', 90);
        if ($st || $was !== '' || $dt !== '') $v = ['st' => $st, 'was' => $was, 'dt' => $dt, 'z' => $S['g']['ziel'][$me], 'sd' => $S['g']['seed'] + $me];
        break;
    }
    $S['g']['in'][$me] = $v === null ? false : $v;     // false: abgegeben, aber leer
    $ch = true; tick($now); break;
  case 'vote':
    if (!$dabei || !$passt || $S['phase'] !== 'vote' || isset($S['g']['vote'][$me]) || (isset($S['g']['jury']) && $S['g']['jury'] !== $me)) break;
    if (isset($B['x']) && is_int($B['x']) && isset($S['g']['ent'][$B['x']]) && $S['g']['ent'][$B['x']]['p'] !== $me) { $S['g']['vote'][$me] = $B['x']; $ch = true; tick($now); }
    break;
  case 'wurf':
    if ($dabei && $passt && $S['phase'] === 'play' && $S['g']['id'] === 'rakete' && $S['g']['h'] === $me && $now >= $S['t0'] && isset($B['x'], $B['w'])
        && $B['w'] === $S['g']['wurf'] && is_int($B['x']) && $B['x'] !== $me && $B['x'] >= 0 && $B['x'] < $S['g']['n'] && $S['pl'][$B['x']]['on']) {
      $S['g']['von'] = $me; $S['g']['h'] = $B['x']; $S['g']['wurf']++; $ch = true;
    }
    break;
  case 'schnee':
    if ($S['phase'] === 'stand' && $S['snow'] && $S['snow']['by'] === $me && $S['snow']['to'] === null && isset($B['x']) && is_int($B['x']) && $B['x'] !== $me && isset($S['pl'][$B['x']])) {
      $S['snow']['to'] = $B['x']; $S['te'] = $S['t1'] = min($S['t1'], $now + ($S['regel'] && $S['regel']['r'] === $S['round'] ? 11000 : 5500)); $ch = true;
    }
    break;
  case 'fw':
    if ($me >= 0 && ($S['phase'] === 'final' || $S['phase'] === 'lobby' || mitternacht($now) === 2)) { $S['pl'][$me]['fw'] = ($S['pl'][$me]['fw'] + zahl(isset($B['x']) ? $B['x'] : 1, 1, 8)) % 1000000; $ch = true; }
    break;
  case 're':                                   // Grunz, Buh, Haha, Applaus
    if ($me >= 0 && isset($B['x']) && is_int($B['x']) && $B['x'] >= 0 && $B['x'] < 4) { $S['pl'][$me]['re'][$B['x']] = ($S['pl'][$me]['re'][$B['x']] + 1) % 1000000; $ch = true; }
    break;
  case 'petz':                                 // Sauregel gebrochen: es braucht zwei Zeugen
    if ($me < 0 || $S['phase'] !== 'stand' || !$S['petz'] || $S['petz']['hit'] !== null || !$S['regel'] || $S['regel']['r'] >= $S['round'] || cnt() < 3) break;
    if (isset($B['x']) && is_int($B['x']) && isset($S['pl'][$B['x']]) && $B['x'] !== $me) {
      $S['petz']['by'][$me] = $B['x']; $ch = true;
      if (count(array_keys($S['petz']['by'], $B['x'], true)) >= 2) {
        $q = &$S['pl'][$B['x']]; $q['score'] = max(0, $q['score'] - 25); unset($q);
        $S['petz']['hit'] = $B['x']; $S['te'] = $S['t1'] = max($S['t1'], $now + 5500);
      }
    }
    break;
  default: if ($S['teams'] && $dabei && $passt && $S['phase'] === 'play' && paarzug($a, $B, $me, $now)) { $ch = true; tick($now); break; } if (in_array($a, PAARZUG, true)) break; fail('unbekannt');
}
function mb_strtolower_safe($s) { return function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s); }

if ($ch) $S['v']++;
if ($ch || $dirty) save();
$r = ['ok' => true, 'now' => now_ms(), 'v' => $S['v'], 'me' => $me] + $extra;
if (!isset($B['v']) || $B['v'] !== $S['v']) $r['S'] = sicht($me, $now);
flock($H, LOCK_UN);
out($r);
