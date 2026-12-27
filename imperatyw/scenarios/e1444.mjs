// Rok 1444. Najpierw obszary wg wspolczesnych krajow, potem kolejne okregi [lon, lat, promien km] nadpisuja wlasciciela.
// Format: TAG|Nazwa|ustroj|kody ISO3|okregi "lon,lat,r;..."
const RAW = `
FRA|Francja|monarchy|FRA|
ENG|Anglia|monarchy|GBR|-0.6,44.6,95;0.2,49.2,120;-1.3,49.3,80;1.9,50.9,45
SCO|Szkocja|monarchy||-3.5,56,95;-4,57.2,140;-5,58,120;-4.5,55.2,60
BRI|Bretania|monarchy||-3,48.2,120
BUR|Burgundia|monarchy|BEL NLD LUX|5,47.3,95;3,50.6,60
PRO|Prowansja|monarchy||5.8,43.7,95;6.2,48.7,55
SAV|Sabaudia|monarchy||6.3,45.6,75;7.6,45,55
ARM|Armagnac|monarchy||0.4,43.6,50
IRE|Hrabstwa Irlandzkie|tribal|IRL|
PAL|Dublin Pale|monarchy||-6.4,53.4,55
CAS|Kastylia|monarchy|ESP|
ARA|Aragonia|monarchy||0.2,41.6,120;-0.4,39.6,110;2.2,41.8,90;2.9,39.6,90;9,40,130;14.2,37.5,170
NAV|Nawarra|monarchy||-1.6,42.75,45
GRA|Emirat Grenady|monarchy||-3.6,37.1,75;-4.4,36.8,50
POR|Portugalia|monarchy|PRT|
MOR|Maroko|monarchy|MAR|
TLE|Tilimsan|monarchy|DZA|
TUN|Hafsydzi|monarchy|TUN|6.5,36,150;13.2,32.7,220
FEZ|Fezzan|tribal|LBY|
NAP|Neapol|monarchy||14.6,41,120;16.5,40.6,130;16.3,38.8,120;13.6,42.3,60
PAP|Państwo Kościelne|theocracy||12.5,42.1,75;13.2,43.3,70;12,44.4,55
FLO|Florencja|merchant||11.2,43.7,60
SIE|Siena|merchant||11.3,43,38
MIL|Mediolan|monarchy||9.2,45.3,70;9.8,44.8,45
VEN|Wenecja|merchant||12,45.6,85;13,46,55;10.4,45.6,45;15.5,44,60;24.8,35.2,120;19.9,39.6,50
GEN|Genua|merchant||8.8,44.4,60;9.1,42.1,90;34.6,45,75
MAN|Mantua|monarchy||10.8,45.1,28
FER|Ferrara|monarchy||11.2,44.8,32
SWI|Szwajcaria|merchant|CHE|
AUS|Austria|monarchy|AUT SVN|11.4,47.2,90;8,47.8,45
SLZ|Salzburg|theocracy||13.1,47.6,42
BAV|Bawaria|monarchy||12,48.5,95
PFA|Palatynat|monarchy||8.3,49.4,50
WUR|Wirtembergia|monarchy||9.2,48.7,55
BAD|Badenia|monarchy||8,48.2,40
ULM|Ulm|merchant||10,48.3,40
NUR|Norymberga|merchant||11.1,49.5,40
WZB|Würzburg|theocracy||10,49.9,48
MAI|Moguncja|theocracy||8.2,50.1,35;10.5,51,40
TRI|Trewir|theocracy||7,50.2,42
KOL|Kolonia|theocracy||6.9,51,45
KLE|Kleve|monarchy||6.6,51.6,42
MUN|Münster|theocracy||7.5,52.1,52
HES|Hesja|monarchy||9.2,51,55
THU|Turyngia|monarchy||11.2,50.9,62
SAX|Saksonia|monarchy||13.2,51.1,95
MAG|Magdeburg|theocracy||11.7,52.1,48
BRA|Brandenburgia|monarchy||13,52.5,110;14.8,52.6,60
MKL|Meklemburgia|monarchy||12,53.8,80
POM|Pomorze|monarchy||13.6,53.9,60;15.5,53.9,95;17,54.3,55
BRW|Brunszwik|monarchy||10.2,52.4,85
BRE|Brema|theocracy||8.8,53.1,48
HAM|Hanza (Lubeka)|merchant||10.4,53.8,45
OLD|Oldenburg|monarchy||8,53,38
FRI|Fryzja|tribal||7.2,53.4,42;5.8,53.1,35
UTR|Utrecht|theocracy||6.2,52.4,52
LIE|Liège|theocracy||5.5,50.5,35
HOL|Holsztyn|monarchy||9.6,54.3,50
BOH|Czechy|monarchy|CZE|17,51.2,90;18,50.6,65;14.8,51.2,45
DAN|Dania|monarchy|DNK GRL ISL FRO|13.5,55.8,80;14.7,56.1,40;12.8,56.9,45
NOR|Norwegia|monarchy|NOR|12.5,58.3,70;14,63.2,95
SWE|Szwecja|monarchy|SWE FIN|
POL|Polska|monarchy|POL|24,49.7,120;25.5,49.3,95;27,48.9,85
TEU|Zakon Krzyżacki|theocracy||21,54.3,130;18.8,54.1,85;18.6,53.3,55;17.6,53.7,42;22.2,54,60
LIV|Zakon Liwoński|theocracy|EST LVA|
RIG|Ryga|theocracy||24.6,57,48
LIT|Litwa|monarchy|LTU BLR|24.5,51,150;27.5,50.6,130;30.5,50.4,190;32,51.6,170;33.5,49.6,150;32,54.6,95;34.3,53.2,95;29.5,48.6,120;31.5,47.3,120
MAZ|Mazowsze|monarchy||20.9,52.4,75;22,52.9,55
HUN|Węgry|monarchy|HUN SVK HRV|23.5,46.4,190;21.3,45.8,95;22.8,48.4,95
WAL|Wołoszczyzna|monarchy||25,44.6,150;27.4,44.6,90
MOL|Mołdawia|monarchy|MDA|26.8,47,120;28.8,45.6,75;26,48.2,48
SER|Serbia|monarchy|SRB|
BOS|Bośnia|monarchy|BIH|
RAG|Raguza|merchant||18,42.8,38
MNT|Zeta|monarchy|MNE|
ALB|Albania|monarchy|ALB|
BYZ|Bizancjum|monarchy||28.6,41.2,75;22.3,37.4,95
ATH|Ateny|monarchy||23.5,38.3,55
KNI|Joannici|theocracy||28,36.3,60
CYP|Cypr|monarchy|CYP|
OTT|Imperium Osmańskie|monarchy|TUR BGR GRC MKD KOS|
KAR|Karaman|monarchy||32.8,37.6,150
CND|Candar|monarchy||34,41.4,75
TRE|Trapezunt|monarchy||39.6,40.8,75
DUL|Dulkadir|monarchy||37,38,85
AKK|Ak Kojunlu|tribal||39.8,38.4,120;40.6,39.6,80
QAR|Kara Kojunlu|tribal|IRQ AZE ARM|46.2,38,190;42.8,39,120;48.5,35.5,150;47,33.5,130
SHI|Szyrwan|monarchy||48.6,40.6,90
GEO|Gruzja|monarchy|GEO|
MAM|Mamelucy|monarchy|EGY SYR LBN ISR PSX JOR|36,36.6,85;40,22.5,230;39,25.5,200;32.8,23,200
HEJ|Hidżaz|monarchy||39.8,21.5,140
GOL|Wielka Orda|tribal||43,48,330;38,47.5,200;46,46,250;45,50.5,200;35.5,47.5,110
CRI|Chanat Krymski|tribal||34.2,45.4,95;33.5,46.6,110;36,46.7,80
KAZ|Chanat Kazański|tribal||49,55.8,260;52,56,170;47,56,110
AST|Chanat Astrachański|tribal||47.5,46.4,150
NOG|Orda Nogajska|tribal||53,49,420;55,52.5,260;58,54,200
SIB|Chanat Syberyjski|tribal||66,57.5,480;73,57,360
UZB|Chanat Uzbecki|tribal|KAZ|
CIR|Czerkiesi|tribal||40,44.4,170;43.5,43.4,110
MOS|Moskwa|monarchy|RUS|
TVE|Twer|monarchy||35.6,56.9,75
RYA|Riazań|monarchy||40,54.2,95
YAR|Jarosław|monarchy||39.4,57.9,60
ROS|Rostów|monarchy||41.5,59.5,90
NOV|Nowogród|merchant||32,58.6,200;36,61,330;42,63.5,400;33.5,66.5,350;50,65,420;56,63,330
PSK|Psków|merchant||28.8,57.2,85
PER|Perm|tribal||56,59.5,190
TIM|Timurydzi|monarchy|IRN AFG TKM UZB TJK|
MUG|Mogulistan|tribal|KGZ|78,43.5,300;83,42,380;78,38.5,330;88,43,300
OIR|Ojraci|tribal|MNG|88,47.5,280;86,45,190;97,48,300
YUA|Chanat Mongolski|tribal||110,47,500;113,43.5,330;118,46,300;107,41.5,200
FARS|Fars|monarchy||53,29.6,190
HOR|Ormuz|merchant||56.4,27.2,140;57.5,25.6,110
OMA|Oman|monarchy|OMN ARE|
RAS|Rasulidzi|monarchy|YEM|
NAJ|Plemiona Nadżdu|tribal|SAU QAT KWT|
JAB|Dżabrydzi|monarchy||49.6,25.8,170
DLH|Sułtanat Delhijski|monarchy||77,28.8,240;75.5,30.8,190
JNP|Dżaunpur|monarchy||82,26.2,230;84.5,25.6,130
BEN|Bengal|monarchy|BGD|88,23.8,200;87.5,25.3,120
GUJ|Gudżarat|monarchy||72,22.8,240
MLW|Malwa|monarchy||76.5,23.2,220
MEW|Mewar|monarchy||74.2,24.8,120
MAR|Marwar|monarchy||72.5,26.6,190
BAH|Bahmanidzi|monarchy||76.5,18.2,330;79,17.2,190
VIJ|Widźajanagar|monarchy|IND|
ORI|Orisa|monarchy||85,20.4,230;83,18.3,130
GND|Gondwana|tribal||80.5,22.3,220
KSM|Kaszmir|monarchy||75,34,170
SND|Sindh|monarchy|PAK|
MUL|Multan|monarchy||71.6,30.2,170
KHD|Khandesh|monarchy||75.2,21.2,85
KOC|Koczin|merchant||76.4,9.9,95
ASS|Asam|monarchy||93.8,26.8,240
NEP|Nepal|monarchy|NPL|
BHU|Bhutan|theocracy|BTN|
CEY|Kotte|monarchy|LKA|
JAF|Dżafna|monarchy||80.2,9.4,65
TIB|Tybet|theocracy||89,31,900;96,31.5,480;95,35.5,420
MNG|Cesarstwo Ming|monarchy|CHN|
HMI|Hami|tribal||93.5,42.8,190
MCH|Dżurdżeni|tribal||127,45.5,430;131,47,300;124.5,48.5,280
KOR|Joseon|monarchy|PRK KOR|
ASK|Szogunat Ashikaga|monarchy|JPN|
SMZ|Shimazu|monarchy||130.8,32,95
OUC|Ouchi|monarchy||131.6,34.2,80
DTE|Date|monarchy||140.6,38.6,140
UES|Uesugi|monarchy||139,36.8,110
RYU|Riukiu|monarchy||127.8,26.4,190
DAI|Đại Việt|monarchy|VNM|
CHA|Czampa|monarchy||108.8,13.4,230;107.5,11.3,190
KHM|Kambodża|monarchy|KHM|105.8,10.2,140
AYU|Ayutthaya|monarchy|THA|
LNA|Lan Na|monarchy||99,18.8,170
SUK|Sukhothai|monarchy||99.8,17,75
LXA|Lan Xang|monarchy|LAO|103,17.6,110
AVA|Awa|monarchy|MMR|
PEG|Pegu|monarchy||96.2,17.2,190;98,14.5,190
ARK|Arakan|monarchy||93.8,20.2,120
SHN|Państwa Szan|tribal||97.8,21.8,190;97.4,25.2,200
MLC|Malakka|merchant|MYS SGP|
PAS|Pasai|merchant||96.8,5,170
MIN|Minangkabau|monarchy||101,-0.6,240
PLB|Palembang|merchant||104.4,-3,210
MAJ|Madżapahit|monarchy||110,-7.3,600;115.5,-8.4,190
SUN|Sunda|monarchy||106.8,-6.6,140
BRU|Brunei|monarchy|BRN|114,4,260;117,5.6,190;112,2.4,180
KUT|Kutai|monarchy||116.6,-0.4,240
MKS|Makasar|monarchy||119.8,-4.5,190
TER|Ternate|monarchy||127.6,0.8,260
SUL|Sulu|merchant||121,6,170
TON|Tondo|monarchy||121,15.2,190
ETH|Etiopia|monarchy|ETH|
ADA|Adal|monarchy|DJI|43.5,10,330
MOG|Mogadiszu|merchant||45,2.6,230
MED|Medri Bahri|monarchy|ERI|
FUN|Alwa|monarchy||33,15,290
MAK|Makuria|monarchy||31,18.8,230
KIL|Kilwa|merchant||39.3,-8.6,210;40,-14.5,220
MOM|Mombasa|merchant||39.6,-3.8,170;40.6,-2.2,120
ZAN|Sofala|merchant||34.6,-19.6,170
ZIM|Wielkie Zimbabwe|monarchy|ZWE|
MUT|Mutapa|monarchy||31.4,-16.6,190
KON|Kongo|monarchy||14.6,-6.2,260;15.5,-4.4,170
NDO|Ndongo|monarchy||15.6,-9.4,190
LUB|Luba|tribal||26,-8.4,280
BUG|Bunjoro|monarchy||31.4,1,190
RWA|Rwanda|monarchy|RWA|
MAL|Mali|monarchy|SEN GMB GIN|-7,13,420;-10,14,300
SON|Songhaj|monarchy||0,16.5,370;2.5,14,240;-3,16.5,200
JOL|Dżolof|monarchy||-16,15.2,190
MOS2|Mossi|monarchy||-1.5,12.6,210
KNB|Kanem-Bornu|monarchy||13,12.4,330;15,14.5,260
HAU|Kano|merchant||8.5,12,210
KTS|Katsina|merchant||7.5,13.4,130
OYO|Oyo|monarchy||3.8,8.4,190
BNN|Benin|monarchy||5.8,6.6,170
NRI|Nri|theocracy||7.2,6.2,95
AIR|Air|tribal||8,17.3,330
ASH|Akan|monarchy||-1.4,6.7,190
YAO|Jauri|tribal||4.5,11,140
AZT|Tenochtitlan|monarchy||-99,19.4,130;-96.6,19.4,120
TXC|Tlacopan|monarchy||-100.4,20.4,95
TAR|Tarascanie|monarchy||-102,19.4,150
ZAP|Zapotekowie|monarchy||-96.6,16.9,130
MIX|Mixtekowie|monarchy||-98.2,17.3,110
TLX|Tlaxcala|merchant||-97.8,18.9,65
MAY|Majapan|monarchy||-89.4,20.8,190
ITZ|Itza|monarchy||-89.8,17,140
KIC|Kicze|monarchy||-91.2,14.9,120
INC|Cuzco|monarchy||-72,-13.5,230
CHM|Chimú|monarchy||-79,-8,240
CNC|Chincha|monarchy||-76,-13.8,140
CHC|Charca|tribal||-67.5,-17.5,240
QTU|Quito|monarchy||-78.6,-0.8,190
MUI|Muiskowie|monarchy||-73.8,5,170
IRO|Haudenosaunee|tribal||-76.4,43,240
CHE|Czirokezi|tribal||-84,35.5,220
CRE|Krikowie|tribal||-86.2,32.8,200
PUE|Pueblo|tribal||-106.6,35.8,260
SIO|Siuksowie|tribal||-96,45,330
HUR|Huroni|tribal||-80,44.8,190`;
const rows = RAW.trim().split('\n').map((l) => { const [tag, name, gov, codes, circ] = l.split('|'); return { tag, name, gov, codes: codes ? codes.split(' ') : [], circ: circ ? circ.split(';').map((c) => c.split(',').map(Number)) : [] }; });
const byCode = {}; for (const r of rows) for (const c of r.codes) byCode[c] = r.tag; const R = Math.PI / 180;
const km = (a, b, c, d) => { const s = Math.sin((b - d) * R / 2), t = Math.sin((a - c) * R / 2); return 12742 * Math.asin(Math.sqrt(s * s + Math.cos(b * R) * Math.cos(d * R) * t * t)); };
const tag = (p) => {
  let t = byCode[p.c] ?? null; const eu = p.cont === 'Europe';
  if (p.c === 'GRL' || p.cont === 'North America' || p.cont === 'South America' || p.cont === 'Oceania') t = null; if (p.c === 'RUS' && p.lon > 47) t = null; if (p.c === 'SWE' && p.lat > 65.5) t = null; if (p.c === 'NOR' && p.lon > 20 && p.lat > 69) t = 'NOR'; if (p.c === 'FRA' && !eu) t = null; if (p.c === 'KAZ' && p.lon > 76) t = null; if (p.c === 'DZA' && p.lat < 33) t = null; if (p.c === 'MAR' && p.lat < 28.8) t = null; if (p.c === 'EGY' && p.lon < 28) t = null; if (p.c === 'LBY' && p.lat < 25) t = null; if (p.c === 'CHN' && p.lon < 97) t = null; if (p.c === 'TWN') t = null; if (p.c === 'FIN' && p.lat > 64) t = null; if (p.c === 'KAZ' && p.lat > 53) t = null; if (p.c === 'DEU') t = null; if (p.c === 'ITA') t = null;
  let bd = 1; for (const r of rows) for (const [lo, la, rad] of r.circ) { const d = km(p.lon, p.lat, lo, la) / rad; if (d < 1 && (d < bd || t === byCode[p.c])) { if (d <= bd) { bd = d; t = r.tag; } } }
  if (!t && (p.c === 'DEU' || p.c === 'ITA')) { let m = 1e9; for (const r of rows) for (const [lo, la, rad] of r.circ) { const d = km(p.lon, p.lat, lo, la) - rad; if (d < m) { m = d; t = r.tag; } } }
  return t;
};
export default {
  id: 'e1444', name: 'Europa 1444', subtitle: '11 listopada 1444', era: 'medieval', popEra: 1444, start: [1444, 11, 11], turnDays: 30, aggression: 0.75, canCustomize: true,
  desc: 'Dzień po bitwie pod Warną. Rozdrobniona Rzesza, rosnący Osmanowie i setki państw – a za oceanem ziemie bez władcy.',
  tagOf: tag, names: Object.fromEntries(rows.map((r) => [r.tag, r.name])), govOf: Object.fromEntries(rows.map((r) => [r.tag, r.gov])), defGov: 'tribal', gov: {},
  capHint: { OTT: [26.56, 41.68], MOS: [37.6, 55.75], BUR: [5, 47.3], ENG: [-0.1, 51.5], FRA: [2.35, 48.86], POL: [19.94, 50.06], LIT: [25.28, 54.69], TIM: [62.2, 34.35], MNG: [116.4, 39.9], HUN: [19.05, 47.5], VEN: [12.3, 45.4], BYZ: [28.98, 41.01], CAS: [-4.7, 41.65], AUS: [16.37, 48.2], TEU: [19.0, 54.0], MAM: [31.2, 30], ARA: [2.17, 41.38], DLH: [77.2, 28.6], KIL: [39.5, -8.9], GOL: [47, 48.5], POR: [-9.1, 38.7], SWE: [18, 59.3], DAN: [12.5, 55.7], BOH: [14.4, 50.1], VIJ: [76.5, 15.3] },
  colors: { POL: '#b5475a', LIT: '#9a7f4f', FRA: '#4a69a8', ENG: '#b96a6a', CAS: '#c9ac45', ARA: '#c98a3f', POR: '#4f8f77', BUR: '#7d3f5a', AUS: '#d6d0c2', OTT: '#6f9b5c', BYZ: '#8f5da0', VEN: '#4f97a0', MOS: '#5d8a58', TEU: '#8b8f96', HUN: '#a55f4a', BOH: '#a5a04a', DAN: '#b9706e', SWE: '#4f7fae', NOR: '#7a95a8', MNG: '#c9a24c', TIM: '#a5654f', MAM: '#bfa56a', NOV: '#6b9a85', GOL: '#b59a5a', PAP: '#d9d0a0', NAP: '#7a86a8', SCO: '#4f7a9a', MOR: '#a0554a', DLH: '#5f8a6f', KOR: '#7f9fc5' },
  flags: { POL: 'g:solid:b3262e:eagle:f1f1f1', LIT: 'g:solid:b3262e:horse:f1f1f1', FRA: 'g:solid:24407a:fleur:e3b43c', ENG: 'g:quarter:b3262e:24407a:lion:e3b43c', CAS: 'g:quarter:b3262e:f1f1f1:tower:e3b43c', ARA: 'g:vstripes:e3b43c:b3262e', POR: 'g:solid:f1f1f1:shield:24407a', BUR: 'g:saltire:f1f1f1:b3262e', AUS: 'g:h3:b3262e:f1f1f1:b3262e', OTT: 'g:solid:2f7a4a:crescent:f1f1f1', BYZ: 'g:plus:b3262e:e3b43c', VEN: 'g:solid:9c2f3a:lion:e3b43c', MOS: 'g:solid:b3262e:horse:f1f1f1', TEU: 'g:plus:f1f1f1:1b1b1b', HUN: 'g:stripes:b3262e:f1f1f1', BOH: 'g:solid:b3262e:lion:f1f1f1', DAN: 'g:cross:b3262e:f1f1f1', SWE: 'g:cross:24407a:e3b43c', NOR: 'g:solid:b3262e:lion:e3b43c', GEN: 'g:plus:f1f1f1:b3262e', PAP: 'g:v2:e3b43c:f1f1f1:key:b3262e', NAP: 'g:solid:24407a:fleur:f1f1f1', SCO: 'g:solid:e3b43c:lion:b3262e', SWI: 'g:solid:b3262e:cross:f1f1f1', MNG: 'g:solid:b3262e:sun:e3b43c', MIL: 'g:plus:f1f1f1:b3262e', SAV: 'g:plus:b3262e:f1f1f1', FLO: 'g:solid:f1f1f1:fleur:b3262e', BRA: 'g:solid:f1f1f1:eagle:b3262e', SAX: 'g:stripes:1b1b1b:e3b43c', BAV: 'g:checks:5f9fd0:f1f1f1', TIM: 'g:solid:3a6ea5:disc3:f1f1f1', MAM: 'g:solid:e3b43c:crescent:f1f1f1', GRA: 'g:solid:b3262e:shield:e3b43c', NOV: 'g:solid:f1f1f1:bear:1b1b1b', KNI: 'g:solid:b3262e:cross:f1f1f1', LIV: 'g:plus:f1f1f1:1b1b1b', KOR: 'g:solid:f1f1f1:sun:3a6ea5', BRI: 'g:stripes:1b1b1b:f1f1f1', NAV: 'g:solid:b3262e:chain:e3b43c' },
  tech: (d, t) => { const adv = ['VEN', 'FLO', 'GEN', 'MIL', 'BUR', 'MNG', 'POR'].includes(t) ? 1 : 0; const v = Math.max(1, Math.round(d / 9)); return [v + adv, v, v + adv, ['POR', 'VEN', 'GEN', 'CAS', 'ENG', 'HAM'].includes(t) ? 3 : 1]; },
  majors: 'POL LIT FRA ENG CAS OTT MOS HUN AUS VEN BUR ARA MNG TIM', mil: { OTT: 1.7, TEU: 1.6, BYZ: 2, HUN: 1.5, MOS: 1.6, MNG: .8, FRA: 1.2, ENG: 1.4, POL: 1.2, LIT: 1.3, SWI: 2, TIM: 1.3, KNI: 3, ALB: 3, INC: 2, AZT: 2, OIR: 1.8 }, defMil: 1.15,
  agg: { OTT: 1.9, MOS: 1.6, FRA: 1.2, CAS: 1, ENG: .9, HUN: 1, MNG: .3, TIM: .8, BUR: 1.1, AUS: .8, VEN: .8, INC: 1.8, AZT: 1.6, DAI: 1.3, AYU: 1.2, SON: 1.4, KAZ: 1, CRI: 1.2, QAR: 1.3, AKK: 1.3, MAM: .7, BYZ: .1, SWI: .3, PAP: .3, HAM: .1, RAG: 0, NUR: .1, ULM: .1, KOL: .2, MAI: .2, TRI: .2, SIE: .2, TEU: .8, POL: .7 }, defAgg: .7,
  core: (p, t) => (t === 'OTT' && ['BGR', 'GRC', 'MKD', 'KOS'].includes(p.c) ? (p.c === 'GRC' ? 'BYZ' : p.c === 'KOS' ? 'SER' : 'OTT') : t === 'ENG' && p.c === 'FRA' ? 'FRA' : t === 'TEU' && p.c === 'POL' && p.lon < 19.2 ? 'POL' : t),
  alliances: [['POL', 'LIT'], ['POL', 'HUN'], ['LIT', 'HUN'], ['POL', 'MOL'], ['DAN', 'NOR'], ['DAN', 'SWE'], ['NOR', 'SWE'], ['ENG', 'POR'], ['FRA', 'SCO'], ['TEU', 'LIV'], ['HUN', 'WAL'], ['ARA', 'NAP'], ['MNG', 'KOR'], ['OTT', 'CND'], ['GOL', 'AST'], ['AUS', 'SLZ'], ['PAP', 'FLO'], ['MOS', 'RYA'], ['BRE', 'HAM'], ['SAX', 'THU'], ['AZT', 'TXC'], ['BYZ', 'ATH']],
  naps: [['ENG', 'BUR'], ['FRA', 'CAS'], ['VEN', 'FLO'], ['OTT', 'SER'], ['MOS', 'TVE'], ['LIT', 'MOS']],
  relations: [['FRA', 'ENG', -80], ['ENG', 'SCO', -55], ['FRA', 'BUR', -35], ['CAS', 'GRA', -60], ['ARA', 'GRA', -35], ['POR', 'MOR', -50], ['OTT', 'HUN', -75], ['OTT', 'BYZ', -65], ['OTT', 'ALB', -70], ['OTT', 'KAR', -55], ['OTT', 'POL', -50], ['OTT', 'WAL', -45], ['OTT', 'SER', -30], ['OTT', 'VEN', -35], ['VEN', 'MIL', -45], ['VEN', 'GEN', -45], ['POL', 'TEU', -60], ['LIT', 'TEU', -45], ['LIT', 'GOL', -35], ['MOS', 'NOV', -35], ['MOS', 'KAZ', -50], ['MOS', 'GOL', -50], ['MNG', 'OIR', -65], ['MNG', 'YUA', -55], ['ETH', 'ADA', -65], ['DAI', 'CHA', -60], ['AYU', 'KHM', -55], ['AYU', 'LNA', -40], ['BAH', 'VIJ', -65], ['DLH', 'JNP', -45], ['AZT', 'TLX', -65], ['AZT', 'TAR', -55], ['INC', 'CHM', -50], ['AUS', 'SWI', -50], ['AUS', 'BOH', -25], ['QAR', 'AKK', -60], ['SWE', 'NOV', -30], ['MAM', 'DUL', -30], ['ENG', 'IRE', -45]],
  wars: [{ a: ['OTT'], d: ['HUN', 'POL', 'WAL'], name: 'Krucjata warneńska' }], script: () => [
    { id: 'byz', date: [1453, 4, 6], title: 'Oblężenie Konstantynopola', text: 'Młody sułtan rusza po cesarską stolicę.', actor: 'OTT', needs: ['BYZ'], effects: [{ k: 'war', a: 'OTT', d: 'BYZ' }] },
    { id: 'normandy', date: [1449, 7, 17], title: 'Kampania normandzka', text: 'Francja zrywa rozejm z Anglią.', actor: 'FRA', needs: ['ENG'], effects: [{ k: 'war', a: 'FRA', d: 'ENG' }] },
    { id: 'thirteen', date: [1454, 2, 22], title: 'Prośba Związku Pruskiego', text: 'Stany pruskie proszą króla o inkorporację.', actor: 'POL', needs: ['TEU'], effects: [{ k: 'war', a: 'POL', d: 'TEU' }] },
    { id: 'novgorod', date: [1478, 1, 14], title: 'Koniec wolnego Nowogrodu', text: 'Moskwa zdejmuje dzwon wiecowy.', actor: 'MOS', needs: ['NOV'], effects: [{ k: 'war', a: 'MOS', d: 'NOV' }] },
  ],
};
