// roundName z czechbadminton.cz API -> kolo v badminton-data.json
//
// Regulérní sezóna: API vrací čisté číslo jako string ("1", "2", ...) -> kolo "1.", "2.", ...
// (ověřeno curlem proti soutěži "Základní část").
//
// Play-off: API vrací český název kola -> převádí se na kódy, které web zná
// z js/statistics.js (playoffKoloNazev, řádky 54-58): QF/SF/F/P5/3M/RR.
const PLAYOFF_ROUND_MAP = {
  'čtvrtfinále': 'QF',
  'čvrtfinále': 'QF', // preklep primo v API (1. liga play-off 2025/26)
  'semifinále': 'SF',
  'finále': 'F',
  'o 5. místo': 'P5',
  'o pořadí': 'P5', // 1. liga play-off: porazeni ze ctvrtfinale (rucne se zapisovalo jako P5)
  'o 3. místo': '3M',
  '0 3. místo': '3M', // preklep primo v API (2021/22)
  'baráž': 'RR',
};

function normalize(str) {
  return String(str || '').trim().toLowerCase();
}

/**
 * Vrátí kolo ve formátu webu, nebo null pokud roundName nejde rozpoznat
 * (volající musí takový zápas označit jako "vyžaduje ruční doplnění kola",
 * nikdy nehádat).
 */
function mapRound(roundName) {
  const normalized = normalize(roundName);
  if (!normalized) return null;
  // "1", ale i "1.kolo" / "1. kolo" (starší ročníky, např. 2024/25)
  const cislo = normalized.match(/^(\d+)(?:\.?\s*kolo)?$/);
  if (cislo) return `${cislo[1]}.`;
  if (PLAYOFF_ROUND_MAP[normalized]) return PLAYOFF_ROUND_MAP[normalized];
  // "Baráž o Extraligu 2024/2025" apod. (starší ročníky)
  if (normalized.startsWith('baráž')) return 'RR';
  return null;
}

module.exports = { PLAYOFF_ROUND_MAP, mapRound };
