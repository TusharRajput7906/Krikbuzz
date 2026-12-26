import mongoose from "mongoose";

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    seq: { type: Number, required: true },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    ballInOver: { type: Number, required: true },
    runs: { type: Number, required: true, default: 0 },
    extras: { type: Number, default: 0 },
    extraType: {
      type: String,
      enum: ["none", "wide", "noball", "bye", "legbye"],
      default: "none",
    },
    isLegal: { type: Boolean, default: true },
    isWicket: { type: Boolean, default: false },
    wicketType: { type: String, default: "" },
    batter: { type: String, default: "" },
    bowler: { type: String, default: "" },
    commentary: { type: String, default: "" },
    totalRuns: { type: Number, required: true },
    totalWickets: { type: Number, required: true },
    totalLegalBalls: { type: Number, required: true },
  },
  { timestamps: true }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

const Ball = mongoose.model("Ball", ballSchema);

export default Ball;
