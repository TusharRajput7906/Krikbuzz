import assert from "node:assert/strict";
import test from "node:test";
import { calcRunRate, formatOvers } from "../src/utils/score.js";
import {
  calculatePoints,
  getBucket,
} from "../src/services/predictions.js";

const API_BASE = process.env.API_BASE_URL || "http://localhost:5000";

test("formatOvers formats legal balls as cricket overs", () => {
  assert.equal(formatOvers(0), "0.0");
  assert.equal(formatOvers(20), "3.2");
  assert.equal(formatOvers(120), "20.0");
});

test("calcRunRate rounds to two decimal places and handles zero balls", () => {
  assert.equal(calcRunRate(0, 0), 0);
  assert.equal(calcRunRate(1, 8), 0.75);
  assert.equal(calcRunRate(5, 6), 5);
});

test("getBucket maps over runs to the expected ranges", () => {
  assert.equal(getBucket(0), "0-5");
  assert.equal(getBucket(5), "0-5");
  assert.equal(getBucket(6), "6-10");
  assert.equal(getBucket(10), "6-10");
  assert.equal(getBucket(11), "11+");
});

test("calculatePoints awards exact, adjacent, and miss scores", () => {
  assert.equal(calculatePoints("6-10", "6-10"), 10);
  assert.equal(calculatePoints("0-5", "6-10"), 3);
  assert.equal(calculatePoints("0-5", "11+"), 0);
});

test("GET /api/health returns the health contract", async () => {
  const response = await fetch(`${API_BASE}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("GET /api/matches includes the demo match", async () => {
  const response = await fetch(`${API_BASE}/api/matches`);
  assert.equal(response.status, 200);
  const matches = await response.json();
  assert.ok(Array.isArray(matches));
  assert.ok(matches.some((match) => match.matchId === "demo"));
});

test("GET /api/matches/demo/balls returns balls in increasing seq order", async () => {
  const response = await fetch(`${API_BASE}/api/matches/demo/balls?since=0`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(body && Array.isArray(body.balls));

  for (let index = 0; index < body.balls.length; index += 1) {
    assert.ok(Number.isInteger(body.balls[index].seq));
    if (index > 0) {
      assert.ok(body.balls[index - 1].seq < body.balls[index].seq);
    }
  }
});

test("POST /api/matches/demo/simulate requires authentication", async () => {
  const response = await fetch(`${API_BASE}/api/matches/demo/simulate`, {
    method: "POST",
  });
  assert.equal(response.status, 401);
});
