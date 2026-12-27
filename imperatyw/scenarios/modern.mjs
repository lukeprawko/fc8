import { DEP } from './_shared.mjs';
const NATO = 'USA CAN GBR FRA DEU ITA ESP PRT BEL NLD LUX DNK NOR ISL POL CZE SVK HUN ROU BGR GRC TUR EST LVA LTU SVN HRV ALB MNE MKD FIN SWE'.split(' ');
const mesh = (l) => l.flatMap((a, i) => l.slice(i + 1).map((b) => [a, b]));
export default {
  id: 'modern', name: 'Świat współczesny', subtitle: '1 stycznia 2026', era: 'modern', popEra: 'modern', start: [2026, 1, 1], turnDays: 7, aggression: 0.24, canCustomize: true, year: 'modern',
  desc: 'Ponad 190 państw w dzisiejszych granicach. Sojusze odstraszają, a każda agresja ma swoją cenę.',
  tagOf: (p) => DEP[p.c] ?? p.c, tech: (d) => { const v = Math.round(3 + d / 7); return [v, v, v, Math.round(1 + d / 7)]; },
  names: { USA: 'Stany Zjednoczone', GBR: 'Wielka Brytania', COD: 'DR Konga', COG: 'Kongo', PSX: 'Palestyna', SAH: 'Sahara Zachodnia', CHN: 'Chiny', RUS: 'Rosja' },
  gov: { autocracy: 'RUS BLR AZE KAZ UZB TKM TJK EGY SYR IRQ LBY DZA TCD SDN SDS MLI NER BFA GIN CMR COG GAB GNQ RWA BDI UGA ETH ERI DJI VEN NIC MMR KHM TUR ZWE AGO TGO CAF COD AFG', communism: 'CHN PRK VNM LAO CUB', theocracy: 'IRN VAT', monarchy: 'SAU OMN QAT ARE BHR KWT BRN SWZ MAR JOR', constitutional: 'GBR ESP NLD BEL DNK NOR SWE JPN THA MYS CAN AUS NZL LUX MCO LIE BTN KHM LSO TON' },
  majors: 'USA CHN RUS POL DEU FRA GBR IND JPN TUR BRA UKR',
  mil: { USA: 1.9, RUS: 2.6, CHN: 1.4, PRK: 7, ISR: 2.6, UKR: 5.5, POL: 1.7, IND: 1.7, PAK: 2.6, KOR: 1.6, TUR: 1.7, IRN: 2, EGY: 1.8, SAU: 1.6, GRC: 1.7, TWN: 1.8, ERI: 2.5, AZE: 1.6, VNM: 1.7, SYR: 1.6, CHE: .8, CRI: .3, ISL: .2, AFG: 2 },
  agg: { RUS: 1.6, CHN: 1.1, USA: .7, PRK: 1.2, IRN: 1, ISR: .9, TUR: .9, AZE: 1.2, PAK: .8, IND: .7, ETH: 1, ERI: 1, RWA: 1.1, VEN: 1.1, SAU: .7, CHE: 0, VAT: 0, CRI: 0, ISL: 0 }, defAgg: .5,
  alliances: [...mesh(NATO), ...mesh('RUS BLR KAZ KGZ TJK'.split(' ')), ...mesh('SAU ARE BHR KWT QAT OMN'.split(' ')), ['USA', 'JPN'], ['USA', 'KOR'], ['USA', 'AUS'], ['AUS', 'NZL'], ['USA', 'PHL'], ['CHN', 'PRK'], ['RUS', 'PRK'], ['TUR', 'AZE'], ['USA', 'ISR'], ['MLI', 'BFA'], ['MLI', 'NER'], ['BFA', 'NER'], ['GRC', 'CYP']],
  naps: [['RUS', 'CHN'], ['IND', 'RUS'], ['CHN', 'PAK']],
  relations: [['RUS', 'USA', -60], ['RUS', 'POL', -65], ['RUS', 'GBR', -65], ['RUS', 'DEU', -50], ['RUS', 'FRA', -50], ['RUS', 'EST', -60], ['RUS', 'LVA', -60], ['RUS', 'LTU', -60], ['RUS', 'FIN', -50], ['USA', 'CHN', -45], ['CHN', 'TWN', -70], ['USA', 'TWN', 45], ['CHN', 'JPN', -40], ['CHN', 'IND', -35], ['IND', 'PAK', -65], ['PRK', 'KOR', -75], ['PRK', 'JPN', -60], ['ISR', 'IRN', -85], ['USA', 'IRN', -70], ['SAU', 'IRN', -40], ['ISR', 'SYR', -45], ['ISR', 'LBN', -50], ['ISR', 'PSX', -80], ['ARM', 'AZE', -55], ['ARM', 'TUR', -40], ['GRC', 'TUR', -15], ['SRB', 'KOS', -65], ['SRB', 'RUS', 35], ['ETH', 'ERI', -50], ['ETH', 'EGY', -40], ['DZA', 'MAR', -55], ['VEN', 'GUY', -55], ['COD', 'RWA', -65], ['POL', 'UKR', 55], ['USA', 'UKR', 35], ['GBR', 'UKR', 60], ['FRA', 'UKR', 50], ['DEU', 'UKR', 50], ['LTU', 'UKR', 60], ['EST', 'UKR', 60], ['POL', 'BLR', -50], ['LTU', 'BLR', -50], ['RUS', 'GEO', -40], ['AUS', 'CHN', -20], ['BRA', 'ARG', 25], ['CHN', 'PHL', -40], ['CHN', 'VNM', -20]],
  wars: [{ a: ['RUS'], d: ['UKR'], name: 'Wojna rosyjsko-ukraińska' }],
  occ: (p) => (p.c === 'UKR' && ((p.lat < 46.25 && p.lon > 32.4) || (p.lon > 38.2 && p.lat < 49.6) || (p.lon > 37.2 && p.lat < 47.7) || (p.lon > 34.6 && p.lat < 47.3)) ? 'RUS' : null),
  script: [],
};
