import mongoose from "mongoose";

const matchSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    teamA: { type: String, required: true },
    teamB: { type: String, required: true },
    status: {
      type: String,
      enum: ["live", "upcoming", "completed"],
      default: "live",
    },
    currentInnings: { type: Number, default: 1 },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    lastSeq: { type: Number, default: 0 },
    battingTeam: { type: String, default: "" },
    bowlingTeam: { type: String, default: "" },
    striker: { type: String, default: "" },
    nonStriker: { type: String, default: "" },
    bowler: { type: String, default: "" },
  },
  { timestamps: true }
);

const Match = mongoose.model("Match", matchSchema);

export default Match;
