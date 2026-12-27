import express from "express";
import Match from "../models/Match.js";
import Prediction from "../models/Prediction.js";
import User from "../models/User.js";
import { authenticate } from "../middleware/auth.js";
import { getRealMatchById } from "./realMatches.js";

const validBuckets = ["0-5", "6-10", "11+"];
const router = express.Router();

router.post("/:id/predictions", authenticate, async (req, res, next) => {
  const { innings, over, bucket } = req.body ?? {};

  if (
    !Number.isInteger(innings) ||
    innings < 0 ||
    !Number.isInteger(over) ||
    over < 0 ||
    !validBuckets.includes(bucket)
  ) {
    return res.status(400).json({ error: "Invalid prediction" });
  }

  try {
    const match = await Match.findOne({ matchId: req.params.id });
    if (!match) {
      const realMatch = await getRealMatchById(req.params.id);
      if (!realMatch) {
        return res.status(404).json({ error: "Match not found" });
      }
    }

    if (match && (
      innings < match.currentInnings ||
      (innings === match.currentInnings && match.legalBalls > over * 6)
    )) {
      return res
        .status(400)
        .json({ error: "Predictions for this over are locked" });
    }

    const predictionKey = {
      matchId: req.params.id,
      userId: req.user.id,
      innings,
      over,
    };

    const existingPrediction = await Prediction.findOne(predictionKey);
    if (existingPrediction) {
      return res
        .status(409)
        .json({ error: "You already predicted for this over" });
    }

    const prediction = await Prediction.create({
      ...predictionKey,
      bucket,
    });

    return res.status(201).json({ prediction });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ error: "You already predicted for this over" });
    }
    next(error);
  }
});

router.get("/:id/leaderboard", async (req, res, next) => {
  try {
    const leaderboard = await Prediction.aggregate([
      { $match: { matchId: req.params.id } },
      {
        $group: {
          _id: "$userId",
          points: { $sum: "$points" },
          predictionsCount: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: User.collection.name,
          localField: "_id",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: "$user" },
      {
        $project: {
          _id: 0,
          userId: "$_id",
          name: "$user.name",
          points: 1,
          predictionsCount: 1,
        },
      },
      { $sort: { points: -1 } },
    ]);

    return res.json({ leaderboard });
  } catch (error) {
    next(error);
  }
});

export default router;
