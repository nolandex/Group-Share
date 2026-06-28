import { Router } from "express";
import { getStats } from "../bot-manager";

const router = Router();

router.get("/stats", (_req, res) => {
  res.json(getStats());
});

export default router;
