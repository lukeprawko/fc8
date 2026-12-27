import base, { tag36 } from './w1936.mjs';
const tag39 = (p) => {
  const cut = p.cut ?? [], a1 = p.a1 ?? '', t = tag36(p);
  if (cut.includes('MEM') || p.c === 'AUT') return 'DEU'; if (p.c === 'CZE') return 'DEU'; if (p.c === 'SVK') return 'SVK'; if (p.c === 'UKR' && /Transcarp/.test(a1)) return 'HUN';
  if (p.c === 'ETH' || p.c === 'ALB') return 'ITA'; if (p.c === 'TUR') return 'TUR';
  if (p.c === 'CHN' && t !== 'MAN' && t !== 'GBR' && (/Beijing|Tianjin|Hebei|Shandong|Jiangsu|Shanghai/.test(a1) || (/Inner Mongol/.test(a1) && p.lon > 110))) return 'JAP';
  return t;
};
export default {
  ...base, id: 'ww2', name: 'II wojna światowa', subtitle: '3 września 1939', start: [1939, 9, 3], turnDays: 7, aggression: 1, tagOf: tag39,
  desc: 'Trzeci dzień wojny. Front w Polsce już płonie, a na Zachodzie zapadają decyzje, które zmienią świat.',
  tech: (d) => { const v = Math.round(2 + d / 9); return [v, v, v, Math.max(1, v - 1)]; },
  names: { ...base.names, SVK: 'Słowacja', THA: 'Tajlandia', IRN: 'Iran' }, gov: { ...base.gov, fascism: 'DEU ITA SVK', autocracy: base.gov.autocracy + ' ESP' }, majors: 'DEU POL SOV GBR FRA ITA JAP USA CHN FIN ROU HUN',
  flags: { ...base.flags, ESP: 'iso:es', SVK: 'iso:sk' },
  mil: { ...base.mil, DEU: 2.9, SOV: 2.6, JAP: 2.6, FRA: 1.8, GBR: 1.1, POL: 3, ITA: 1.8, USA: .45, SVK: 1.6, HUN: 1.7, FIN: 2.4 }, agg: { ...base.agg, SVK: .3 },
  core: (p, t) => (p.c === 'CZE' ? 'DEU' : p.c === 'ETH' ? 'ETH' : t),
  alliances: [['GBR', 'CAN'], ['GBR', 'AUS'], ['GBR', 'NZL'], ['GBR', 'ZAF'], ['GBR', 'RAJ'], ['GBR', 'FRA'], ['GBR', 'POL'], ['FRA', 'POL'], ['GBR', 'EGY'], ['GBR', 'IRQ'], ['DEU', 'ITA'], ['DEU', 'SVK'], ['JAP', 'MAN'], ['SOV', 'MNG'], ['SOV', 'TUV'], ['GBR', 'PRT']],
  naps: [['DEU', 'SOV'], ['GRC', 'TUR'], ['ITA', 'FRA'], ['CHN', 'YUN'], ['CHN', 'SHX'], ['CHN', 'MAK'], ['CHN', 'GUA'], ['CHN', 'KOM']],
  relations: [...base.relations.filter((r) => !(r[0] === 'DEU' && r[1] === 'SOV')), ['DEU', 'ROU', 15], ['DEU', 'HUN', 35], ['SOV', 'FIN', -30], ['SOV', 'EST', -40], ['SOV', 'LVA', -40], ['USA', 'GBR', 30]],
  wars: [{ a: ['DEU', 'SVK'], d: ['POL', 'GBR', 'FRA', 'CAN', 'AUS', 'NZL', 'ZAF', 'RAJ'], name: 'II wojna światowa' }, { a: ['JAP', 'MAN'], d: ['CHN', 'GUA', 'SHX', 'KOM', 'YUN', 'MAK'], name: 'II wojna chińsko-japońska' }],
  script: () => [
    { id: 'sov39', date: [1939, 9, 17], title: 'Cios ze wschodu', text: 'Armia Czerwona przekracza granicę Polski.', actor: 'SOV', needs: ['POL'], effects: [{ k: 'war', a: 'SOV', d: 'POL' }] },
    { id: 'winter', date: [1939, 11, 30], title: 'Wojna zimowa', text: 'ZSRR atakuje Finlandię.', actor: 'SOV', needs: ['FIN'], effects: [{ k: 'war', a: 'SOV', d: 'FIN' }] },
    { id: 'weser', date: [1940, 4, 9], title: 'Operacja Weserübung', text: 'Niemcy lądują w Danii i Norwegii.', actor: 'DEU', needs: ['NOR', 'DNK'], effects: [{ k: 'war', a: 'DEU', d: 'DNK' }, { k: 'war', a: 'DEU', d: 'NOR' }] },
    { id: 'gelb', date: [1940, 5, 10], title: 'Uderzenie na Zachodzie', text: 'Niemcy naruszają neutralność Beneluksu.', actor: 'DEU', needs: ['BEL', 'NLD'], effects: [{ k: 'war', a: 'DEU', d: 'BEL' }, { k: 'war', a: 'DEU', d: 'NLD' }, { k: 'war', a: 'DEU', d: 'LUX' }] },
    { id: 'italy', date: [1940, 6, 10], title: 'Włochy przystępują do wojny', text: 'Rzym wypowiada wojnę Francji.', actor: 'ITA', needs: ['FRA'], effects: [{ k: 'war', a: 'ITA', d: 'FRA' }] },
    { id: 'tripart', date: [1940, 11, 20], title: 'Pakt trzech się rozszerza', text: 'Węgry i Rumunia dołączają do Osi.', actor: 'DEU', needs: ['HUN', 'ROU'], effects: [{ k: 'ally', a: 'DEU', b: 'HUN' }, { k: 'ally', a: 'DEU', b: 'ROU' }] },
    { id: 'barb', date: [1941, 6, 22], title: 'Operacja Barbarossa', text: 'Niemcy atakują Związek Radziecki.', actor: 'DEU', needs: ['SOV'], effects: [{ k: 'war', a: 'DEU', d: 'SOV' }] },
    { id: 'pearl', date: [1941, 12, 7], title: 'Pearl Harbor', text: 'Japonia uderza na Stany Zjednoczone.', actor: 'JAP', needs: ['USA'], effects: [{ k: 'war', a: 'JAP', d: 'USA' }, { k: 'war', a: 'JAP', d: 'GBR' }] },
  ],
};
