import express from "express";
import Ball from "../models/Ball.js";
import Match from "../models/Match.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { generateNextBall } from "../services/simulator.js";
import { calcRunRate, formatOvers } from "../utils/score.js";

const router = express.Router();

router.get("/", async (_req, res, next) => {
  try {
    const matches = await Match.find();
    return res.json(
      matches.map((match) => ({
        ...match.toObject(),
        overs: formatOvers(match.legalBalls),
        runRate: calcRunRate(match.runs, match.legalBalls),
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.get("/:id/balls", async (req, res, next) => {
  try {
    const parsedSince = Number.parseInt(req.query.since ?? "0", 10);
    const since = Number.isNaN(parsedSince) ? 0 : parsedSince;
    const balls = await Ball.find({
      matchId: req.params.id,
      seq: { $gt: since },
    }).sort({ seq: 1 });

    return res.json({ balls });
  } catch (error) {
    next(error);
  }
});

router.post(
  "/:id/simulate",
  authenticate,
  requireRole("admin"),
  async (req, res, next) => {
    try {
      const result = await generateNextBall(req.params.id);
      if (!result) {
        return res.status(404).json({ error: "Match not found" });
      }
      return res.json(result);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
