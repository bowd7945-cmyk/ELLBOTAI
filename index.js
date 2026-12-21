import makeWASocket, { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion } from "@whiskeysockets/baileys";
import pino from "pino";
import sharp from "sharp";
import axios from "axios";
import yts from "yt-search";
import ytdl from "@distube/ytdl-core";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OWNER = "Rafael Rinaldy X RPL B";
const OWNER_NUMBER = (process.env.OWNER_NUMBER || "").replace(/\D/g, "");
const PREFIX = ".";
const SESSION = path.join(ROOT, "session");
const DATA = path.join(ROOT, "data.json");
const TEMP = path.join(os.tmpdir(), "ellbotai");
fs.mkdirSync(TEMP, { recursive: true });
let db = {};
try { db = JSON.parse(fs.readFileSync(DATA, "utf8")); } catch { db = { uno: {} }; }
if (!db.uno) db.uno = {};
const save = () => fs.writeFileSync(DATA, JSON.stringify(db, null, 2));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const menu = [
"╭───「 *ELLBOTAI* 」───",
"│ Owner: " + OWNER,
"├─ GENERAL",
"│ .menu  .ping  .runtime  .owner  .info",
"├─ AI & TOOLS",
"│ .ai <pertanyaan>  .curhat <cerita>",
"│ .translate <kode> <teks>  .brat <teks>",
"├─ MEDIA",
"│ .play <judul>  .ytmp3 <link>  .ytmp4 <link>",
"│ .sticker (balas gambar)  .svid (balas video)",
"├─ GAMES",
"│ .uno start / join / hand / draw / play / end",
"╰────────────────────",
"Downloader bergantung ketersediaan sumber dan batas platform."
].join("\n");

function textOf(m) {
  const x = m.message || {};
  return x.conversation || x.extendedTextMessage?.text || x.imageMessage?.caption || x.videoMessage?.caption || "";
}
function commandOf(s) {
  if (!s.startsWith(PREFIX)) return null;
  const a = s.slice(1).trim().split(/\s+/);
  return { name: (a.shift() || "").toLowerCase(), args: a };
}
function quotedOf(m) {
  const c = m.message?.extendedTextMessage?.contextInfo || m.message?.imageMessage?.contextInfo || m.message?.videoMessage?.contextInfo;
  return c?.quotedMessage ? { message: c.quotedMessage, participant: c.participant } : null;
}
function owner(sender) {
  return OWNER_NUMBER && sender.split("@")[0].replace(/\D/g, "").endsWith(OWNER_NUMBER);
}
async function ai(prompt, role) {
  const q = (role || "Kamu ELLBOTAI, asisten ramah yang menjawab dalam bahasa Indonesia.") + "\n\n" + prompt;
  const r = await axios.get("https://text.pollinations.ai/" + encodeURIComponent(q), { timeout: 45000, responseType: "text" });
  return String(r.data).slice(0, 3500);
}
async function translate(q, lang) {
  const r = await axios.get("https://translate.googleapis.com/translate_a/single", { params: { client: "gtx", sl: "auto", tl: lang, dt: "t", q }, timeout: 20000 });
  return r.data?.[0]?.map(x => x[0]).join("") || "Terjemahan tidak tersedia.";
}
function escape(s) {
  return s.replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
async function brat(s) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#8ace00"/><foreignObject x="25" y="25" width="462" height="462"><div xmlns="http://www.w3.org/1999/xhtml" style="height:462px;display:flex;align-items:center;justify-content:center;text-align:center;font: bold 56px Arial;color:#111;overflow-wrap:anywhere">' + escape(s.slice(0, 90)) + '</div></foreignObject></svg>';
  return sharp(Buffer.from(svg)).webp().toBuffer();
}
const colors = ["merah", "kuning", "hijau", "biru"];
function newUno(jid, creator) {
  const deck = [];
  for (const c of colors) {
    deck.push({ c, v: "0" });
    for (let n = 1; n <= 9; n++) for (let k = 0; k < 2; k++) deck.push({ c, v: String(n) });
    for (const v of ["skip", "reverse", "+2"]) for (let k = 0; k < 2; k++) deck.push({ c, v });
  }
  for (let k = 0; k < 4; k++) { deck.push({ c: "wild", v: "wild" }); deck.push({ c: "wild", v: "+4" }); }
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const hands = {}; hands[creator] = deck.splice(0, 7);
  db.uno[jid] = { players: [creator], hands, deck, top: deck.pop(), turn: 0, direction: 1, color: "" };
  db.uno[jid].color = db.uno[jid].top.c;
  save(); return db.uno[jid];
}
const card = c => c.c.toUpperCase() + " " + c.v.toUpperCase();

