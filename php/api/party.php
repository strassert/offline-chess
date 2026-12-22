<?php
// Stammtisch-Gaudi (party.html): vier Partyspiele fuer bis zu zwoelf Leute, ohne Datenbank.
//
// Je Runde entsteht ein Ordner party-daten/CODE/ mit
//   stand.php   der Spielstand (beginnt mit einer PHP-Zeile, die sofort abbricht)
//   sperre.php  leere Sperrdatei, damit nie zwei Aufrufe gleichzeitig schreiben
//   da-N        leere Datei, deren Zeitstempel sagt, wann Spieler N zuletzt da war
//   bild-*.php  die Zeichnungen aus Stille Post
// Ordner, die einen Tag lang niemand anfasst, werden beim Anlegen neuer Runden geloescht.
// Die Zeit laeuft am Server: jeder Abruf prueft, ob eine Frist vorbei ist.
error_reporting(0);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
define('HEAD', "<?php exit; ?>\n");
define('BASIS', getenv('PARTY_DATEN') ? getenv('PARTY_DATEN') : __DIR__ . '/party-daten');
define('MAXSPIELER', 12);
define('GNADE', 3);        // Sekunden Nachlauf fuer Eingaben, die gerade noch unterwegs sind
define('WEG_NACH', 14);    // so lange ohne Abruf gilt jemand als nicht da

