// Envoie le "mot du jour" en notification push.
// Lancé chaque heure par GitHub Actions (.github/workflows/mot-du-jour.yml).
//
// MODE=auto  -> envoie le mot du jour s'il n'a pas encore été envoyé aujourd'hui
//               et que l'heure choisie (heure de Paris) est passée
// MODE=next  -> envoie tout de suite le prochain mot de la file
// MODE=test  -> envoie une notification de test (ne consomme aucun mot)

import crypto from 'node:crypto';
import webpush from 'web-push';

const { PASSPHRASE, GITHUB_TOKEN, REPO, MODE = 'auto' } = process.env;
const FILE = 'data.enc.json';
const TZ = 'Europe/Paris';
const API = `${process.env.GITHUB_API_URL || 'https://api.github.com'}/repos/${REPO}/contents/${FILE}`;

if (!PASSPHRASE) fail("Le secret PASSPHRASE n'est pas configuré (Settings > Secrets and variables > Actions).");
if (!GITHUB_TOKEN || !REPO) fail('GITHUB_TOKEN ou REPO manquant.');

function fail(msg) {
  console.error('❌ ' + msg);
  process.exit(1);
}

// ---------- chiffrement (même format que admin.html) ----------
function decrypt(box) {
  const salt = Buffer.from(box.salt, 'base64');
  const iv = Buffer.from(box.iv, 'base64');
  const ct = Buffer.from(box.ct, 'base64');
  const key = crypto.pbkdf2Sync(PASSPHRASE, salt, box.iter, 32, 'sha256');
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(ct.subarray(ct.length - 16));
  try {
    const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
    return JSON.parse(pt.toString('utf8'));
  } catch {
    fail('Impossible de déchiffrer : le secret PASSPHRASE ne correspond pas au mot de passe de la page admin.');
  }
}

function encrypt(data, iter) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(PASSPHRASE, salt, iter, 32, 'sha256');
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final(), c.getAuthTag()]);
  return { v: 1, kdf: 'PBKDF2-SHA256', iter, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64') };
}

// ---------- GitHub ----------
async function gh(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.headers || {}),
    },
  });
  return res;
}

async function load() {
  const res = await gh(API);
  if (res.status === 404) return null;
  if (!res.ok) fail(`Lecture de ${FILE} impossible (${res.status}) : ${await res.text()}`);
  const json = await res.json();
  const box = JSON.parse(Buffer.from(json.content, 'base64').toString('utf8'));
  return { data: decrypt(box), sha: json.sha, iter: box.iter };
}

// Relit les données à jour, applique la modification et enregistre (réessaie en cas de conflit).
async function update(mutate, message) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const cur = await load();
    mutate(cur.data);
    const content = Buffer.from(JSON.stringify(encrypt(cur.data, cur.iter))).toString('base64');
    const res = await gh(API, {
      method: 'PUT',
      body: JSON.stringify({ message, content, sha: cur.sha }),
    });
    if (res.ok) return;
    if (res.status === 409 || res.status === 422) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    fail(`Enregistrement impossible (${res.status}) : ${await res.text()}`);
  }
  fail("Enregistrement impossible après plusieurs essais (conflit).");
}

