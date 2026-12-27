import dotenv from "dotenv";
import { createServer } from "node:http";
import express from "express";
import cors from "cors";
import connectDB from "./config/db.js";
import authRoutes from "./routes/auth.js";
import matchesRoutes from "./routes/matches.js";
import predictionsRoutes from "./routes/predictions.js";
import chatRoutes from "./routes/chat.js";
import askRoutes from "./routes/ask.js";
import realMatchesRoutes from "./routes/realMatches.js";
import Ball from "./models/Ball.js";
import {
  onBallGenerated,
  startDemoSimulator,
} from "./services/simulator.js";
import {
  broadcastBall,
  broadcastEvent,
  initWebSocketHub,
} from "./services/wsHub.js";
import { generateBallCommentary } from "./services/ai.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchesRoutes);
app.use("/api/matches", predictionsRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", askRoutes);
app.use("/api/real-matches", realMatchesRoutes);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

const server = createServer(app);
initWebSocketHub(server);
onBallGenerated((matchId, ball) => {
  broadcastBall(matchId, ball);

  generateBallCommentary(ball)
    .then(async (commentary) => {
      const update = await Ball.updateOne(
        { matchId, seq: ball.seq },
        { $set: { commentary } }
      );
      if (update.matchedCount === 0) {
        throw new Error(`Ball ${matchId}:${ball.seq} was not found for commentary`);
      }
      broadcastEvent(matchId, {
        type: "commentary",
        seq: ball.seq,
        commentary,
      });
    })
    .catch((error) => {
      console.error("Ball commentary update failed:", error);
    });
});

const startServer = async () => {
  await connectDB();
  await startDemoSimulator();

  const port = process.env.PORT || 5000;
  server.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
};

startServer();
