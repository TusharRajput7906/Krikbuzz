import dotenv from "dotenv";
import { createServer } from "node:http";
import express from "express";
import cors from "cors";
import connectDB from "./config/db.js";
import authRoutes from "./routes/auth.js";
import matchesRoutes from "./routes/matches.js";
import predictionsRoutes from "./routes/predictions.js";
import chatRoutes from "./routes/chat.js";
import {
  onBallGenerated,
  startDemoSimulator,
} from "./services/simulator.js";
import {
  broadcastBall,
  initWebSocketHub,
} from "./services/wsHub.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchesRoutes);
app.use("/api/matches", predictionsRoutes);
app.use("/api/matches", chatRoutes);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

const server = createServer(app);
initWebSocketHub(server);
onBallGenerated((matchId, ball) => broadcastBall(matchId, ball));

const startServer = async () => {
  await connectDB();
  await startDemoSimulator();

  const port = process.env.PORT || 5000;
  server.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
};

startServer();