// ---------- dates ----------
function parisNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
    }).formatToParts(process.env.FAKE_NOW ? new Date(process.env.FAKE_NOW) : new Date()).map((p) => [p.type, p.value]),
  );
  return { today: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

// ---------- choix du message ----------
function pickMessage(data, today) {
  const queue = data.queue || [];
  // 1) un mot programmé pour aujourd'hui (ou en retard)
  const dated = queue
    .filter((m) => m.date && m.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (dated) return { msg: dated, fromQueue: true };
  // 2) le prochain mot sans date
  const next = queue.find((m) => !m.date);
  if (next) return { msg: next, fromQueue: true };
  // 3) file vide : on renvoie un ancien mot au hasard (si activé)
  const sent = data.sent || [];
  if ((data.settings?.whenEmpty ?? 'repeat') === 'repeat' && sent.length) {
    const pool = sent.length > 7 ? sent.slice(7) : sent; // évite les 7 derniers
    const msg = pool[Math.floor(Math.random() * pool.length)];
    return { msg: { id: `${msg.id}-r${today}`, text: msg.text }, fromQueue: false };
  }
  return null;
}

async function sendAll(data, payload) {
  const v = data.vapid;
  webpush.setVapidDetails(v.subject || `https://${REPO.split('/')[0]}.github.io`, v.publicKey, v.privateKey);
  const dead = [];
  let ok = 0;
  for (const sub of data.subscriptions) {
    try {
      await webpush.sendNotification(sub.subscription, JSON.stringify(payload), { TTL: 60 * 60 * 24, urgency: 'normal' });
      ok++;
      console.log(`✅ Envoyé à « ${sub.label || 'appareil'} »`);
    } catch (e) {
      console.warn(`⚠️ Échec pour « ${sub.label || 'appareil'} » : ${e.statusCode || ''} ${e.body || e.message}`);
      if (e.statusCode === 404 || e.statusCode === 410) dead.push(sub.subscription.endpoint);
    }
  }
  return { ok, dead };
}

// ---------- grandes fêtes & rappel mensuel ----------
// fête prévue aujourd'hui (date au format MM-JJ, tous les ans) avec un message écrit
function todaysEvent(data, today) {
  const md = today.slice(5);
  return (data.events || []).find((e) => e.md === md && e.text?.trim() && e.lastSent !== today) || null;
}

// "1 an et 3 mois", "5 mois", "2 ans"
function duree(months) {
  const y = Math.floor(months / 12), m = months % 12;
  const ys = y ? `${y} an${y > 1 ? 's' : ''}` : '';
  const ms = m ? `${m} mois` : '';
  return ys && ms ? `${ys} et ${ms}` : ys || ms;
}

// si aujourd'hui est le jour du mois de votre rencontre : nombre de mois ensemble
function monthsTogether(data, today) {
  const c = data.couple;
  if (!c?.start || c.monthly === false) return 0;
  const [sy, sm, sd] = c.start.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate(); // dernier jour du mois
  if (td !== Math.min(sd, last)) return 0;
  const months = (ty - sy) * 12 + (tm - sm);
  return months > 0 ? months : 0;
}

// ---------- main ----------
const cur = await load();
if (!cur) fail("Pas encore de données : ouvre la page admin et clique sur « Initialiser ».");
const { data } = cur;
const { today, hour } = parisNow();
const s = data.settings || {};
const from = s.from || '';
let failed = false;

if (!data.subscriptions?.length) {
  console.log("ℹ️ Aucun appareil enregistré pour l'instant : rien à envoyer.");
  process.exit(0);
}

async function deliver(payload, after, label) {
  const { ok, dead } = await sendAll(data, payload);
  await update((d) => {
    d.subscriptions = (d.subscriptions || []).filter((x) => !dead.includes(x.subscription.endpoint));
    if (ok) after(d);
  }, ok ? label : 'Nettoyage des appareils expirés');
  if (!ok) { failed = true; console.error(`❌ « ${label} » n'a pu être envoyé à aucun appareil.`); }
  else console.log(`💌 ${label} : « ${payload.body.slice(0, 60)}${payload.body.length > 60 ? '…' : ''} »`);
  return ok;
}

if (MODE === 'test') {
  await deliver({ id: `test-${Date.now()}`, test: true, title: 'Test 💌', body: 'Si tu vois ça, les notifications marchent !', sentAt: new Date().toISOString() }, () => {}, 'Test');
  process.exit(failed ? 1 : 0);
}

const h = Number(s.hour ?? 8);
if (MODE === 'auto' && hour < h) {
  console.log(`ℹ️ Il est ${hour}h à Paris, les envois sont prévus à ${h}h.`);
  process.exit(0);
}

// 1) le mot du jour (ou le message spécial d'une grande fête, qui le remplace)
if (MODE === 'next' || data.lastSentDate !== today) {
  const sentAt = new Date().toISOString();
  const ev = MODE === 'auto' ? todaysEvent(data, today) : null;
  if (ev) {
    const payload = { id: `ev-${ev.id}-${today}`, kind: 'event', title: ev.title || ev.name, body: ev.text.trim(), from, sentAt };
    await deliver(payload, (d) => {
      const e = (d.events || []).find((x) => x.id === ev.id);
      if (e) e.lastSent = today;
      d.sent = [{ id: payload.id, text: payload.body, sentAt, event: ev.name }, ...(d.sent || [])];
      d.lastSentDate = today;
    }, `Message spécial « ${ev.name} » envoyé`);
  } else {
    const pick = pickMessage(data, today);
    if (!pick) {
      console.log("ℹ️ Plus aucun mot en attente : pas de mot du jour. Écris-en de nouveaux dans la page admin !");
    } else {
      const payload = { id: pick.msg.id, title: s.title || 'Un petit mot pour toi 💌', body: pick.msg.text, from, sentAt };
      await deliver(payload, (d) => {
        if (pick.fromQueue) d.queue = (d.queue || []).filter((m) => m.id !== pick.msg.id);
        d.sent = [{ id: payload.id, text: payload.body, sentAt, repeat: !pick.fromQueue || undefined }, ...(d.sent || [])];
        d.lastSentDate = today;
      }, 'Mot du jour envoyé');
    }
  }
} else {
  console.log(`ℹ️ Le mot du jour (${today}) a déjà été envoyé.`);
}

// 2) le rappel du mois (« ça fait 1 an et 3 mois qu'on est ensemble »)
const months = MODE === 'auto' ? monthsTogether(data, today) : 0;
if (months && data.lastMonthlyDate !== today) {
  const d = duree(months);
  const tpl = data.couple.template || "Ça fait {duree} qu'on est ensemble. Je t'aime encore plus qu'au premier jour 💕";
  const payload = {
    id: `mois-${today}`,
    kind: 'monthly',
    title: months % 12 === 0 ? `Joyeux ${d} ensemble ! 🎉` : `${d} ensemble 💕`,
    body: tpl.replaceAll('{duree}', d),
    from,
    sentAt: new Date().toISOString(),
  };
  await deliver(payload, (dd) => {
    dd.lastMonthlyDate = today;
    dd.sent = [{ id: payload.id, text: payload.body, sentAt: payload.sentAt, event: payload.title }, ...(dd.sent || [])];
  }, `Rappel des ${d} envoyé`);
}

if (failed) fail("Au moins un envoi a échoué (son code d'appareil a peut-être expiré).");
