import Ball from "../models/Ball.js";
import Match from "../models/Match.js";
import { scoreCompletedOver } from "./predictions.js";

const listeners = new Set();
const generationQueues = new Map();
let demoInterval = null;
let demoStartPromise = null;

const getRandomOutcome = () => {
  const roll = Math.random();

  if (roll < 0.035) {
    return { runs: 0, extras: 1, extraType: "wide", isLegal: false };
  }
  if (roll < 0.05) {
    return { runs: 0, extras: 1, extraType: "noball", isLegal: false };
  }
  if (roll < 0.09) {
    const wicketTypes = ["bowled", "caught", "lbw"];
    return {
      runs: 0,
      extras: 0,
      extraType: "none",
      isLegal: true,
      isWicket: true,
      wicketType: wicketTypes[Math.floor(Math.random() * wicketTypes.length)],
    };
  }

  const possibleRuns = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 4, 6, 6];
  return {
    runs: possibleRuns[Math.floor(Math.random() * possibleRuns.length)],
    extras: 0,
    extraType: "none",
    isLegal: true,
    isWicket: false,
  };
};

const notifyListeners = (matchId, ball, match) => {
  for (const listener of listeners) {
    Promise.resolve()
      .then(() => listener(matchId, ball, match))
      .catch((error) => console.error("Ball generation listener failed:", error));
  }
};

const resetInnings = (match) => {
  const previousBattingTeam = match.battingTeam;
  match.battingTeam = match.bowlingTeam;
  match.bowlingTeam = previousBattingTeam;
  match.currentInnings += 1;
  match.runs = 0;
  match.wickets = 0;
  match.legalBalls = 0;

  const battersByTeam = {
    IND: ["V. Kohli", "R. Sharma"],
    AUS: ["D. Warner", "S. Smith"],
  };
  const bowlersByTeam = {
    IND: "J. Bumrah",
    AUS: "P. Cummins",
  };

  const batters = battersByTeam[match.battingTeam] ?? ["", ""];
  match.striker = batters[0];
  match.nonStriker = batters[1];
  match.bowler = bowlersByTeam[match.bowlingTeam] ?? "";
};

export const ensureDemoMatch = async () => {
  const existingMatch = await Match.findOne({ matchId: "demo" });
  if (existingMatch) {
    return existingMatch;
  }

  try {
    return await Match.create({
      matchId: "demo",
      title: "IND vs AUS - Live Demo",
      teamA: "IND",
      teamB: "AUS",
      battingTeam: "IND",
      bowlingTeam: "AUS",
      status: "live",
      striker: "V. Kohli",
      nonStriker: "R. Sharma",
      bowler: "P. Cummins",
    });
  } catch (error) {
    if (error.code === 11000) {
      const match = await Match.findOne({ matchId: "demo" });
      if (match) {
        return match;
      }
    }
    throw error;
  }
};

const generateNextBallInSequence = async (matchId) => {
  const match = await Match.findOne({ matchId });
  if (!match) {
    return null;
  }

  const outcome = getRandomOutcome();
  const seq = match.lastSeq + 1;
  const totalRuns = match.runs + outcome.runs + outcome.extras;
  const totalWickets = match.wickets + (outcome.isWicket ? 1 : 0);
  const totalLegalBalls = match.legalBalls + (outcome.isLegal ? 1 : 0);
  const ball = new Ball({
    matchId,
    seq,
    innings: match.currentInnings,
    over: Math.floor(match.legalBalls / 6),
    ballInOver: (match.legalBalls % 6) + 1,
    ...outcome,
    batter: match.striker,
    bowler: match.bowler,
    totalRuns,
    totalWickets,
    totalLegalBalls,
  });

  const inningsComplete = totalWickets >= 10 || totalLegalBalls >= 120;
  match.lastSeq = seq;
  if (inningsComplete) {
    resetInnings(match);
  } else {
    match.runs = totalRuns;
    match.wickets = totalWickets;
    match.legalBalls = totalLegalBalls;
  }

  await ball.save();
  try {
    await match.save();
  } catch (error) {
    await Ball.deleteOne({ _id: ball._id });
    throw error;
  }

  if (outcome.isLegal && totalLegalBalls > 0 && totalLegalBalls % 6 === 0) {
    scoreCompletedOver(matchId, ball.innings, ball.over).catch((error) => {
      console.error("Completed-over scoring failed:", error);
    });
  }

  notifyListeners(matchId, ball, match);
  return { ball, match };
};

export const generateNextBall = (matchId) => {
  const previousGeneration = generationQueues.get(matchId) ?? Promise.resolve();
  const generation = previousGeneration
    .catch(() => {})
    .then(() => generateNextBallInSequence(matchId));

  generationQueues.set(matchId, generation);
  return generation.finally(() => {
    if (generationQueues.get(matchId) === generation) {
      generationQueues.delete(matchId);
    }
  });
};

export const onBallGenerated = (callback) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

export const startDemoSimulator = () => {
  if (demoInterval) {
    return Promise.resolve(demoInterval);
  }
  if (demoStartPromise) {
    return demoStartPromise;
  }

  demoStartPromise = ensureDemoMatch()
    .then(() => {
      if (!demoInterval) {
        demoInterval = setInterval(() => {
          generateNextBall("demo").catch((error) => {
            console.error("Demo simulator failed:", error);
          });
        }, 3000);
      }
      return demoInterval;
    })
    .finally(() => {
      demoStartPromise = null;
    });

  return demoStartPromise;
};
