import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  delay,
  fetchLatestBaileysVersion,
  type WASocket,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import { logger } from "./lib/logger";
import * as fs from "fs";
import * as path from "path";

const PREFIX = "!";
const HARGA_DEFAULT = 300000;
const SESSIONS_DIR = process.env["SESSIONS_DIR"] || "./sessions";

export type BotStatus =
  | "connecting"
  | "connected"
  | "disconnected"
  | "waiting_pairing";

export interface BotConfig {
  id: string;
  nomor: string;
  folderSesi: string;
}

export interface BotState extends BotConfig {
  status: BotStatus;
  pairingCode: string | null;
  socket: WASocket | null;
  groups: Map<string, GroupState>;
}

export interface GroupState {
  id: string;
  name: string;
  botId: string;
  memberCount: number;
  totalPrice: number;
}

const bots = new Map<string, BotState>();
const groupPrices = new Map<string, number>();

function formatRupiah(angka: number): string {
  return "Rp " + Math.ceil(angka).toLocaleString("id-ID");
}

function getFolderSesi(nomor: string): string {
  return path.join(SESSIONS_DIR, `sesi_${nomor}`);
}

function ensureSessionsDir(): void {
  if (!fs.existsSync(SESSIONS_DIR)) {
    fs.mkdirSync(SESSIONS_DIR, { recursive: true });
  }
}

async function connectBot(bot: BotState): Promise<void> {
  ensureSessionsDir();

  const { state, saveCreds } = await useMultiFileAuthState(bot.folderSesi);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    auth: state,
    version,
    printQRInTerminal: false,
    logger: require("pino")({ level: "silent" }) as any,
    browser: ["Mac OS", "Chrome", "120.0.0.0"],
  });

  bot.socket = sock;

  if (!sock.authState.creds.registered) {
    bot.status = "waiting_pairing";
    setTimeout(async () => {
      try {
        let code = await sock.requestPairingCode(bot.nomor);
        code = code?.match(/.{1,4}/g)?.join("-") || code;
        bot.pairingCode = code;
        logger.info({ nomor: bot.nomor, code }, "Pairing code generated");
      } catch (err) {
        logger.error({ err, nomor: bot.nomor }, "Failed to get pairing code");
      }
    }, 5000);
  }

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === "close") {
      const alasan =
        lastDisconnect?.error instanceof Boom
          ? (lastDisconnect.error as Boom).output.statusCode
          : 0;
      bot.status = "disconnected";
      bot.socket = null;
      if (alasan !== DisconnectReason.loggedOut) {
        logger.info({ nomor: bot.nomor }, "Reconnecting bot");
        bot.status = "connecting";
        setTimeout(() => connectBot(bot), 3000);
      } else {
        logger.warn({ nomor: bot.nomor }, "Bot logged out");
      }
    } else if (connection === "open") {
      bot.status = "connected";
      bot.pairingCode = null;
      logger.info({ nomor: bot.nomor }, "Bot connected");
      loadGroups(bot);
    } else if (connection === "connecting") {
      bot.status = "connecting";
    }
  });

  sock.ev.on("group-participants.update", async (update) => {
    const { id, action } = update;
    try {
      await delay(2000);
      const metadata = await sock.groupMetadata(id);
      const namaGrup = metadata.subject;
      const jumlahAnggota = metadata.participants.length;

      const existing = bot.groups.get(id);
      if (existing) {
        existing.memberCount = jumlahAnggota;
        existing.name = namaGrup;
      } else {
        bot.groups.set(id, {
          id,
          name: namaGrup,
          botId: bot.id,
          memberCount: jumlahAnggota,
          totalPrice: groupPrices.get(id) ?? HARGA_DEFAULT,
        });
      }

      const totalHargaGrup = groupPrices.get(id) ?? HARGA_DEFAULT;
      const hargaPerOrang = totalHargaGrup / jumlahAnggota;

      let teksStatus =
        action === "add"
          ? "*ANGGOTA BARU BERGABUNG!*"
          : action === "remove"
            ? "*ANGGOTA TELAH KELUAR/DI-KICK!*"
            : "";
      if (!teksStatus) return;

      let pesan = `${teksStatus}\n`;
      pesan += `Grup: *${namaGrup}*\n`;
      pesan += `─────────────────────────\n`;
      pesan += `Target Tagihan : *${formatRupiah(totalHargaGrup)}*\n`;
      pesan += `Jumlah Anggota : *${jumlahAnggota} orang*\n`;
      pesan += `*Biaya Per Orang : ${formatRupiah(hargaPerOrang)}*\n`;
      pesan += `─────────────────────────`;

      await sock.sendMessage(id, { text: pesan });
    } catch (err) {
      logger.error({ err }, "Error handling participant update");
    }
  });

  sock.ev.on("messages.upsert", async (chat) => {
    const msg = chat.messages[0];
    if (!msg.message || msg.key.fromMe) return;

    const remoteJid = msg.key.remoteJid;
    if (!remoteJid) return;
    const isGroup = remoteJid.endsWith("@g.us");
    const isiChat =
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      "";

    if (!isiChat.startsWith(PREFIX)) return;
    const argumen = isiChat.slice(PREFIX.length).trim().split(/ +/);
    const perintah = argumen.shift()?.toLowerCase() ?? "";

    if (perintah === "patungan" && isGroup) {
      try {
        const metadata = await sock.groupMetadata(remoteJid);
        const jumlahAnggota = metadata.participants.length;
        const totalHargaGrup = groupPrices.get(remoteJid) ?? HARGA_DEFAULT;
        const hargaPerOrang = totalHargaGrup / jumlahAnggota;

        let info = `Total Tagihan : *${formatRupiah(totalHargaGrup)}*\n`;
        info += `Total Anggota : *${jumlahAnggota} orang*\n`;
        info += `*Biaya Per Orang : ${formatRupiah(hargaPerOrang)}*\n`;
        info += `───────────────────\n`;
        info += `*LINK KONFIRMASI:* https://wa.me/${bot.nomor}?text=Halo%20saya%20sudah%20bayar%20patungan`;

        const qrisSpesifik = `./qris_sesi_${bot.nomor}.jpg`;
        const qrisDefault = "./qris.jpg";

        if (fs.existsSync(qrisSpesifik)) {
          const buf = fs.readFileSync(qrisSpesifik);
          await sock.sendMessage(remoteJid, { image: buf, caption: info }, { quoted: msg });
        } else if (fs.existsSync(qrisDefault)) {
          const buf = fs.readFileSync(qrisDefault);
          await sock.sendMessage(remoteJid, { image: buf, caption: info }, { quoted: msg });
        } else {
          await sock.sendMessage(
            remoteJid,
            { text: info + "\n\n_File gambar QRIS tidak ditemukan!_" },
            { quoted: msg },
          );
        }
      } catch (err) {
        logger.error({ err }, "Error handling !patungan");
      }
    }

    if (perintah === "setharga" && isGroup) {
      const hargaBaru = parseInt(argumen[0] ?? "");
      if (isNaN(hargaBaru) || hargaBaru <= 0) return;

      groupPrices.set(remoteJid, hargaBaru);
      const existing = bot.groups.get(remoteJid);
      if (existing) existing.totalPrice = hargaBaru;

      try {
        const metadata = await sock.groupMetadata(remoteJid);
        const jumlahAnggota = metadata.participants.length;
        const hargaPerOrang = hargaBaru / jumlahAnggota;

        let pesan = `*Target Patungan Berhasil Diubah!*\n\n`;
        pesan += `Tagihan Baru : *${formatRupiah(hargaBaru)}*\n`;
        pesan += `*Biaya Baru/Orang : ${formatRupiah(hargaPerOrang)}* (${jumlahAnggota} anggota)`;

        await sock.sendMessage(remoteJid, { text: pesan }, { quoted: msg });
      } catch (err) {
        logger.error({ err }, "Error handling !setharga");
      }
    }
  });

  sock.ev.on("groups.update", async (updates) => {
    for (const update of updates) {
      const gid = update.id as string | undefined;
      if (update.subject && gid && bot.groups.has(gid)) {
        const g = bot.groups.get(gid)!;
        g.name = update.subject;
      }
    }
  });
}

