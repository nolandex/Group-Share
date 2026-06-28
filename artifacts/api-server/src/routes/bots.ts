import { Router } from "express";
import {
  addBot,
  removeBot,
  getBot,
  getAllBots,
  type BotState,
} from "../bot-manager";

const router = Router();

function serializeBot(bot: BotState) {
  return {
    id: bot.id,
    nomor: bot.nomor,
    folderSesi: bot.folderSesi,
    status: bot.status,
    groupCount: bot.groups.size,
    pairingCode: bot.pairingCode ?? null,
  };
}

router.get("/bots", (_req, res) => {
  const bots = getAllBots().map(serializeBot);
  res.json(bots);
});

router.post("/bots", (req, res) => {
  const { nomor } = req.body as { nomor?: string };
  if (!nomor || !/^\d{10,15}$/.test(nomor)) {
    res.status(400).json({ error: "Nomor tidak valid. Format: 628xxx (10-15 digit)" });
    return;
  }

  const bot = addBot(nomor);
  res.status(201).json(serializeBot(bot));
});

router.delete("/bots/:botId", (req, res) => {
  const { botId } = req.params;
  const removed = removeBot(botId);
  if (!removed) {
    res.status(404).json({ error: "Bot tidak ditemukan" });
    return;
  }
  res.json({ message: "Bot berhasil dihapus" });
});

router.get("/bots/:botId/pairing-code", (req, res) => {
  const { botId } = req.params;
  const bot = getBot(botId);
  if (!bot) {
    res.status(404).json({ error: "Bot tidak ditemukan" });
    return;
  }
  res.json({
    pairingCode: bot.pairingCode ?? null,
    status: bot.status,
  });
});

export default router;
