import Ball from "../models/Ball.js";
import Prediction from "../models/Prediction.js";
import { broadcastEvent } from "./wsHub.js";

const buckets = ["0-5", "6-10", "11+"];

export const getBucket = (totalRunsInOver) => {
  if (totalRunsInOver <= 5) {
    return "0-5";
  }
  if (totalRunsInOver <= 10) {
    return "6-10";
  }
  return "11+";
};

export const calculatePoints = (predictedBucket, actualBucket) => {
  const predictedIndex = buckets.indexOf(predictedBucket);
  const actualIndex = buckets.indexOf(actualBucket);

  if (predictedIndex === -1 || actualIndex === -1) {
    return 0;
  }

  const difference = Math.abs(predictedIndex - actualIndex);
  if (difference === 0) {
    return 10;
  }
  if (difference === 1) {
    return 3;
  }
  return 0;
};

export const scoreCompletedOver = async (matchId, innings, completedOver) => {
  const balls = await Ball.find({
    matchId,
    innings,
    over: completedOver,
  });
  const totalRunsInOver = balls.reduce(
    (total, ball) => total + ball.runs + ball.extras,
    0
  );
  const actualBucket = getBucket(totalRunsInOver);
  const predictions = await Prediction.find({
    matchId,
    innings,
    over: completedOver,
    scored: false,
  });

  await Promise.all(
    predictions.map(async (prediction) => {
      prediction.points = calculatePoints(prediction.bucket, actualBucket);
      prediction.scored = true;
      await prediction.save();
    })
  );

  broadcastEvent(matchId, {
    type: "leaderboard_update",
    over: completedOver,
    innings,
    actualBucket,
  });

  return { totalRunsInOver, actualBucket };
};
