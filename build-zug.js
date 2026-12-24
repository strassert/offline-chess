#!/usr/bin/env node
/*
 * build-zug.js — baut die Einzeldatei-App `zug.html` („Tobias fährt Zug“) aus `zug-quelle/`.
 *
 *   node build-zug.js                 # schreibt zug.html neben dieses Skript
 *   node build-zug.js probe.html      # schreibt woandershin, zum Ausprobieren
 *
 * Holt three.js (3D-Bibliothek, MIT), die Schrift "M PLUS Rounded 1c"
 * (SIL Open Font License 1.1) und esbuild per npm in einen temporären Ordner
 * und bettet alles ein. Die fertige Datei lädt nichts mehr nach.
 * Liegen die Pakete schon irgendwo, spart ZUG_PAKETE=/pfad/node_modules das Laden.
 *
 * Braucht Node 18+, npm und Internet - nur zum Bauen, nicht zum Spielen.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execSync } = require("child_process");

const PAKETE = ["three@0.187.0", "@fontsource/m-plus-rounded-1c@5", "esbuild@0.28.2"];
const QUELLE = path.join(__dirname, "zug-quelle");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zug-"));

function ersetze(text, alt, neu) {
  if (text.split(alt).length !== 2) throw new Error("Nicht genau einmal gefunden: " + alt);
  return text.split(alt).join(neu);
}

try {
  if (process.env.ZUG_PAKETE) fs.symlinkSync(path.resolve(process.env.ZUG_PAKETE), path.join(tmp, "node_modules"));
  else {
    fs.writeFileSync(path.join(tmp, "package.json"), '{"private":true}');
    execSync("npm install --no-audit --no-fund " + PAKETE.join(" "), { cwd: tmp, stdio: "inherit" });
  }
  const mod = path.join(tmp, "node_modules");

  // Arbeitskopie, in der three.js aus dem Paket statt aus dem Netz kommt
  const arbeit = path.join(tmp, "quelle");
  fs.cpSync(QUELLE, arbeit, { recursive: true });
  fs.writeFileSync(path.join(arbeit, "js", "three.js"), 'export * from "three";\n');

  const js = require(path.join(mod, "esbuild")).buildSync({
    entryPoints: [path.join(arbeit, "js", "main.js")],
    bundle: true, minify: true, format: "iife", target: "es2022", legalComments: "inline", write: false,
  }).outputFiles[0].text.replace(/<\/script/g, "<\\/script").replace(/<!--/g, "<\\!--");

  const schrift = [800, 900].map((w) => {
    const datei = path.join(mod, "@fontsource", "m-plus-rounded-1c", "files", "m-plus-rounded-1c-latin-" + w + "-normal.woff2");
    return "@font-face{font-family:'M PLUS Rounded 1c';font-weight:" + w + ";src:url(data:font/woff2;base64," +
      fs.readFileSync(datei).toString("base64") + ") format('woff2')}";
  }).join("");

  let html = fs.readFileSync(path.join(QUELLE, "index.html"), "utf8").replace(/\r\n/g, "\n")
    .replace(/<link rel="preconnect"[^>]*>\n/g, "")
    .replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>\n/g, "");
  const i = html.indexOf("<style>");
  html = html.slice(0, i) + "<style>\n/* Schrift: Rounded M+ Project, SIL Open Font License 1.1 */\n" + schrift + "\n" + html.slice(i + 7);
  html = ersetze(html, '<script type="module" src="js/main.js"></script>', "<script>\n" + js + "\n</script>");
  if (/(src|href)="https?:/.test(html)) throw new Error("Es wird noch etwas aus dem Netz geladen.");

  const out = path.resolve(process.argv[2] || path.join(__dirname, "zug.html"));
  fs.writeFileSync(out, html);
  console.log("✔ gebaut:", out, fs.statSync(out).size, "Bytes");
} catch (e) {
  console.error("✖ Fehler:", e.message); process.exitCode = 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
