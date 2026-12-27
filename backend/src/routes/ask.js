import express from "express";
import Ball from "../models/Ball.js";
import Match from "../models/Match.js";
import { answerMatchQuestion } from "../services/ai.js";
import { calcRunRate, formatOvers } from "../utils/score.js";
import { getRealMatchById } from "./realMatches.js";

const router = express.Router();

const summarizeBatters = (balls) => {
  const batters = new Map();

  for (const ball of balls) {
    if (!ball.batter) {
      continue;
    }

    const stats = batters.get(ball.batter) ?? {
      name: ball.batter,
      runs: 0,
      balls: 0,
    };
    stats.runs += ball.runs ?? 0;
    stats.balls += ball.isLegal ? 1 : 0;
    batters.set(ball.batter, stats);
  }

  return [...batters.values()].sort(
    (left, right) => right.runs - left.runs || left.name.localeCompare(right.name)
  );
};

const summarizeBowlers = (balls) => {
  const bowlers = new Map();

  for (const ball of balls) {
    if (!ball.bowler) {
      continue;
    }

    const stats = bowlers.get(ball.bowler) ?? {
      name: ball.bowler,
      wickets: 0,
      runsConceded: 0,
      legalBalls: 0,
    };
    stats.wickets += ball.isWicket ? 1 : 0;
    stats.runsConceded += (ball.runs ?? 0) + (ball.extras ?? 0);
    stats.legalBalls += ball.isLegal ? 1 : 0;
    bowlers.set(ball.bowler, stats);
  }

  return [...bowlers.values()].sort(
    (left, right) =>
      right.wickets - left.wickets ||
      left.runsConceded - right.runsConceded ||
      left.name.localeCompare(right.name)
  );
};

router.post("/:id/ask", async (req, res, next) => {
  const { question } = req.body ?? {};
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ error: "Question is required" });
  }

  try {
    const match = await Match.findOne({ matchId: req.params.id });
    if (!match) {
      const realMatch = await getRealMatchById(req.params.id);
      if (!realMatch) {
        return res.status(404).json({ error: "Match not found" });
      }

      const matchSummary = {
        isRealMatch: true,
        matchId: realMatch.id,
        title: realMatch.name,
        matchType: realMatch.matchType,
        status: realMatch.status,
        venue: realMatch.venue,
        date: realMatch.date,
        teams: Array.isArray(realMatch.teams) ? realMatch.teams : [],
        score: Array.isArray(realMatch.score)
          ? realMatch.score
              .filter((innings) => innings && typeof innings === "object")
              .map(({ r, w, o, inning }) => ({ r, w, o, inning }))
          : [],
      };
      const answer = await answerMatchQuestion(matchSummary, question.trim());
      return res.json({ answer });
    }

    const balls = await Ball.find({
      matchId: req.params.id,
      innings: match.currentInnings,
    }).sort({ seq: 1 });

    const matchSummary = {
      matchId: match.matchId,
      title: match.title,
      status: match.status,
      battingTeam: match.battingTeam,
      bowlingTeam: match.bowlingTeam,
      score: match.runs,
      wickets: match.wickets,
      overs: formatOvers(match.legalBalls),
      runRate: calcRunRate(match.runs, match.legalBalls),
      topScorers: summarizeBatters(balls),
      topBowlers: summarizeBowlers(balls),
      recentBalls: balls.slice(-10).map((ball) => ({
        seq: ball.seq,
        over: ball.over,
        ballInOver: ball.ballInOver,
        commentary: ball.commentary,
        runs: ball.runs,
        extras: ball.extras,
        isWicket: ball.isWicket,
        wicketType: ball.wicketType,
        batter: ball.batter,
        bowler: ball.bowler,
      })),
    };

    const answer = await answerMatchQuestion(matchSummary, question.trim());
    return res.json({ answer });
  } catch (error) {
    next(error);
  }
});

export default router;
