import { Router, type IRouter } from "express";
import healthRouter from "./health";
import botsRouter from "./bots";
import groupsRouter from "./groups";
import statsRouter from "./stats";

const router: IRouter = Router();

router.use(healthRouter);
router.use(botsRouter);
router.use(groupsRouter);
router.use(statsRouter);

export default router;
