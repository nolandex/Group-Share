import { Router } from "express";
import {
  getAllGroups,
  setGroupPrice,
  getAllBots,
} from "../bot-manager";

const router = Router();

router.get("/groups", (_req, res) => {
  const bots = getAllBots();
  const botMap = new Map(bots.map((b) => [b.id, b.nomor]));

  const groups = getAllGroups().map((g) => ({
    id: g.id,
    name: g.name,
    botId: g.botId,
    botNomor: botMap.get(g.botId) ?? "",
    memberCount: g.memberCount,
    totalPrice: g.totalPrice,
    pricePerPerson: g.memberCount > 0 ? Math.ceil(g.totalPrice / g.memberCount) : g.totalPrice,
  }));

  res.json(groups);
});

router.put("/groups/:groupId/price", (req, res) => {
  const rawId = req.params.groupId;
  const groupId = decodeURIComponent(rawId);
  const { totalPrice } = req.body as { totalPrice?: number };

  if (!totalPrice || typeof totalPrice !== "number" || totalPrice <= 0) {
    res.status(400).json({ error: "totalPrice harus angka positif" });
    return;
  }

  setGroupPrice(groupId, totalPrice);

  const bots = getAllBots();
  const botMap = new Map(bots.map((b) => [b.id, b.nomor]));
  const groups = getAllGroups();
  const group = groups.find((g) => g.id === groupId);

  if (!group) {
    res.status(404).json({ error: "Grup tidak ditemukan" });
    return;
  }

  res.json({
    id: group.id,
    name: group.name,
    botId: group.botId,
    botNomor: botMap.get(group.botId) ?? "",
    memberCount: group.memberCount,
    totalPrice: group.totalPrice,
    pricePerPerson: group.memberCount > 0 ? Math.ceil(group.totalPrice / group.memberCount) : group.totalPrice,
  });
});

export default router;
