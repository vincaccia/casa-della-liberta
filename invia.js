// Manda le notifiche di Casa della Libertà agli orari scritti in orari.json (ora italiana).
const webpush = require('web-push');
const fs = require('fs');

const orari = JSON.parse(fs.readFileSync('orari.json', 'utf8'));
let stato = {};
try { stato = JSON.parse(fs.readFileSync('stato.json', 'utf8')); } catch (e) {}

const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false
}).formatToParts(new Date()).map(x => [x.type, x.value]));
const oggi = `${p.year}-${p.month}-${p.day}`;
const giorno = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(p.weekday);
const adesso = (+p.hour % 24) * 60 + +p.minute;

const pick = a => a[Math.floor(Math.random() * a.length)];
const FASCE = [
  { id: 'sera', giorni: [0,1,2,3,4,5,6], title: 'Lavello vuoto 🎧', body: [
    'Stasera serie, audiolibro o podcast? Dieci minuti e il lavello è libero.',
    'Il tuo episodio ti aspetta al lavello. Poi lettiera e riordino lampo.',
    'Ultimo giro della giornata: lavello, Mia, cinque minuti di ordine. E poi relax.'] },
  { id: 'sabato', giorni: [6], title: 'Sabato mattina ☀️', body: [
    'Un\'oretta adesso e il pomeriggio è tutto tuo.',
    'Lavatrici, polvere e i compiti del giorno: dopo, weekend libero.'] },
  { id: 'lunmar', giorni: [1,2], title: 'Giorno forte 💪', body: [
    'Apri Casa della Libertà: oggi ci sono i compiti grandi, uno alla volta.',
    'Oggi si fanno punti. Il weekend ti ringrazierà.'] }
];

const test = process.env.TEST === 'true';
const daInviare = [];
for (const f of FASCE) {
  const [h, m] = String(orari[f.id] || '').split(':').map(Number);
  if (Number.isNaN(h) || !f.giorni.includes(giorno)) continue;
  const diff = adesso - (h * 60 + (m || 0));
  if (diff >= 0 && diff < 120 && stato[f.id] !== oggi) { daInviare.push(f); stato[f.id] = oggi; }
}
if (test) daInviare.push({ id: 'test', title: 'Prova riuscita 🎉', body: ['Le notifiche di Casa della Libertà funzionano. Mia approva.'] });

(async () => {
  if (!daInviare.length) { console.log('Niente da inviare alle', p.hour + ':' + p.minute); return; }
  webpush.setVapidDetails('mailto:casa-liberta@example.com', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  let subs = JSON.parse(process.env.PUSH_SUBSCRIPTION || '[]');
  if (!Array.isArray(subs)) subs = [subs];
  for (const f of daInviare) for (const s of subs) {
    try {
      await webpush.sendNotification(s, JSON.stringify({ slot: f.id, title: f.title, body: pick(f.body), tag: f.id }));
      console.log('Inviata:', f.id);
    } catch (e) {
      console.log('Errore', e.statusCode, e.body || e.message);
      if (e.statusCode === 404 || e.statusCode === 410) console.log('Il codice del telefono è scaduto: riattiva le notifiche nell\'app e aggiorna il segreto PUSH_SUBSCRIPTION.');
      process.exitCode = 1;
    }
  }
  fs.writeFileSync('stato.json', JSON.stringify(stato, null, 2) + '\n');
})();