async function start() {
  const auth = await useMultiFileAuthState(SESSION);
  const latest = await fetchLatestBaileysVersion();
  const sock = makeWASocket({ version: latest.version, auth: auth.state, logger: pino({ level: "silent" }), browser: ["ELLBOTAI", "Chrome", "1.0"], markOnlineOnConnect: false, syncFullHistory: false });
  sock.ev.on("creds.update", auth.saveCreds);
  let pairingRequested = false;
  sock.ev.on("connection.update", async update => {
    if (!auth.state.creds.registered && OWNER_NUMBER && !pairingRequested && update.connection === "connecting") {
      pairingRequested = true;
      try {
        await wait(1800);
        const code = await sock.requestPairingCode(OWNER_NUMBER);
        console.log("\\nPAIRING CODE ELLBOTAI: " + code + "\\nMasukkan kode ini di WhatsApp > Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon.\\n");
      } catch (error) {
        pairingRequested = false;
        console.error("Gagal membuat pairing code:", error.message);
      }
    }
    if (update.connection === "open") console.log("ELLBOTAI connected.");
    if (update.connection === "close") {
      const code = update.lastDisconnect?.error?.output?.statusCode;
      console.log("Connection closed:", code || "unknown");
      if (code !== DisconnectReason.loggedOut) { await wait(3000); start().catch(console.error); }
      else console.log("Logged out. Remove session folder and pair again.");
    }
  });
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const m of messages) {
      if (!m.message || m.key.fromMe) continue;
      const jid = m.key.remoteJid;
      if (!jid || jid === "status@broadcast") continue;
      const sender = m.key.participant || jid;
      const raw = textOf(m).trim();
      const parsed = commandOf(raw);
      if (!parsed) continue;
      const name = parsed.name, args = parsed.args, input = args.join(" ");
      const reply = value => sock.sendMessage(jid, { text: String(value) }, { quoted: m });
      try {
        if (name === "menu" || name === "help") await reply(menu);
        else if (name === "ping") await reply("Pong! ELLBOTAI aktif.");
        else if (name === "runtime") await reply("Aktif " + Math.floor(process.uptime()) + " detik.");
        else if (name === "owner") await reply("Owner: " + OWNER);
        else if (name === "info") await reply("ELLBOTAI WhatsApp assistant | Node " + process.version);
        else if (name === "ai" || name === "curhat") {
          if (!input) return reply("Tulis pertanyaan/ceritamu setelah ." + name);
          await sock.sendMessage(jid, { react: { text: "🤔", key: m.key } });
          const role = name === "curhat" ? "Dengarkan dengan empati, jangan menghakimi, beri dukungan yang aman. Jangan mengaku psikolog." : undefined;
          await reply(await ai(input, role));
        } else if (name === "translate") {
          const lang = args.shift() || "id", source = args.join(" ");
          if (!source) return reply("Format: .translate en halo apa kabar");
          await reply(await translate(source, lang));
        } else if (name === "brat") {
          if (!input) return reply("Contoh: .brat hello world");
          await sock.sendMessage(jid, { sticker: await brat(input) }, { quoted: m });
        } else if (name === "play") {
          if (!input) return reply("Contoh: .play judul lagu");
          const result = await yts(input), v = result.videos?.[0];
          if (!v) return reply("Video tidak ditemukan.");
          await reply("🎵 " + v.title + "\nChannel: " + v.author.name + "\nDurasi: " + v.timestamp + "\n" + v.url + "\nSaat ini .play mengirim hasil pencarian, bukan audio.");
        } else if (name === "ytmp3" || name === "ytmp4") {
          const url = args[0];
          if (!url || !ytdl.validateURL(url)) return reply("Format: ." + name + " <link YouTube>");
          await reply("Mengunduh... Jika YouTube membatasi akses, proses dapat gagal.");
          const info = await ytdl.getInfo(url);
          const format = name === "ytmp3" ? ytdl.chooseFormat(info.formats, { quality: "highestaudio", filter: "audioonly" }) : ytdl.chooseFormat(info.formats, { quality: "18" });
          if (!format || Number(format.contentLength || 0) > 45 * 1024 * 1024) return reply("File terlalu besar (batas 45 MB).");
          const file = path.join(TEMP, Date.now() + (name === "ytmp3" ? ".mp3" : ".mp4"));
          await new Promise((resolve, reject) => {
            const out = fs.createWriteStream(file), stream = ytdl(url, { format });
            stream.on("error", reject); out.on("error", reject); out.on("finish", resolve); stream.pipe(out);
          });
          const buf = fs.readFileSync(file);
          if (name === "ytmp3") await sock.sendMessage(jid, { audio: buf, mimetype: "audio/mpeg" }, { quoted: m });
          else await sock.sendMessage(jid, { video: buf, mimetype: "video/mp4", caption: info.videoDetails.title }, { quoted: m });
          fs.unlinkSync(file);
        } else if (name === "sticker" || name === "s") {
          const q = quotedOf(m), own = m.message.imageMessage || m.message.videoMessage;
          const media = own || q?.message?.imageMessage || q?.message?.videoMessage;
          if (!media) return reply("Kirim/balas gambar dengan .sticker. Format sticker WhatsApp tidak membawa audio.");
          if (!media.mimetype?.startsWith("image/")) return reply("Stiker video animasi butuh FFmpeg. Stiker WhatsApp tidak mendukung audio; gunakan .svid untuk mengirim ulang video bersuara.");
          const target = own ? m : { key: { remoteJid: jid, participant: q.participant }, message: q.message };
          const buf = await sock.downloadMediaMessage(target, "buffer", {});
          const webp = await sharp(buf).resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp().toBuffer();
          await sock.sendMessage(jid, { sticker: webp }, { quoted: m });
        } else if (name === "svid") {
          const q = quotedOf(m), media = m.message.videoMessage || q?.message?.videoMessage;
          if (!media) return reply("Balas video dengan .svid.");
          const target = m.message.videoMessage ? m : { key: { remoteJid: jid, participant: q.participant }, message: q.message };
          const buf = await sock.downloadMediaMessage(target, "buffer", {});
          await sock.sendMessage(jid, { video: buf, mimetype: media.mimetype || "video/mp4", caption: "Video tetap dengan audio 🔊" }, { quoted: m });
        } else if (name === "uno") {
          const sub = (args[0] || "").toLowerCase(), game = db.uno[jid];
          if (sub === "start") {
            if (game) return reply("UNO sudah berjalan.");
            const g = newUno(jid, sender);
            return reply("UNO dimulai! Kartu atas: " + card(g.top) + "\n" + g.hands[sender].map((c,i) => (i+1) + ". " + card(c)).join("\n") + "\nPemain lain: .uno join");
          }
          if (!game) return reply("Belum ada game. Ketik .uno start");
          if (sub === "join") {
            if (game.players.includes(sender)) return reply("Kamu sudah bergabung.");
            game.players.push(sender); game.hands[sender] = game.deck.splice(0, 7); save(); return reply("Berhasil bergabung ke UNO.");
          }
          if (sub === "end") {
            if (game.players[0] !== sender && !owner(sender)) return reply("Hanya pembuat game/owner.");
            delete db.uno[jid]; save(); return reply("Game diakhiri.");
          }
          if (!game.players.includes(sender)) return reply("Ketik .uno join untuk bergabung.");
          if (sub === "hand") return reply("Kartu kamu:\n" + game.hands[sender].map((c,i) => (i+1) + ". " + card(c)).join("\n") + "\nKartu atas: " + card(game.top));
          if (game.players[game.turn] !== sender) return reply("Belum giliranmu.");
          if (sub === "draw") {
            if (!game.deck.length) return reply("Deck habis.");
            game.hands[sender].push(game.deck.pop()); game.turn = (game.turn + 1) % game.players.length; save(); return reply("Ambil 1 kartu. Giliran berikutnya.");
          }
          if (sub === "play") {
            const color = (args[1] || "").toLowerCase(), value = (args[2] || "").toLowerCase(), hand = game.hands[sender];
            const idx = hand.findIndex(c => c.c === color && c.v === value);
            if (idx < 0) return reply("Kartu tidak ditemukan. Cek .uno hand");
            const c = hand[idx];
            if (c.c !== "wild" && c.c !== game.color && c.v !== game.top.v) return reply("Kartu tidak cocok.");
            if (c.c === "wild" && !colors.includes((args[3] || "").toLowerCase())) return reply("Pilih warna: .uno play wild wild merah");
            hand.splice(idx, 1); game.top = c; game.color = c.c === "wild" ? args[3].toLowerCase() : c.c;
            if (!hand.length) { delete db.uno[jid]; save(); return reply("UNO! Kamu menang!"); }
            if (c.v === "reverse") game.direction *= -1;
            game.turn = (game.turn + game.direction + game.players.length) % game.players.length;
            save(); return reply("Kartu dimainkan: " + card(c) + "\nWarna aktif: " + game.color + "\nGiliran pemain berikutnya.");
          }
          return reply("UNO: start, join, hand, draw, play <warna> <angka/aksi>, end");
        } else await reply("Perintah belum tersedia. Ketik .menu");
      } catch (e) {
        console.error("[COMMAND]", name, e);
        await reply("Gagal menjalankan ." + name + ": " + (e.message || "kesalahan tidak diketahui"));
      }
    }
  });
}
start().catch(err => { console.error("Fatal startup error:", err); process.exit(1); });
