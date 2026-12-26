import { WebSocket, WebSocketServer } from "ws";
import Ball from "../models/Ball.js";

const matchClients = new Map();

const sendJson = (ws, payload) => {
  if (ws.readyState !== WebSocket.OPEN) {
    return;
  }

  ws.send(JSON.stringify(payload), (error) => {
    if (error) {
      console.error("WebSocket send failed:", error);
    }
  });
};

const sendBall = (ws, ball) => {
  if (ball.seq <= ws.lastSentSeq || ws.readyState !== WebSocket.OPEN) {
    return;
  }

  sendJson(ws, { type: "ball", seq: ball.seq, data: ball });
  ws.lastSentSeq = ball.seq;
};

const removeClient = (ws) => {
  const clients = matchClients.get(ws.matchId);
  if (!clients) {
    return;
  }

  clients.delete(ws);
  if (clients.size === 0) {
    matchClients.delete(ws.matchId);
  }
};

const replayBalls = async (ws) => {
  try {
    const missedBalls = await Ball.find({
      matchId: ws.matchId,
      seq: { $gt: ws.lastSentSeq },
    }).sort({ seq: 1 });

    for (const ball of missedBalls) {
      sendBall(ws, ball);
    }

    const bufferedBalls = [...ws.bufferedBalls.values()].sort(
      (left, right) => left.seq - right.seq
    );
    for (const ball of bufferedBalls) {
      sendBall(ws, ball);
    }

    ws.bufferedBalls.clear();
    ws.isReplaying = false;
  } catch (error) {
    console.error("WebSocket replay failed:", error);
    if (ws.readyState === WebSocket.OPEN) {
      ws.close(1011, "Replay failed");
    } else {
      removeClient(ws);
    }
  }
};

export const initWebSocketHub = (server) => {
  const webSocketServer = new WebSocketServer({ server, path: "/ws" });

  webSocketServer.on("connection", (ws, request) => {
    const requestUrl = new URL(request.url ?? "/", "http://localhost");
    const matchId = requestUrl.searchParams.get("matchId") || "demo";
    const parsedSince = Number(requestUrl.searchParams.get("since"));
    const since =
      Number.isSafeInteger(parsedSince) && parsedSince >= 0 ? parsedSince : 0;

    ws.matchId = matchId;
    ws.lastSentSeq = since;
    ws.isReplaying = true;
    ws.bufferedBalls = new Map();

    let clients = matchClients.get(matchId);
    if (!clients) {
      clients = new Set();
      matchClients.set(matchId, clients);
    }
    clients.add(ws);

    ws.on("close", () => removeClient(ws));
    ws.on("error", (error) => {
      console.error("WebSocket client error:", error);
      removeClient(ws);
    });

    void replayBalls(ws);
  });

  return webSocketServer;
};

export const broadcastBall = (matchId, ball) => {
  const clients = matchClients.get(matchId);
  if (!clients) {
    return;
  }

  for (const ws of clients) {
    if (ws.isReplaying) {
      ws.bufferedBalls.set(ball.seq, ball);
    } else {
      sendBall(ws, ball);
    }
  }
};

export const broadcastEvent = (matchId, payload) => {
  const clients = matchClients.get(matchId);
  if (!clients) {
    return;
  }

  for (const ws of clients) {
    sendJson(ws, payload);
  }
};
