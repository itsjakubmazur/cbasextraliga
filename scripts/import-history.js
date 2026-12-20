#!/usr/bin/env node
// Doplnění archivního ročníku (historicke_rocniky) z czechbadminton.cz.
//
//   node scripts/import-history.js 2024/25 [--dry-run]
//
// Používá stejnou logiku jako auto-sync (párování s ručně zapsanými zápasy,
// aliasy týmů, přeskočení zápasů s varováním, nic se nemaže), jen zapisuje do
// data.historicke_rocniky[<ročník>] a podle api/_lib/historyConfig.json.
// Loga klubů nemění. Zápasy, které svaz nikdy neschválil ("Čeká na schválení"),
// se u archivu berou jako konečné - příznak neschvaleno se nezapisuje. Bere i utkání,
// která svaz nechal ve stavu "Odehráno" (nikdy neuzavřená, ale s kompletními zápasy).
const fs = require('fs');
const path = require('path');
const { syncSoutez, renderIssue, SOUTEZE } = require('./auto-sync');
const historyConfig = require('../api/_lib/historyConfig.json');

const DATA_PATH = path.join(__dirname, '..', 'badminton-data.json');

async function main() {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes('--dry-run');
  const rocnik = argv.find((a) => !a.startsWith('--'));
  const configs = historyConfig[rocnik];
  if (!configs) throw new Error(`Ročník "${rocnik}" není v api/_lib/historyConfig.json`);

  const original = fs.readFileSync(DATA_PATH, 'utf8');
  const data = JSON.parse(original);
  if (rocnik === data.rocnik) throw new Error(`${rocnik} je aktuální ročník - ten synchronizuje scripts/auto-sync.js`);
  data.historicke_rocniky = data.historicke_rocniky || {};
  const target = data.historicke_rocniky[rocnik];
  if (!target) throw new Error(`Ročník ${rocnik} v historicke_rocniky není - nejdřív ho založ (s konfigurací) v adminu`);
  target.zapasy = target.zapasy || {};
  target.tymy = target.tymy || {};

  const report = { souteze: [], errors: [] };
  for (const soutez of SOUTEZE) {
    if (!configs[soutez]) continue;
    try {
      await syncSoutez(data, soutez, report, { config: configs[soutez], target, logos: false, includePlayed: true });
    } catch (err) {
      report.errors.push(`${soutez}: ${err.message || err}`);
    }
  }
  Object.values(target.zapasy).forEach((list) => list.forEach((z) => delete z.neschvaleno));

  const changed = JSON.stringify(JSON.parse(original)) !== JSON.stringify(data);
  console.log(`## Import ${rocnik}${dryRun ? ' (dry-run)' : ''}\n`);
  console.log('| Soutěž | Utkání | Nové | Změněné | Beze změny | Přeskočeno | Zmizelé | Nové týmy | Soupisky |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  report.souteze.forEach((r) => {
    console.log(`| ${r.soutez} | ${r.matchCount} | ${r.applied.new} | ${r.applied.changed} | ${r.unchanged} | ${r.skipped.length} | ${r.removed.length} | ${r.newTeams.join(', ') || '—'} | ${r.soupisky} |`);
  });
  report.errors.forEach((e) => console.log(`❌ ${e}`));
  const issue = renderIssue({ ...report, blocked: null });
  if (issue) console.log('\n' + issue);

  if (changed && !dryRun) {
    fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
    console.log('✅ badminton-data.json aktualizován.');
  } else {
    console.log(changed ? '➡ Soubor by se změnil.' : 'Žádná změna dat.');
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