function jetzt() { return round(microtime(true), 2); }
function raus($x) { echo json_encode($x, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function fehler($t, $code = '') { raus(['ok' => false, 'fehler' => $t, 'code' => $code]); }
function daten($n) { static $c = []; if (!isset($c[$n])) $c[$n] = require __DIR__ . '/party-' . $n . '.php'; return $c[$n]; }
function zahl($x, $lo, $hi, $std) { return is_int($x) && $x >= $lo && $x <= $hi ? $x : $std; }

// Text auf sichtbare Zeichen und Hoechstlaenge bringen (ohne mbstring-Zwang)
function putz($t, $max) {
  if (!is_string($t)) return '';
  if (preg_match('//u', $t) !== 1) return '';
  $t = preg_replace('/[\x{0000}-\x{001F}\x{007F}\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}]+/u', ' ', $t);
  $t = trim(preg_replace('/\s+/u', ' ', $t));
  if (preg_match('/^.{0,' . (int)$max . '}/us', $t, $m)) $t = $m[0];
  return trim($t);
}
// Schreibweise vereinheitlichen: Akzente weg, ae=ä=a, nur Buchstaben und Ziffern
function norm($t) {
  $t = strtr($t, [
    'ä'=>'a','ö'=>'o','ü'=>'u','Ä'=>'a','Ö'=>'o','Ü'=>'u','ß'=>'ss','ẞ'=>'ss','á'=>'a','à'=>'a','â'=>'a','ã'=>'a','å'=>'a','ă'=>'a','ą'=>'a',
    'Á'=>'a','À'=>'a','Â'=>'a','Ã'=>'a','Å'=>'a','æ'=>'a','Æ'=>'a','ç'=>'c','ć'=>'c','č'=>'c','Ç'=>'c','Ć'=>'c','Č'=>'c','đ'=>'d','Đ'=>'d','ď'=>'d',
    'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e','ě'=>'e','ę'=>'e','É'=>'e','È'=>'e','Ê'=>'e','ğ'=>'g','Ğ'=>'g','í'=>'i','ì'=>'i','î'=>'i','ï'=>'i','ı'=>'i','İ'=>'i','Í'=>'i',
    'ł'=>'l','Ł'=>'l','ñ'=>'n','ń'=>'n','ň'=>'n','Ñ'=>'n','ó'=>'o','ò'=>'o','ô'=>'o','õ'=>'o','ø'=>'o','ő'=>'o','Ó'=>'o','Ø'=>'o','œ'=>'o',
    'ř'=>'r','Ř'=>'r','ś'=>'s','š'=>'s','ş'=>'s','ș'=>'s','Ś'=>'s','Š'=>'s','Ş'=>'s','ť'=>'t','ţ'=>'t','ț'=>'t','ú'=>'u','ù'=>'u','û'=>'u','ů'=>'u','ű'=>'u','Ú'=>'u',
    'ý'=>'y','ž'=>'z','ź'=>'z','ż'=>'z','Ž'=>'z','Ż'=>'z','-'=>' ']);
  $t = strtolower($t);
  $t = str_replace(['ae', 'oe', 'ue'], ['a', 'o', 'u'], $t);
  $t = preg_replace('/[^a-z0-9 ]+/', '', $t);
  return trim(preg_replace('/\s+/', ' ', $t));
}
function fast_gleich($a, $b) {
  if ($a === '' || $b === '') return false;
  if ($a === $b) return true;
  $l = min(strlen($a), strlen($b));
  if ($l < 5 || strlen($a) > 60 || strlen($b) > 60) return false;
  return levenshtein($a, $b) <= ($l >= 8 ? 2 : 1);
}
// "das Einhorn" und "ein Einhorn" sind dieselbe Antwort
function kern($t) {
  $t = norm($t);
  return trim(preg_replace('/^(der|die|das|den|dem|ein|eine|einen|einem|einer|eines|sein|seine|seinen|ihr|ihre|ihren|ihrer|am|im|an|in|auf|zu|zum|zur|mit)\s+/', '', $t . ' '));
}

// ------------------------------------------------------------------ Ablage
function code_ok($c) { return is_string($c) && preg_match('/^[A-Z]{4}$/', $c) === 1; }
function pfad($c) { return BASIS . '/' . $c; }
function lies($datei) {
  $r = @file_get_contents($datei);
  if ($r === false || strlen($r) <= strlen(HEAD)) return null;
  $x = json_decode(substr($r, strlen(HEAD)), true);
  return is_array($x) ? $x : null;
}
function schreib($datei, $x) {
  $tmp = $datei . '.' . getmypid() . mt_rand(100, 999) . '.php';
  $j = HEAD . json_encode($x, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  if (@file_put_contents($tmp, $j) !== strlen($j)) { @unlink($tmp); return false; }
  if (!@rename($tmp, $datei)) { @unlink($tmp); return false; }
  return true;
}
function basis_da() {
  if (!is_dir(BASIS)) { @mkdir(BASIS, 0777, true); }
  if (!is_dir(BASIS)) return false;
  if (!is_file(BASIS . '/.htaccess')) @file_put_contents(BASIS . '/.htaccess',
    "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
  return is_writable(BASIS);
}
function raum_weg($d) {
  foreach ((array)@scandir($d) as $f) if ($f !== '.' && $f !== '..') @unlink($d . '/' . $f);
  @rmdir($d);
}
function aufraeumen() {
  $n = 0;
  foreach ((array)@scandir(BASIS) as $f) {
    if (!code_ok($f)) continue;
    $n++;
    $t = @filemtime(BASIS . '/' . $f . '/stand.php');
    if ($t === false) $t = @filemtime(BASIS . '/' . $f);
    if ($t !== false && time() - $t > 86400) { raum_weg(BASIS . '/' . $f); $n--; }
  }
  return $n;
}
// Was die Gruppe schon hatte, kommt erst wieder dran, wenn der Vorrat aufgebraucht ist
function zieh($topf, $alle, $n) {
  $f = BASIS . '/gehabt.php';
  $h = @fopen(BASIS . '/gehabt-sperre.php', 'c'); if ($h) flock($h, LOCK_EX);
  $x = lies($f); if (!is_array($x)) $x = [];
  $alt = isset($x[$topf]) && is_array($x[$topf]) ? $x[$topf] : [];
  $frei = array_values(array_diff($alle, $alt)); shuffle($frei);
  $raus = array_slice($frei, 0, $n);
  if (count($raus) < $n) {
    $alt = array_values(array_diff($alt, $alle));
    $rest = array_values(array_diff($alle, $raus)); shuffle($rest);
    $raus = array_merge($raus, array_slice($rest, 0, $n - count($raus)));
  }
  $x[$topf] = array_values(array_unique(array_merge($alt, $raus)));
  schreib($f, $x);
  if ($h) { flock($h, LOCK_UN); fclose($h); }
  shuffle($raus);
  return $raus;
}

// ------------------------------------------------------------------ Spieler
function da_datei($S, $id) { return pfad($S['code']) . '/da-' . $id; }
function ist_da($S, $id) { clearstatcache(true, da_datei($S, $id)); $t = @filemtime(da_datei($S, $id)); return $t !== false && time() - $t <= WEG_NACH; }
function wer($S, $tok) {
  if (!is_string($tok) || strlen($tok) < 12) return null;
  foreach ($S['sp'] as $i => $p) if (empty($p['weg']) && hash_equals($p['tok'], $tok)) return $i;
  return null;
}
function anwesend($S) {
  $r = [];
  foreach ($S['sp'] as $i => $p) if (empty($p['weg']) && ist_da($S, $i)) $r[] = $i;
  return $r;
}
function leiter($S) {
  // Ist der Leiter laenger weg, uebernimmt der naechste Anwesende
  $h = $S['host'];
  if (isset($S['sp'][$h]) && empty($S['sp'][$h]['weg'])) {
    $t = @filemtime(da_datei($S, $h));
    if ($t !== false && time() - $t <= 25) return $h;
  }
  $a = anwesend($S);
  return $a ? $a[0] : $h;
}
function alle_fertig($S, $fertig) {
  $a = anwesend($S); if (!$a) return false;
  $n = 0;
  foreach ($a as $i) { if (!in_array($i, $S['g']['wer'], true)) continue; $n++; if (!isset($fertig[$i])) return false; }
  return $n > 0;
}
function punkte(&$S, $i, $n) { $S['g']['pkt'][$i] = (isset($S['g']['pkt'][$i]) ? $S['g']['pkt'][$i] : 0) + $n; }

// ------------------------------------------------------------------ Spielstart
$TEMPO = [0 => 1.5, 1 => 1.0, 2 => 0.7];   // gemuetlich, normal, flott
function dauer($S, $sek) { global $TEMPO; return round($sek * $TEMPO[$S['cfg']['tempo']]); }

function start_spiel(&$S, $was) {
  $wer = anwesend($S);
  $n = count($wer);
  $min = ['post' => 3, 'schmaeh' => 2, 'karriere' => 1, 'duell' => 1];
  if (!isset($min[$was])) return 'Dieses Spiel gibt es nicht.';
  if ($n < $min[$was]) return $was === 'post' ? 'Stille Post braucht mindestens drei Leute.' : 'Schmäh braucht mindestens zwei Leute.';
  foreach ((array)glob(pfad($S['code']) . '/bild-*.php') as $x) @unlink($x);
  $S['nr']++;
  $g = ['t' => $was, 'r' => 0, 'wer' => $wer, 'pkt' => [], 'dazu' => []];
  foreach ($wer as $i) { $g['pkt'][$i] = 0; }
  $R = $S['cfg']['runden'];
  if ($was === 'karriere') {
    $alle = []; $a = $S['cfg']['auswahl'];
    foreach (daten('karriere') as $k => $c) {
      $at = in_array('at', $c['tag'], true) || in_array('sbg', $c['tag'], true);
      if ($a === 'stars' ? $c['lv'] === 1 : ($a === 'at' ? $at : ($a === 'kenner' ? $c['lv'] >= 2 : $c['lv'] <= 2))) $alle[] = $c['id'];
    }
    $g['liste'] = zieh('karriere', $alle, $R); $g['n'] = count($g['liste']);
    $S['g'] = $g; karriere_runde($S);
  } elseif ($was === 'duell') {
    $g['liste'] = duelle($R + 2); $g['n'] = count($g['liste']); $g['serie'] = [];
    $S['g'] = $g; duell_runde($S);
  } elseif ($was === 'schmaeh') {
    $n = min($R, 8); $g['liste'] = zieh('schmaeh', range(0, count(daten('fragen')['fragen']) - 1), $n); $g['n'] = $n;
    $S['g'] = $g; schmaeh_runde($S);
  } else {
    shuffle($wer);
    $L = $n % 2 ? $n : $n - 1;           // ungerade: die Kette endet mit einem Satz
    if ($S['cfg']['lang'] === 0) $L = min($L, 5);
    $L = min($L, 9);
    $g['reihe'] = $wer; $g['n'] = $L; $g['heft'] = array_fill(0, $n, []); $g['lacher'] = [];
    $S['g'] = $g; post_schritt($S);
  }
  return null;
}

// ------------------------------------------------------------------ Karriere raten
function karriere_id($id) { foreach (daten('karriere') as $c) if ($c['id'] === $id) return $c; return null; }
function karriere_runde(&$S) {
  $g = &$S['g']; $c = karriere_id($g['liste'][$g['r']]);
  $g['ph'] = 'rate'; $g['ab'] = jetzt() + 3; $g['bis'] = $g['ab'] + dauer($S, 45);
  $g['ok'] = []; $g['zu'] = []; $g['falsch'] = []; $g['plus'] = [];
  $n = count($c['s']);
  $g['takt'] = round(min(3.5, ($g['bis'] - $g['ab']) * 0.55 / max(1, $n - 1)), 2);
}
function karriere_tipp(&$S, $i, $text) {
  $g = &$S['g']; $t = jetzt();
  if ($g['ph'] !== 'rate' || $t < $g['ab'] || $t > $g['bis'] + 1) return ['zu' => 1];
  if (isset($g['ok'][$i])) return ['richtig' => 1];
  $c = karriere_id($g['liste'][$g['r']]); $x = norm($text);
  if (strlen($x) < 2) return ['kurz' => 1];
  $hit = false;
  foreach ($c['al'] as $a) if (fast_gleich($x, norm($a))) { $hit = true; break; }
  if ($hit) {
    $rest = max(0, min(1, ($g['bis'] - $t) / ($g['bis'] - $g['ab'])));
    $p = 300 + (int)(round(70 * $rest) * 10);
    if (!$g['ok']) $p += 200;
    if ($g['r'] === $g['n'] - 1) $p *= 2;
    $g['ok'][$i] = round(max(0, $t - $g['ab']), 1); $g['plus'][$i] = $p; $g['zu'][$i] = 1;
    punkte($S, $i, $p);
    if (alle_fertig($S, $g['zu'])) karriere_loesung($S);
    return ['richtig' => 1, 'plus' => $p];
  }
  $g['falsch'][] = [$i, putz($text, 28)]; if (count($g['falsch']) > 24) array_shift($g['falsch']);
  return ['falsch' => 1];
}
// Vereine und Hinweise gehen erst kurz vor ihrer Zeit hinaus: [Zahl der Vereine, Hinweisstufe]
function karriere_frei($g, $n) {
  if ($g['ph'] !== 'rate') return [$n, 2];
  $t = jetzt() + 1.3 - $g['ab']; $a = $t / ($g['bis'] - $g['ab']);
  return [max(0, min($n, (int)floor($t / $g['takt']) + 1)), $a >= 0.8 ? 2 : ($a >= 0.6 ? 1 : 0)];
}
function stufe($S) {
  $g = $S['g']; if (!$g || $g['t'] !== 'karriere' || $g['ph'] === 'ende') return 0;
  $f = karriere_frei($g, count(karriere_id($g['liste'][$g['r']])['s'])); return $f[0] * 10 + $f[1];
}
function karriere_loesung(&$S) { $S['g']['ph'] = 'loesung'; $S['g']['ab'] = jetzt(); $S['g']['bis'] = jetzt() + 11; }

// ------------------------------------------------------------------ Hoeher oder tiefer
function duelle($n) {
  $P = daten('vergleich'); $aus = []; $benutzt = []; $vorher = '';
  // Art => [Gewicht, Mindestwert, kleinster und groesster Faktor bzw. Abstand, Abstand statt Faktor]
  $A = ['peak' => [4, 8000000, 1.25, 3], 'fee' => [3, 8000000, 1.25, 3], 'caps' => [3, 40, 1.15, 2], 'ig' => [3, 10, 1.25, 3],
        'cl' => [2, 8, 1.3, 3], 'bl' => [3, 20, 1.2, 3], 'pl' => [2, 20, 1.2, 3], 'h' => [2, 150, 4, 25], 'y' => [2, 0, 400, 3000]];
  $topf = []; foreach ($A as $k => $a) for ($j = 0; $j < $a[0]; $j++) $topf[] = $k;
  $hat = []; foreach ($P as $i => $p) foreach ($A as $k => $a) if ($p['v'][$k] !== null && ($k === 'y' || $p['v'][$k] >= $a[1])) $hat[$k][] = $i;
  $zaehl = [];
  for ($v = 0; $v < 4000 && count($aus) < $n; $v++) {
    $k = $topf[mt_rand(0, count($topf) - 1)]; $a = $A[$k];
    if ($k === $vorher || (isset($zaehl[$k]) && $zaehl[$k] >= 2 + (int)($n / 8))) continue;
    $i = $hat[$k][mt_rand(0, count($hat[$k]) - 1)]; $j = $hat[$k][mt_rand(0, count($hat[$k]) - 1)];
    if ($i === $j || isset($benutzt[$i]) || isset($benutzt[$j])) continue;
    $x = $P[$i]['v'][$k]; $y = $P[$j]['v'][$k];
    if ($x === null || $y === null) continue;
    if ($k === 'h') { $d = abs($x - $y); if ($d < $a[2] || $d > $a[3]) continue; }
    elseif ($k === 'y') { $d = abs(strtotime($x . ' UTC') - strtotime($y . ' UTC')) / 86400; if ($d < $a[2] || $d > $a[3]) continue; }
    else {
      $lo = min($x, $y); $hi = max($x, $y); if ($lo < $a[1]) continue;
      // Wer noch spielt, koennte seit dem Datenstand aufgeholt haben: dann mehr Abstand verlangen
      $jung = $x < $y ? $P[$i]['act'] : $P[$j]['act'];
      $f = $hi / $lo; if ($f < $a[2] + ($jung ? 0.2 : 0) || $f > $a[3]) continue;
    }
    $aus[] = [$k, $i, $j]; $benutzt[$i] = $benutzt[$j] = 1; $vorher = $k; $zaehl[$k] = (isset($zaehl[$k]) ? $zaehl[$k] : 0) + 1;
  }
  return $aus;
}
function duell_sieger($d) {
  $P = daten('vergleich'); $x = $P[$d[1]]['v'][$d[0]]; $y = $P[$d[2]]['v'][$d[0]];
  if ($d[0] === 'y') return $x < $y ? 0 : 1;    // frueher geboren = aelter
  return $x > $y ? 0 : 1;
}
function duell_runde(&$S) {
  $g = &$S['g']; $g['ph'] = 'wahl'; $g['ab'] = jetzt() + 2; $g['bis'] = $g['ab'] + dauer($S, 12); $g['tipp'] = []; $g['plus'] = [];
}
function duell_loesung(&$S) {
  $g = &$S['g']; $w = duell_sieger($g['liste'][$g['r']]); $spanne = $g['bis'] - $g['ab'];
  foreach ($g['wer'] as $i) {
    if (isset($g['tipp'][$i]) && $g['tipp'][$i][0] === $w) {
      $s = $g['serie'][$i] = (isset($g['serie'][$i]) ? $g['serie'][$i] : 0) + 1;
      $rest = max(0, min(1, 1 - $g['tipp'][$i][1] / $spanne));
      $p = 500 + (int)(round(40 * $rest) * 10) + 100 * min($s - 1, 5);
      if ($g['r'] === $g['n'] - 1) $p *= 2;
      $g['plus'][$i] = $p; punkte($S, $i, $p);
    } else $g['serie'][$i] = 0;
  }
  $g['ph'] = 'loesung'; $g['ab'] = jetzt(); $g['bis'] = jetzt() + 8;
}

// ------------------------------------------------------------------ Schmaeh
function schmaeh_runde(&$S) {
  $g = &$S['g']; $g['ph'] = 'luege'; $g['ab'] = jetzt(); $g['bis'] = $g['ab'] + dauer($S, 75);
  $g['text'] = []; $g['tipp'] = []; $g['opt'] = []; $g['plus'] = []; $g['lacher'] = [];
}
function schmaeh_wahl(&$S) {
  $g = &$S['g']; $f = daten('fragen')['fragen'][$g['liste'][$g['r']]];
  $opt = [['x' => $f['a'], 'von' => [], 'wahr' => 1]];
  foreach ($g['text'] as $i => $t) {
    $gl = -1; foreach ($opt as $k => $o) if ($k && kern($o['x']) === kern($t)) $gl = $k;
    if ($gl >= 0) $opt[$gl]['von'][] = $i; else $opt[] = ['x' => $t, 'von' => [$i], 'wahr' => 0];
  }
  // Zu wenige Luegen beisammen: das Haus hilft mit eigenen aus
  $d = $f['d']; shuffle($d);
  while (count($opt) < 4 && $d) { $x = array_pop($d); $neu = true; foreach ($opt as $o) if (kern($o['x']) === kern($x)) $neu = false; if ($neu) $opt[] = ['x' => $x, 'von' => [], 'wahr' => 0]; }
  shuffle($opt);
  $g['opt'] = $opt; $g['ph'] = 'wahl'; $g['ab'] = jetzt(); $g['bis'] = $g['ab'] + dauer($S, 35);
}
function schmaeh_loesung(&$S) {
  $g = &$S['g']; $x = $g['r'] === $g['n'] - 1 ? 2 : 1;
  foreach ($g['tipp'] as $i => $k) {
    if ($g['opt'][$k]['wahr']) { $g['plus'][$i] = (isset($g['plus'][$i]) ? $g['plus'][$i] : 0) + 1000 * $x; punkte($S, $i, 1000 * $x); }
    else foreach ($g['opt'][$k]['von'] as $j) { $g['plus'][$j] = (isset($g['plus'][$j]) ? $g['plus'][$j] : 0) + 500 * $x; punkte($S, $j, 500 * $x); }
  }
  // Reihenfolge der Aufloesung: erst Luegen mit Opfern, zum Schluss die Wahrheit
  $z = []; foreach ($g['tipp'] as $k) $z[$k] = (isset($z[$k]) ? $z[$k] : 0) + 1;
  $folge = []; asort($z); foreach ($z as $k => $n) if (!$g['opt'][$k]['wahr']) $folge[] = $k;
  foreach ($g['opt'] as $k => $o) if ($o['wahr']) $folge[] = $k;
  $g['folge'] = $folge; $g['ph'] = 'loesung'; $g['ab'] = jetzt(); $g['bis'] = $g['ab'] + count($folge) * 4 + 10;
}

// ------------------------------------------------------------------ Stille Post
function post_schritt(&$S) {
  $g = &$S['g']; $g['ph'] = 'spiel'; $g['ab'] = jetzt(); $g['fertig'] = [];
  $g['bis'] = $g['ab'] + dauer($S, $g['r'] === 0 ? 60 : ($g['r'] % 2 ? 90 : 45));
}
function post_heft($g, $i) { $k = array_search($i, $g['reihe'], true); if ($k === false) return null; $n = count($g['reihe']); return (($k - $g['r']) % $n + $n) % $n; }
function post_weiter(&$S) {
  $g = &$S['g']; $n = count($g['reihe']); $zeichnen = $g['r'] % 2 === 1;
  for ($h = 0; $h < $n; $h++) if (count($g['heft'][$h]) <= $g['r']) {
    // Nichts abgegeben: leeres Blatt oder ein Satz vom Haus, damit die Kette nicht reisst
    $i = $g['reihe'][($h + $g['r']) % $n];
    if ($zeichnen) $g['heft'][$h][] = ['p' => $i, 'b' => null];
    else { $x = daten('fragen')['saetze']; $g['heft'][$h][] = ['p' => $i, 's' => $x[mt_rand(0, count($x) - 1)], 'haus' => 1]; }
  }
  if ($g['r'] + 1 < $g['n']) { $g['r']++; post_schritt($S); }
  else { $g['ph'] = 'album'; $g['ab'] = jetzt(); $g['bis'] = null; $g['hi'] = 0; $g['bi'] = 0; }
}
function bild_ok($b) {
  // Striche: [Farbe, Breite, x, y, dx, dy, ...]; Fuellen: ["f", Farbe, x, y]
  if (!is_array($b) || count($b) > 1500) return false;
  $n = 0;
  foreach ($b as $s) {
    if (!is_array($s) || count($s) < 4) return false;
    foreach ($s as $k => $v) { if ($k === 0 && $v === 'f') continue; if (!is_int($v) || $v < -1100 || $v > 1100) return false; }
    $n += count($s);
  }
  return $n <= 30000;
}

// ------------------------------------------------------------------ Ablauf
function schluss(&$S) {
  $g = &$S['g']; $g['ph'] = 'ende'; $g['ab'] = jetzt(); $g['bis'] = null;
  // Abendwertung: 5, 3, 2 und fuer alle anderen 1; Gleichstand bekommt dasselbe
  $w = []; $gl = [];
  foreach ($g['wer'] as $i) if (empty($S['sp'][$i]['weg'])) $w[$i] = isset($g['pkt'][$i]) ? $g['pkt'][$i] : 0;
  arsort($w); $g['rang'] = array_keys($w); $platz = 0; $k = 0; $alt = null;
  foreach ($w as $i => $p) {
    $k++; if ($p !== $alt) { $platz = $k; $alt = $p; }
    $a = $p <= 0 ? 0 : ($platz === 1 ? 5 : ($platz === 2 ? 3 : ($platz === 3 ? 2 : 1)));
    $g['abend'][$i] = $a; if (isset($S['sp'][$i])) $S['sp'][$i]['abend'] += $a;
  }
}
function weiter(&$S) {
  $g = &$S['g'];
  if ($g['t'] === 'post') {
    if ($g['ph'] === 'spiel') return;
    if ($g['ph'] === 'album') {
      if ($g['bi'] + 1 < count($g['heft'][$g['hi']])) $g['bi']++;
      elseif ($g['hi'] + 1 < count($g['heft'])) { $g['hi']++; $g['bi'] = 0; }
      else {
        foreach ($g['lacher'] as $k => $l) { $a = explode('-', $k); $i = $g['heft'][(int)$a[0]][(int)$a[1]]['p']; punkte($S, $i, count($l)); }
        schluss($S);
      }
    }
    return;
  }
  if ($g['ph'] === 'loesung') {
    if ($g['r'] + 1 >= $g['n']) { schluss($S); return; }
    $g['r']++;
    if ($g['t'] === 'karriere') karriere_runde($S); elseif ($g['t'] === 'duell') duell_runde($S); else schmaeh_runde($S);
  }
}
// Fristen pruefen. Gibt true zurueck, wenn sich etwas geaendert hat.
function tick(&$S) {
  if (!$S['g']) return false;
  $g = &$S['g']; $t = jetzt(); $f = isset($g['bis']) ? $g['bis'] : null;
  if ($g['t'] === 'post' && $g['ph'] === 'spiel') {
    if ($t > $f + GNADE || alle_fertig($S, $g['fertig'])) { post_weiter($S); return true; }
    return false;
  }
  if ($g['t'] === 'karriere' && $g['ph'] === 'rate') { if ($t > $f + 1 || alle_fertig($S, $g['zu'])) { karriere_loesung($S); return true; } return false; }
  if ($g['t'] === 'duell' && $g['ph'] === 'wahl') { if ($t > $f + 0.7 || alle_fertig($S, $g['tipp'])) { duell_loesung($S); return true; } return false; }
  if ($g['t'] === 'schmaeh' && $g['ph'] === 'luege') { if ($t > $f + GNADE || alle_fertig($S, $g['text'])) { schmaeh_wahl($S); return true; } return false; }
  if ($g['t'] === 'schmaeh' && $g['ph'] === 'wahl') { if ($t > $f + 0.7 || alle_fertig($S, $g['tipp'])) { schmaeh_loesung($S); return true; } return false; }
  if ($g['ph'] === 'loesung' && $f !== null && $t > $f) { weiter($S); return true; }
  return false;
}
function faellig($S) {
  if (!$S['g'] || !isset($S['g']['bis']) || $S['g']['bis'] === null) return false;
  if (jetzt() > $S['g']['bis'] + ($S['g']['ph'] === 'rate' ? 1 : 0)) return true;
  $g = $S['g'];
  // Fehlt nur noch jemand, der inzwischen weg ist, soll die Runde nicht auf die Uhr warten
  $f = $g['ph'] === 'spiel' ? $g['fertig'] : ($g['ph'] === 'rate' ? $g['zu'] : ($g['ph'] === 'luege' ? $g['text'] : ($g['ph'] === 'wahl' ? $g['tipp'] : null)));
  return $f !== null && count($f) > 0 && alle_fertig($S, $f);
}

// ------------------------------------------------------------------ Was ein Geraet sehen darf
function spieler_da(&$S, $i) {
  if ($S['g'] && $S['g']['t'] !== 'post' && !in_array($i, $S['g']['wer'], true)) { $S['g']['wer'][] = $i; if (!isset($S['g']['pkt'][$i])) $S['g']['pkt'][$i] = 0; }
}
function karte($i) { $p = daten('vergleich')[$i]; return ['n' => $p['n'], 'c' => $p['c'], 't' => $p['t'], 'nat' => $p['nat']]; }
function sicht($S, $ich) {
  $sp = [];
  foreach ($S['sp'] as $i => $p) if (empty($p['weg'])) $sp[] = ['id' => $i, 'n' => $p['n'], 'f' => $p['f'], 'abend' => $p['abend'], 'da' => ist_da($S, $i)];
  $r = ['v' => $S['v'], 'code' => $S['code'], 'ich' => $ich, 'host' => leiter($S), 'sp' => $sp, 'cfg' => $S['cfg'], 'nr' => $S['nr'], 'g' => null];
  // Wer mitten im Spiel geht, soll in Heften und Wertungen trotzdem beim Namen genannt werden
  $r['ex'] = []; foreach ($S['sp'] as $i => $p) if (!empty($p['weg'])) $r['ex'][] = ['id' => $i, 'n' => $p['n'], 'f' => $p['f'], 'abend' => 0, 'da' => false];
  if (!$S['g']) return $r;
  $g = $S['g'];
  $o = ['t' => $g['t'], 'ph' => $g['ph'], 'r' => $g['r'], 'n' => $g['n'], 'ab' => $g['ab'], 'bis' => $g['bis'], 'wer' => $g['wer'], 'pkt' => (object)$g['pkt']];
  if (isset($g['abend'])) $o['abend'] = (object)$g['abend'];
  if (isset($g['rang'])) $o['rang'] = $g['rang'];
  if (isset($g['plus'])) $o['plus'] = (object)$g['plus'];
  if ($g['t'] === 'karriere' && $g['ph'] !== 'ende') {
    $c = karriere_id($g['liste'][$g['r']]);
    $f = karriere_frei($g, count($c['s'])); $o['s'] = array_slice($c['s'], 0, $f[0]); $o['sn'] = count($c['s']); $o['stufe'] = $f[0] * 10 + $f[1]; $o['takt'] = $g['takt']; $o['ok'] = (object)$g['ok']; $o['zu'] = array_keys($g['zu']); $o['falsch'] = $g['falsch'];
    $o['tip'] = [];
    if ($f[1] > 0) { $o['tip']['nat'] = $c['nat']; $o['tip']['pos'] = $c['pos']; }
    if ($f[1] > 1) $o['tip']['mask'] = preg_replace('/(?<=\S)[^\s\-\'„“()]/u', '_', trim(preg_replace('/\s*\(.*\)|„.*?“\s*/u', '', $c['n'])));
    if ($g['ph'] === 'loesung') $o['l'] = ['n' => $c['n'], 'y' => $c['y'], 'nat' => $c['nat'], 'pos' => $c['pos'], 'caps' => $c['caps']];
  }
  if ($g['t'] === 'duell' && $g['ph'] !== 'ende') {
    $d = $g['liste'][$g['r']]; $o['art'] = $d[0]; $o['k'] = [karte($d[1]), karte($d[2])];
    $o['fertig'] = array_keys($g['tipp']); $o['mein'] = $ich !== null && isset($g['tipp'][$ich]) ? $g['tipp'][$ich][0] : null;
    if ($g['ph'] === 'loesung') { $P = daten('vergleich'); $o['w'] = [$P[$d[1]]['v'][$d[0]], $P[$d[2]]['v'][$d[0]]]; $o['sieg'] = duell_sieger($d);
      $x = []; foreach ($g['tipp'] as $i => $y) $x[$i] = $y[0]; $o['tipp'] = (object)$x; $o['serie'] = (object)$g['serie']; }
  }
  if ($g['t'] === 'schmaeh' && $g['ph'] !== 'ende') {
    $f = daten('fragen')['fragen'][$g['liste'][$g['r']]]; $o['q'] = $f['q'];
    if ($g['ph'] === 'luege') { $o['fertig'] = array_keys($g['text']); $o['mein'] = $ich !== null && isset($g['text'][$ich]) ? $g['text'][$ich] : null; }
    if ($g['ph'] === 'wahl') {
      $o['opt'] = []; foreach ($g['opt'] as $k => $x) $o['opt'][] = ['x' => $x['x'], 'mein' => $ich !== null && in_array($ich, $x['von'], true)];
      $o['fertig'] = array_keys($g['tipp']); $o['mein'] = $ich !== null && isset($g['tipp'][$ich]) ? $g['tipp'][$ich] : null;
    }
    if ($g['ph'] === 'loesung') { $o['opt'] = $g['opt']; $o['tipp'] = (object)$g['tipp']; $o['folge'] = $g['folge']; $o['info'] = $f['i']; $o['lacher'] = (object)$g['lacher']; }
  }
  if ($g['t'] === 'post') {
    $o['fertig'] = $g['ph'] === 'spiel' ? array_keys($g['fertig']) : [];
    if ($g['ph'] === 'spiel') {
      $h = $ich === null ? null : post_heft($g, $ich);
      $o['auf'] = null;
      if ($h !== null) {
        $o['auf'] = $g['r'] === 0 ? ['a' => 'satz'] : ($g['r'] % 2 ? ['a' => 'bild'] : ['a' => 'deuten']);
        if ($g['r'] > 0) { $e = $g['heft'][$h][$g['r'] - 1]; if (isset($e['s'])) $o['auf']['s'] = $e['s']; else $o['auf']['b'] = $e['b']; }
        else { $x = daten('fragen')['saetze']; $o['auf']['idee'] = []; mt_srand($S['nr'] * 97 + $ich * 13); for ($k = 0; $k < 6; $k++) $o['auf']['idee'][] = $x[mt_rand(0, count($x) - 1)]; mt_srand(); }
      }
    } else {
      $o['hi'] = isset($g['hi']) ? $g['hi'] : 0; $o['bi'] = isset($g['bi']) ? $g['bi'] : 0; $o['lacher'] = (object)$g['lacher'];
      $o['heft'] = [];
      foreach ($g['heft'] as $h => $x) {
        if ($g['ph'] === 'ende' || $h < $o['hi']) $o['heft'][] = $x;
        elseif ($h === $o['hi']) $o['heft'][] = array_slice($x, 0, $o['bi'] + 1);
      }
      $o['hefte'] = count($g['heft']);
    }
  }
  $r['g'] = $o;
  return $r;
}
function anwesend_kurz($S) { return ['da' => anwesend($S), 'host' => leiter($S)]; }

// ------------------------------------------------------------------ Aufruf
$roh = file_get_contents('php://input', false, null, 0, 400000);
$in = json_decode($roh, true);
if (!is_array($in)) {
  $ok = basis_da();
  raus(['ok' => $ok, 'spiel' => 'Stammtisch-Gaudi', 'schreibbar' => $ok, 'php' => PHP_VERSION, 'karrieren' => count(daten('karriere')), 'vergleiche' => count(daten('vergleich')), 'fragen' => count(daten('fragen')['fragen'])]);
}
$a = isset($in['a']) && is_string($in['a']) ? $in['a'] : '';
$tok = isset($in['tok']) && is_string($in['tok']) ? $in['tok'] : '';

function gesicht($f) {
  $r = []; if (!is_array($f)) $f = [];
  for ($k = 0; $k < 6; $k++) $r[] = isset($f[$k]) ? zahl($f[$k], 0, 99, 0) : 0;
  return $r;
}
function neuer(&$S, $in) {
  $n = putz(isset($in['name']) ? $in['name'] : '', 14);
  if ($n === '') fehler('Trag zuerst deinen Namen ein.', 'name');
  $aktiv = 0; foreach ($S['sp'] as $i => $p) if (empty($p['weg'])) {
    $aktiv++; if ($p['n'] !== $n && (norm($p['n']) !== norm($n) || norm($n) === '')) continue;
    fehler('„' . $n . '“ gibt es in dieser Runde schon. Nimm einen anderen Namen. Bist du das selbst, hol dir am anderen Gerät im Menü deinen eigenen Link.', 'name'); }
  if ($aktiv >= MAXSPIELER) fehler('Die Runde ist voll (' . MAXSPIELER . ' Leute).', 'voll');
  $tok = bin2hex(random_bytes(12));
  $S['sp'][] = ['n' => $n, 'f' => gesicht(isset($in['f']) ? $in['f'] : null), 'tok' => $tok, 'abend' => 0];
  end($S['sp']); $id = key($S['sp']);
  @touch(da_datei($S, $id));
  spieler_da($S, $id);
  return [$id, $tok];
}

if ($a === 'neu') {
  if (!basis_da()) fehler('Der Server darf in api/party-daten nicht schreiben. Schreibrechte für den Ordner api prüfen.', 'rechte');
  if (aufraeumen() > 60) fehler('Gerade sind zu viele Runden offen. Probier es später noch einmal.', 'voll');
  $abc = 'ABCDEFGHJKLMNPRSTUVWXZ'; $code = '';
  for ($v = 0; $v < 50; $v++) {
    $c = ''; for ($k = 0; $k < 4; $k++) $c .= $abc[random_int(0, strlen($abc) - 1)];
    if (@mkdir(pfad($c), 0777)) { $code = $c; break; }
  }
  if ($code === '') fehler('Die Runde ließ sich nicht anlegen. Schreibrechte für den Ordner api prüfen.', 'rechte');
  $S = ['v' => 1, 'code' => $code, 'host' => 0, 'nr' => 0, 'sp' => [], 'g' => null,
        'cfg' => ['tempo' => 1, 'runden' => 8, 'auswahl' => 'mix', 'lang' => 1]];
  $sp = null;
  $n = putz(isset($in['name']) ? $in['name'] : '', 14);
  if ($n === '') { raum_weg(pfad($code)); fehler('Trag zuerst deinen Namen ein.', 'name'); }
  $sp = neuer($S, $in);
  if (!schreib(pfad($code) . '/stand.php', $S)) { raum_weg(pfad($code)); fehler('Der Server konnte nichts speichern. Ist der Webspace voll?', 'rechte'); }
  raus(['ok' => true, 'tok' => $sp[1], 'z' => jetzt(), 'S' => sicht($S, $sp[0])]);
}

$code = isset($in['code']) && is_string($in['code']) ? strtoupper($in['code']) : '';
if (!code_ok($code) || !is_file(pfad($code) . '/stand.php')) fehler('Diese Runde gibt es nicht (mehr). Stimmt der Code?', 'raum');
$datei = pfad($code) . '/stand.php';

if ($a === 'bild') {
  $id = isset($in['id']) && is_string($in['id']) ? $in['id'] : '';
  if (!preg_match('/^\d{1,4}-\d{1,2}-\d{1,2}$/', $id)) fehler('Bild fehlt.', 'bild');
  $S = lies($datei); $teil = array_map('intval', explode('-', $id));
  $ich = $S ? wer($S, $tok) : null; $g = $S ? $S['g'] : null; $darf = false;
  if ($g && $g['t'] === 'post' && $teil[0] === $S['nr']) {
    if ($g['ph'] === 'ende') $darf = true;
    elseif ($g['ph'] === 'album') $darf = $teil[1] < $g['hi'] || ($teil[1] === $g['hi'] && $teil[2] <= $g['bi']);
    elseif ($ich !== null && post_heft($g, $ich) === $teil[1] && $teil[2] === $g['r'] - 1) $darf = true;
  }
  $b = $darf ? lies(pfad($code) . '/bild-' . $id . '.php') : null;
  if ($b === null) fehler('Bild fehlt.', 'bild');
  raus(['ok' => true, 'b' => $b]);
}

if ($a === 'stand') {
  // Haeufigster Aufruf: ohne Sperre lesen, nur bei faelliger Frist in den gesperrten Teil
  $S = lies($datei);
  if ($S) {
    $ich = wer($S, $tok);
    if ($tok !== '' && $ich === null) fehler('Du bist nicht mehr in dieser Runde.', 'raus');
    if ($ich !== null) @touch(da_datei($S, $ich));
    $fehlt = $ich !== null && $S['g'] && $S['g']['t'] !== 'post' && $S['g']['ph'] !== 'ende' && !in_array($ich, $S['g']['wer'], true);
    if (!$fehlt && !faellig($S)) {
      if (isset($in['v']) && $in['v'] === $S['v'] && (isset($in['st']) ? $in['st'] : 0) === stufe($S)) raus(['ok' => true, 'z' => jetzt(), 'v' => $S['v']] + anwesend_kurz($S));
      raus(['ok' => true, 'z' => jetzt(), 'S' => sicht($S, $ich)]);
    }
  }
}

$h = @fopen(pfad($code) . '/sperre.php', 'c');
if (!$h || !flock($h, LOCK_EX)) fehler('Der Server ist gerade beschäftigt.', 'sperre');
$S = lies($datei);
if (!$S) fehler('Diese Runde lässt sich nicht mehr lesen. Macht bitte eine neue auf.', 'raum');
$antwort = []; $neu = false;

if ($a === 'rein') {
  $ich = wer($S, $tok);
  if ($ich === null) { $sp = neuer($S, $in); $ich = $sp[0]; $antwort['tok'] = $sp[1]; $neu = true; }
  @touch(da_datei($S, $ich));
} else {
  $ich = wer($S, $tok);
  if ($tok !== '' && $ich === null) fehler('Du bist nicht mehr in dieser Runde.', 'raus');
  if ($ich !== null) @touch(da_datei($S, $ich));
}
if (tick($S)) $neu = true;
if ($ich !== null && $S['g'] && $S['g']['t'] !== 'post' && $S['g']['ph'] !== 'ende' && !in_array($ich, $S['g']['wer'], true)) { spieler_da($S, $ich); $neu = true; }
$chef = $ich !== null && leiter($S) === $ich;
$g = $S['g'];
// Aktionen nennen Spielnummer, Runde und Abschnitt, damit verspaetete Eingaben nicht in die naechste Runde rutschen
$passt = $g && isset($in['nr'], $in['r'], $in['ph']) && $in['nr'] === $S['nr'] && $in['r'] === $g['r'] && $in['ph'] === $g['ph'];
$dabei = $ich !== null && $g && in_array($ich, $g['wer'], true);

$spaet = in_array($a, ['tipp', 'passe', 'text', 'male'], true) && !$passt;
if ($a === 'cfg' && $chef && !$g && isset($in['cfg']) && is_array($in['cfg'])) {
  $c = $in['cfg'] + $S['cfg'];
  $S['cfg'] = ['tempo' => zahl($c['tempo'], 0, 2, 1), 'runden' => zahl($c['runden'], 3, 15, 8), 'lang' => zahl($c['lang'], 0, 1, 1),
               'auswahl' => in_array($c['auswahl'], ['mix', 'stars', 'at', 'kenner'], true) ? $c['auswahl'] : 'mix'];
  $neu = true;
} elseif ($a === 'start') {
  if (!$chef) fehler('Starten kann nur, wer die Runde leitet.', 'chef');
  if ($g && $g['ph'] !== 'ende') fehler('Es läuft schon ein Spiel.', 'laeuft');
  $f = start_spiel($S, isset($in['was']) ? $in['was'] : '');
  if ($f) fehler($f, 'start');
  $neu = true;
} elseif ($a === 'lobby' && $chef && $g) {
  foreach ((array)glob(pfad($code) . '/bild-*.php') as $x) @unlink($x);
  $S['g'] = null; $neu = true;
} elseif ($a === 'weiter' && $passt && $ich !== null) {
  $vorleser = $g['t'] === 'post' && $g['ph'] === 'album' && $g['reihe'][$g['hi']] === $ich;
  $stelle = $g['t'] !== 'post' || (isset($in['hi'], $in['bi']) && $in['hi'] === $g['hi'] && $in['bi'] === $g['bi']);
  if (($chef || $vorleser) && $stelle && $g['ph'] !== 'ende') { weiter($S); $neu = true; }
} elseif ($a === 'raus' && $ich !== null) {
  $S['sp'][$ich]['weg'] = 1; $S['sp'][$ich]['tok'] = ''; @unlink(da_datei($S, $ich)); if ($S['host'] === $ich) $S['host'] = leiter($S); $neu = true; $antwort['weg'] = 1;
} elseif ($a === 'kick' && $chef && isset($in['wen']) && is_int($in['wen']) && isset($S['sp'][$in['wen']]) && $in['wen'] !== $ich) {
  $S['sp'][$in['wen']]['weg'] = 1; $S['sp'][$in['wen']]['tok'] = ''; @unlink(da_datei($S, $in['wen'])); $neu = true;
} elseif ($a === 'tipp' && $passt && $dabei) {
  if ($g['t'] === 'duell' && $g['ph'] === 'wahl' && jetzt() < $g['ab'] - 0.3) fehler('Einen Augenblick noch.', 'zu_frueh');
  if ($g['t'] === 'karriere') { $antwort += karriere_tipp($S, $ich, isset($in['x']) ? (string)$in['x'] : ''); $neu = true; }
  elseif ($g['t'] === 'duell' && $g['ph'] === 'wahl' && jetzt() >= $g['ab'] - 0.3 && isset($in['x']) && ($in['x'] === 0 || $in['x'] === 1) && !isset($g['tipp'][$ich])) {
    $S['g']['tipp'][$ich] = [$in['x'], round(max(0, jetzt() - $g['ab']), 2)]; if (alle_fertig($S, $S['g']['tipp'])) duell_loesung($S); $neu = true;
  } elseif ($g['t'] === 'schmaeh' && $g['ph'] === 'wahl' && isset($in['x']) && is_int($in['x']) && isset($g['opt'][$in['x']])) {
    if (in_array($ich, $g['opt'][$in['x']]['von'], true)) fehler('Das ist dein eigener Schmäh.', 'eigen');
    $S['g']['tipp'][$ich] = $in['x']; if (alle_fertig($S, $S['g']['tipp'])) schmaeh_loesung($S); $neu = true;
  }
} elseif ($a === 'passe' && $passt && $dabei && $g['t'] === 'karriere' && $g['ph'] === 'rate') {
  $S['g']['zu'][$ich] = 1; if (alle_fertig($S, $S['g']['zu'])) karriere_loesung($S); $neu = true;
} elseif ($a === 'text' && $passt && $dabei) {
  if ($g['t'] === 'schmaeh' && $g['ph'] === 'luege') {
    $t = putz(isset($in['x']) ? $in['x'] : '', 60); $f = daten('fragen')['fragen'][$g['liste'][$g['r']]];
    if ($t === '') fehler('Schreib etwas hinein.', 'leer');
    if (fast_gleich(kern($t), kern($f['a']))) fehler('Hoppla, das ist die richtige Antwort! Erfinde etwas anderes und behalt es für dich.', 'wahr');
    $S['g']['text'][$ich] = $t; if (alle_fertig($S, $S['g']['text'])) schmaeh_wahl($S); $neu = true;
  } elseif ($g['t'] === 'post' && $g['ph'] === 'spiel' && $g['r'] % 2 === 0) {
    $k = post_heft($g, $ich); $t = putz(isset($in['x']) ? $in['x'] : '', 90);
    if ($t === '') fehler('Schreib etwas hinein.', 'leer');
    if ($k !== null) { $S['g']['heft'][$k][$g['r']] = ['p' => $ich, 's' => $t]; $S['g']['fertig'][$ich] = 1; if (alle_fertig($S, $S['g']['fertig'])) post_weiter($S); $neu = true; }
  }
} elseif ($a === 'male' && $passt && $dabei && $g['t'] === 'post' && $g['ph'] === 'spiel' && $g['r'] % 2 === 1) {
  $k = post_heft($g, $ich); $b = isset($in['b']) ? $in['b'] : null;
  if (!bild_ok($b)) fehler('Die Zeichnung ist zu groß geworden. Mach ein paar Striche rückgängig.', 'bild');
  if ($k !== null) {
    $id = null;
    if ($b) { $id = $S['nr'] . '-' . $k . '-' . $g['r']; if (!schreib(pfad($code) . '/bild-' . $id . '.php', $b)) fehler('Die Zeichnung ließ sich nicht speichern.', 'rechte'); }
    $S['g']['heft'][$k][$g['r']] = ['p' => $ich, 'b' => $id]; $S['g']['fertig'][$ich] = 1; if (alle_fertig($S, $S['g']['fertig'])) post_weiter($S); $neu = true;
  }
} elseif ($a === 'lach' && $g && $ich !== null && isset($in['x'], $in['nr']) && is_string($in['x']) && $in['nr'] === $S['nr']) {
  $x = $in['x']; $gut = false;
  if ($g['t'] === 'post' && $g['ph'] === 'album' && preg_match('/^(\d{1,2})-(\d{1,2})$/', $x, $m)) {
    $m[1] = (int)$m[1]; $m[2] = (int)$m[2]; $x = $m[1] . '-' . $m[2];
    $gut = ($m[1] < $g['hi'] || ($m[1] === $g['hi'] && $m[2] <= $g['bi'])) && isset($g['heft'][$m[1]][$m[2]]) && $g['heft'][$m[1]][$m[2]]['p'] !== $ich && empty($g['heft'][$m[1]][$m[2]]['haus']);
  }
  if ($g['t'] === 'schmaeh' && $g['ph'] === 'loesung' && preg_match('/^\d{1,2}$/', $x) && isset($g['opt'][(int)$x]) && $g['opt'][(int)$x]['von'] && !in_array($ich, $g['opt'][(int)$x]['von'], true)) { $gut = true; $x = 'o' . (int)$x; }
  if ($gut) {
    $l = isset($g['lacher'][$x]) ? $g['lacher'][$x] : [];
    if (!in_array($ich, $l, true)) {
      $l[] = $ich; $S['g']['lacher'][$x] = $l; $neu = true;
      if ($g['t'] === 'schmaeh') foreach ($g['opt'][(int)substr($x, 1)]['von'] as $j) {
        $p = $g['r'] === $g['n'] - 1 ? 200 : 100; punkte($S, $j, $p);
        $S['g']['plus'][$j] = (isset($S['g']['plus'][$j]) ? $S['g']['plus'][$j] : 0) + $p;
      }
    }
  }
}

if ($neu) { $S['v']++; if (!schreib($datei, $S)) fehler('Der Server konnte nichts speichern. Ist der Webspace voll?', 'rechte'); }
flock($h, LOCK_UN); fclose($h);
if ($spaet) raus(['ok' => false, 'code' => 'veraltet', 'fehler' => 'Das war leider zu spät.', 'z' => jetzt(), 'S' => sicht($S, $ich)]);
raus(['ok' => true, 'z' => jetzt(), 'S' => sicht($S, isset($antwort['weg']) ? null : $ich)] + $antwort);
