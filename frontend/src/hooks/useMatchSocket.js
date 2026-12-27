import { useCallback, useEffect, useRef, useState } from "react";
import { WS_BASE } from "../config.js";

const messageKey = (message) =>
  message._id ||
  `${message.createdAt || ""}:${message.userId || ""}:${message.text || ""}`;

const byCreatedAt = (left, right) =>
  new Date(left.createdAt || 0).getTime() -
  new Date(right.createdAt || 0).getTime();

export default function useMatchSocket(matchId = "demo") {
  const [connectionStatus, setConnectionStatus] = useState("Reconnecting...");
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboardVersion, setLeaderboardVersion] = useState(0);
  const lastSeqRef = useRef(0);
  const ballsBySeqRef = useRef(new Map());
  const pendingCommentaryRef = useRef(new Map());

  const mergeBalls = useCallback((incomingBalls) => {
    for (const incoming of incomingBalls) {
      if (!Number.isInteger(incoming.seq)) {
        continue;
      }
      const existing = ballsBySeqRef.current.get(incoming.seq);
      const commentary =
        incoming.commentary ||
        existing?.commentary ||
        pendingCommentaryRef.current.get(incoming.seq) ||
        "";
      ballsBySeqRef.current.set(incoming.seq, {
        ...existing,
        ...incoming,
        commentary,
      });
      pendingCommentaryRef.current.delete(incoming.seq);
      lastSeqRef.current = Math.max(lastSeqRef.current, incoming.seq);
    }

    setBalls(
      [...ballsBySeqRef.current.values()].sort((left, right) => left.seq - right.seq)
    );
  }, []);

  const updateCommentary = useCallback((seq, commentary) => {
    pendingCommentaryRef.current.set(seq, commentary);
    const existing = ballsBySeqRef.current.get(seq);
    if (!existing) {
      return;
    }

    const updated = { ...existing, commentary };
    ballsBySeqRef.current.set(seq, updated);
    setBalls((current) =>
      current.map((ball) => (ball.seq === seq ? updated : ball))
    );
  }, []);

  const addChatMessage = useCallback((message) => {
    setChatMessages((current) => {
      const key = messageKey(message);
      const existingIndex = current.findIndex(
        (item) => messageKey(item) === key
      );
      if (existingIndex !== -1) {
        const updated = [...current];
        updated[existingIndex] = { ...updated[existingIndex], ...message };
        return updated.sort(byCreatedAt);
      }
      return [...current, message].sort(byCreatedAt);
    });
  }, []);

  const seedBalls = useCallback((incomingBalls) => mergeBalls(incomingBalls), [
    mergeBalls,
  ]);

  const seedChatMessages = useCallback((incomingMessages) => {
    setChatMessages((current) => {
      const messages = new Map(
        current.map((message) => [messageKey(message), message])
      );
      for (const message of incomingMessages) {
        const key = messageKey(message);
        messages.set(key, { ...messages.get(key), ...message });
      }
      return [...messages.values()].sort(byCreatedAt);
    });
  }, []);

  useEffect(() => {
    let active = true;
    let reconnectTimer;
    let socket;

    lastSeqRef.current = 0;
    ballsBySeqRef.current.clear();
    pendingCommentaryRef.current.clear();
    setBalls([]);
    setChatMessages([]);
    const connect = () => {
      if (!active) {
        return;
      }

      setConnectionStatus("Reconnecting...");
      const query = new URLSearchParams({
        matchId,
        since: String(lastSeqRef.current),
      });
      socket = new WebSocket(`${WS_BASE}/ws?${query.toString()}`);

      socket.onopen = () => {
        if (active) {
          setConnectionStatus("Connected");
        }
      };

      socket.onmessage = (event) => {
        if (!active) {
          return;
        }
        try {
          const message = JSON.parse(event.data);
          if (message.type === "ball" && message.data) {
            mergeBalls([{ ...message.data, seq: message.seq }]);
          } else if (
            message.type === "commentary" &&
            Number.isInteger(message.seq)
          ) {
            updateCommentary(message.seq, message.commentary || "");
          } else if (message.type === "chat" && message.data) {
            addChatMessage(message.data);
          } else if (message.type === "leaderboard_update") {
            setLeaderboardVersion((version) => version + 1);
          }
        } catch (error) {
          console.error("Could not read WebSocket message:", error);
        }
      };

      socket.onerror = () => {
        if (active) {
          setConnectionStatus("Offline");
        }
      };

      socket.onclose = () => {
        if (active) {
          setConnectionStatus("Reconnecting...");
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      active = false;
      window.clearTimeout(reconnectTimer);
      socket?.close();
      setConnectionStatus("Offline");
    };
  }, [addChatMessage, matchId, mergeBalls, updateCommentary]);

  return {
    connectionStatus,
    balls,
    chatMessages,
    leaderboardVersion,
    lastSeqRef,
    seedBalls,
    seedChatMessages,
    addChatMessage,
  };
}