async function loadGroups(bot: BotState): Promise<void> {
  try {
    if (!bot.socket) return;
    const groups = await bot.socket.groupFetchAllParticipating();
    for (const [id, meta] of Object.entries(groups)) {
      bot.groups.set(id, {
        id,
        name: meta.subject,
        botId: bot.id,
        memberCount: meta.participants.length,
        totalPrice: groupPrices.get(id) ?? HARGA_DEFAULT,
      });
    }
    logger.info({ nomor: bot.nomor, count: bot.groups.size }, "Groups loaded");
  } catch (err) {
    logger.error({ err }, "Failed to load groups");
  }
}

export function addBot(nomor: string): BotState {
  const id = `bot_${nomor}`;
  if (bots.has(id)) {
    return bots.get(id)!;
  }

  const folderSesi = getFolderSesi(nomor);
  const bot: BotState = {
    id,
    nomor,
    folderSesi,
    status: "connecting",
    pairingCode: null,
    socket: null,
    groups: new Map(),
  };

  bots.set(id, bot);
  connectBot(bot).catch((err) =>
    logger.error({ err, nomor }, "Failed to connect bot"),
  );
  return bot;
}

export function removeBot(id: string): boolean {
  const bot = bots.get(id);
  if (!bot) return false;

  try {
    bot.socket?.end(undefined);
  } catch {}

  bots.delete(id);

  try {
    if (fs.existsSync(bot.folderSesi)) {
      fs.rmSync(bot.folderSesi, { recursive: true, force: true });
    }
  } catch (err) {
    logger.error({ err }, "Failed to remove session folder");
  }

  return true;
}

export function getBot(id: string): BotState | undefined {
  return bots.get(id);
}

export function getAllBots(): BotState[] {
  return Array.from(bots.values());
}

export function getAllGroups(): GroupState[] {
  const all: GroupState[] = [];
  for (const bot of bots.values()) {
    for (const group of bot.groups.values()) {
      all.push({
        ...group,
        totalPrice: groupPrices.get(group.id) ?? group.totalPrice,
      });
    }
  }
  return all;
}

export function setGroupPrice(groupId: string, price: number): boolean {
  groupPrices.set(groupId, price);

  for (const bot of bots.values()) {
    const g = bot.groups.get(groupId);
    if (g) {
      g.totalPrice = price;
      return true;
    }
  }
  return false;
}

export function getStats() {
  const allBots = getAllBots();
  const allGroups = getAllGroups();
  const totalMembers = allGroups.reduce((s, g) => s + g.memberCount, 0);

  return {
    totalBots: allBots.length,
    connectedBots: allBots.filter((b) => b.status === "connected").length,
    totalGroups: allGroups.length,
    totalMembers,
  };
}

export function loadSavedBots(): void {
  ensureSessionsDir();
  try {
    const entries = fs.readdirSync(SESSIONS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name.startsWith("sesi_")) {
        const nomor = entry.name.replace("sesi_", "");
        if (/^\d+$/.test(nomor)) {
          logger.info({ nomor }, "Restoring saved bot session");
          addBot(nomor);
        }
      }
    }
  } catch (err) {
    logger.error({ err }, "Failed to load saved bots");
  }
}
