import { MAP36, N36, expand } from './_shared.mjs';
const M = expand(MAP36);
export function tag36(p) {
  const cut = p.cut ?? [], a1 = p.a1 ?? '';
  if (cut.includes('DANZ')) return 'DAN';
  if (p.c === 'POL') return cut.includes('PL37') ? 'POL' : 'DEU';
  if (cut.includes('PL37')) return 'POL';
  if (p.c === 'RUS') { if (p.lat > 54.2 && p.lat < 55.4 && p.lon > 19.5 && p.lon < 23) return 'DEU'; if (cut.includes('FI39') || cut.includes('PETS')) return 'FIN'; if (cut.includes('SAKH') || cut.includes('KURL')) return 'JAP'; if (/^Tuva/.test(a1)) return 'TUV'; }
  if (p.c === 'UKR') { if (/Transcarp/.test(a1)) return 'CSK'; if (cut.includes('BESS') || cut.includes('BUKO')) return 'ROU'; }
  if ((p.c === 'HRV' || p.c === 'SVN') && cut.includes('KUST')) return 'ITA';
  if (p.c === 'BGR' && p.lat > 43.35 && p.lon > 26.8) return 'ROU';
  if (p.c === 'TUR' && /Hatay/.test(a1)) return 'FRA';
  if (p.c === 'MAR' && p.lat > 34.9 && p.lon < -2.5) return 'ESP';
  if (p.c === 'SOM' && p.lat > 9 && p.lon < 48.6) return 'GBR';
  if (p.c === 'CHN') { if (/Heilongjiang|Jilin|Liaoning/.test(a1) || (/Inner Mongol/.test(a1) && p.lon > 117.3)) return 'MAN'; if (/Xinjiang/.test(a1)) return 'XIN'; if (/Xizang|Tibet/.test(a1)) return 'TIB'; if (/Guangxi/.test(a1)) return 'GUA'; if (/Yunnan/.test(a1)) return 'YUN'; if (/Shanxi/.test(a1)) return 'SHX'; if (/Qinghai|Ningxia/.test(a1) || (/Gansu/.test(a1) && p.lon < 103)) return 'MAK'; if (/Shaanxi/.test(a1) && p.lat > 35.6) return 'KOM'; if (/Hong Kong|Kowloon/.test(a1)) return 'GBR'; }
  return M[p.c] ?? p.c;
}
export const gov36 = { fascism: 'DEU ITA', communism: 'SOV MNG TUV KOM', autocracy: 'POL LTU LVA EST AUT PRT TUR CHN GUA YUN MAK SHX XIN BRA CUB DOM GTM HND NIC SLV PER BOL PRY VEN ECU', monarchy: 'JAP ROU BGR YUG ALB GRC HUN SAU YEM OMN AFG NPL BTN IRN IRQ EGY ETH THA MAN', constitutional: 'GBR CAN AUS NZL ZAF NLD BEL DNK NOR SWE LUX RAJ LIE MCO', theocracy: 'TIB VAT' };
export const flags36 = { DEU: 'g:h3:1b1b1b:f1f1f1:b3262e', SOV: 'g:solid:b3262e:gearstar:e3b43c', JAP: 'iso:jp', GBR: 'iso:gb', RAJ: 'g:canton:a8323a:24407a:star:e3b43c', CSK: 'iso:cz', YUG: 'g:h3:24407a:f1f1f1:b3262e', MAN: 'g:canton:e3b43c:b3262e', DAN: 'g:solid:b3262e:crosscrown:f1f1f1', TIB: 'g:rays:b3262e:24407a:sun:e3b43c', CHN: 'g:canton:b3262e:24407a:sun:f1f1f1', XIN: 'g:h2:24407a:e3b43c:star:f1f1f1', KOM: 'g:solid:b3262e:star:e3b43c', MAK: 'g:h2:2f6b46:f1f1f1:crescent:e3b43c', GUA: 'g:canton:b3262e:24407a', YUN: 'g:diag:b3262e:e3b43c', SHX: 'g:v2:b3262e:24407a', TUV: 'g:solid:9c2f3a:sun:e3b43c', ESP: 'g:h3:b3262e:e3b43c:6b3f7d', ITA: 'g:v3:2f7a4a:f1f1f1:b3262e:crown:24407a', HUN: 'iso:hu', ETH: 'g:h3:2f7a4a:e3b43c:b3262e:lion:8a5a2a', IRQ: 'g:h3:1b1b1b:f1f1f1:2f7a4a:star:b3262e', EGY: 'g:solid:2f7a4a:crescent:f1f1f1', AFG: 'g:v3:1b1b1b:b3262e:2f7a4a', IRN: 'g:h3:2f7a4a:f1f1f1:b3262e:lion:e3b43c', ZAF: 'g:h3:d18a45:f1f1f1:24407a', MNG: 'g:solid:b3262e:sun:e3b43c', LTU: 'iso:lt', GRC: 'iso:gr', CAN: 'g:canton:a8323a:24407a:leaf:f1f1f1', ROU: 'iso:ro' };
export default {
  id: 'w1936', name: 'Świat 1936', subtitle: '1 stycznia 1936', era: 'ww2', popEra: 1936, start: [1936, 1, 1], turnDays: 10, aggression: 0.8, canCustomize: true,
  desc: 'Porządek wersalski trzeszczy w szwach. Masz kilka lat, by przygotować państwo na wielką wojnę – albo jej zapobiec.',
  tagOf: tag36, names: N36, gov: gov36, flags: flags36, tech: (d) => { const v = Math.round(1 + d / 9); return [v, Math.max(1, v - 1), v, Math.max(1, v - 1)]; },
  majors: 'DEU SOV GBR FRA ITA POL JAP USA CHN CSK YUG ROU',
  mil: { DEU: 1.7, SOV: 2.4, JAP: 2.3, ITA: 1.7, FRA: 1.3, GBR: .75, USA: .35, POL: 2.3, FIN: 1.6, CHN: 1.6, MAN: 1.5, CSK: 1.7, YUG: 1.6, ROU: 1.6, TUR: 1.8, ETH: 3, RAJ: .8, CHE: 1.2, KOM: 5, GUA: 2, YUN: 2, MAK: 2.5, SHX: 2 },
  agg: { DEU: 2, SOV: 1.4, JAP: 2, ITA: 1.7, HUN: 1.2, BGR: .9, POL: .5, GBR: .2, FRA: .2, USA: .1, CHE: 0, SWE: .1, NLD: 0, BEL: 0, NOR: 0, DNK: 0, LUX: 0, IRL: 0, DAN: 0, ESP: .3, PRT: .1, TIB: .1, KOM: .8, CHN: .5, MAN: .2, VAT: 0 }, defAgg: .4,
  alliances: [['GBR', 'CAN'], ['GBR', 'AUS'], ['GBR', 'NZL'], ['GBR', 'ZAF'], ['GBR', 'RAJ'], ['GBR', 'EGY'], ['GBR', 'IRQ'], ['FRA', 'POL'], ['FRA', 'CSK'], ['CSK', 'YUG'], ['CSK', 'ROU'], ['YUG', 'ROU'], ['POL', 'ROU'], ['JAP', 'MAN'], ['SOV', 'MNG'], ['SOV', 'TUV'], ['GBR', 'PRT']],
  naps: [['DEU', 'POL'], ['SOV', 'POL'], ['SOV', 'FIN'], ['CHN', 'GUA'], ['CHN', 'YUN'], ['CHN', 'SHX'], ['CHN', 'MAK'], ['GRC', 'TUR'], ['GBR', 'FRA']],
  relations: [['DEU', 'FRA', -45], ['DEU', 'SOV', -45], ['DEU', 'CSK', -45], ['DEU', 'POL', -15], ['DEU', 'ITA', 30], ['DEU', 'AUT', -10], ['DEU', 'GBR', -10], ['ITA', 'AUT', 20], ['ITA', 'YUG', -45], ['HUN', 'CSK', -50], ['HUN', 'ROU', -50], ['HUN', 'YUG', -45], ['BGR', 'GRC', -35], ['BGR', 'YUG', -30], ['POL', 'LTU', -55], ['POL', 'CSK', -30], ['POL', 'SOV', -45], ['JAP', 'CHN', -75], ['JAP', 'SOV', -50], ['JAP', 'USA', -25], ['CHN', 'KOM', -60], ['CHN', 'MAN', -80], ['GBR', 'FRA', 45], ['GBR', 'USA', 45], ['SOV', 'FIN', -40], ['SOV', 'ROU', -40], ['ITA', 'GRC', -20], ['SAU', 'YEM', -30], ['BOL', 'PRY', -40], ['PER', 'ECU', -40]],
  wars: [{ a: ['ITA'], d: ['ETH'], name: 'II wojna włosko-etiopska' }],
  script: (S) => [
    { id: 'spain', date: [1936, 7, 17], title: 'Pucz w Hiszpanii', text: 'Kraj pogrąża się w konflikcie wewnętrznym.', actor: 'ESP', needs: ['ESP'], effects: [{ k: 'rel', a: 'ESP', b: 'ITA', v: 30 }, { k: 'rel', a: 'ESP', b: 'DEU', v: 30 }] },
    { id: 'axis', date: [1936, 10, 25], title: 'Oś Berlin–Rzym', text: 'Niemcy i Włochy zawierają porozumienie.', actor: 'DEU', needs: ['ITA'], effects: [{ k: 'ally', a: 'DEU', b: 'ITA' }] },
    { id: 'china', date: [1937, 7, 7], title: 'Incydent na moście Marco Polo', text: 'Japonia rozpoczyna otwartą wojnę z Chinami.', actor: 'JAP', needs: ['CHN'], effects: [{ k: 'war', a: 'JAP', d: 'CHN' }] },
    { id: 'anschluss', date: [1938, 3, 12], title: 'Anschluss Austrii', text: 'Austria zostaje włączona do Rzeszy.', actor: 'DEU', needs: ['AUT'], effects: [{ k: 'annex', by: 'DEU', who: 'AUT' }] },
    { id: 'munich', date: [1938, 9, 30], title: 'Układ monachijski', text: 'Mocarstwa oddają Rzeszy Kraj Sudecki.', actor: 'DEU', needs: ['CSK', 'GBR', 'FRA'], effects: [{ k: 'cede', from: 'CSK', to: 'DEU', provs: S((p, t) => t === 'CSK' && p.c === 'CZE' && (p.lon < 13.6 || p.lat > 50.55)) }] },
    { id: 'pact', date: [1939, 8, 23], title: 'Pakt Ribbentrop–Mołotow', text: 'Berlin i Moskwa dzielą strefy wpływów.', actor: 'DEU', needs: ['SOV'], effects: [{ k: 'rel', a: 'DEU', b: 'SOV', v: 60 }] },
    { id: 'war39', date: [1939, 9, 1], title: 'Atak na Polskę', text: 'Niemcy uderzają na Polskę. Europa staje w ogniu.', actor: 'DEU', needs: ['POL'], effects: [{ k: 'war', a: 'DEU', d: 'POL' }, { k: 'war', a: 'GBR', d: 'DEU' }] },
    { id: 'sov39', date: [1939, 9, 17], title: 'Cios ze wschodu', text: 'Armia Czerwona przekracza granicę Polski.', actor: 'SOV', needs: ['POL', 'DEU'], effects: [{ k: 'war', a: 'SOV', d: 'POL' }] },
    { id: 'barb', date: [1941, 6, 22], title: 'Operacja Barbarossa', text: 'Niemcy atakują Związek Radziecki.', actor: 'DEU', needs: ['SOV'], effects: [{ k: 'war', a: 'DEU', d: 'SOV' }] },
    { id: 'pearl', date: [1941, 12, 7], title: 'Pearl Harbor', text: 'Japonia uderza na Stany Zjednoczone.', actor: 'JAP', needs: ['USA'], effects: [{ k: 'war', a: 'JAP', d: 'USA' }] },
  ],
};
