import express from "express";
import ChatMessage from "../models/ChatMessage.js";
import { authenticate } from "../middleware/auth.js";
import { chatRateLimit } from "../middleware/rateLimit.js";
import { broadcastEvent } from "../services/wsHub.js";
import { moderateMessage } from "../services/ai.js";

const router = express.Router();

router.get("/:id/chat", async (req, res, next) => {
  try {
    const messages = await ChatMessage.find({ matchId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(50);

    return res.json({ messages: messages.reverse() });
  } catch (error) {
    next(error);
  }
});

router.post(
  "/:id/chat",
  authenticate,
  chatRateLimit,
  async (req, res, next) => {
    const { text } = req.body ?? {};
    if (
      typeof text !== "string" ||
      text.trim().length === 0 ||
      text.length > 500
    ) {
      return res.status(400).json({ error: "Text must be between 1 and 500 characters" });
    }

    try {
      const moderation = await moderateMessage(text);
      if (!moderation.allowed) {
        return res.status(422).json({
          error: moderation.reason || "Message blocked by AI moderation",
        });
      }

      const message = await ChatMessage.create({
        matchId: req.params.id,
        userId: req.user.id,
        userName: req.user.name,
        text: text.trim(),
      });

      broadcastEvent(req.params.id, { type: "chat", data: message });
      return res.status(201).json({ message });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
