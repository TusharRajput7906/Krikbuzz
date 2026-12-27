import express from "express";

const router = express.Router();
const CACHE_TTL_MS = 5 * 60 * 1000;
let cacheData = null;
let cacheExpiresAt = 0;
let cacheUpdatedAt = null;

const mapMatch = (match) => ({
  id: String(match.id || match.unique_id || ""),
  name: match.name || match.matchName || "",
  matchType: match.matchType || match.type || "",
  status: match.status || "",
  venue: match.venue || "",
  date: match.date || match.dateTimeGMT || "",
  teams: Array.isArray(match.teams) ? match.teams : [],
  score: Array.isArray(match.score) ? match.score : [],
  matchStarted: Boolean(match.matchStarted),
  matchEnded: Boolean(match.matchEnded),
});

const fetchRealMatches = async () => {
  if (!process.env.CRICKET_DATA_API_KEY) {
    throw new Error("Real cricket API key is not configured");
  }
  const now = Date.now();
  if (cacheData && now < cacheExpiresAt) {
    return { matches: cacheData, cached: true, updatedAt: cacheUpdatedAt };
  }

  try {
    const url =
      "https://api.cricapi.com/v1/currentMatches" +
      `?apikey=${encodeURIComponent(process.env.CRICKET_DATA_API_KEY)}&offset=0`;
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      throw new Error(`CricketData.org returned HTTP ${response.status}`);
    }

    const body = await response.json();
    if (body.status !== "success" || !Array.isArray(body.data)) {
      throw new Error(body.info || body.message || "Real cricket API returned an unsuccessful response");
    }

    const matches = body.data.map(mapMatch);
    cacheData = matches;
    cacheExpiresAt = Date.now() + CACHE_TTL_MS;
    cacheUpdatedAt = new Date().toISOString();
    return { matches, cached: false, updatedAt: cacheUpdatedAt };
  } catch (error) {
    if (cacheData) {
      cacheExpiresAt = Date.now() + CACHE_TTL_MS;
      return {
        matches: cacheData,
        cached: true,
        updatedAt: cacheUpdatedAt,
        warning: "Live cricket data is temporarily unavailable; showing cached data.",
      };
    }

    throw error;
  }
};

export const getRealMatchById = async (id) => {
  try {
    const { matches } = await fetchRealMatches();
    return matches.find((match) => match.id === id) ?? null;
  } catch (error) {
    if (cacheData) {
      return cacheData.find((match) => match.id === id) ?? null;
    }
    if (error.message === "Real cricket API key is not configured") {
      return null;
    }
    throw error;
  }
};

router.get("/", async (_req, res) => {
  if (!process.env.CRICKET_DATA_API_KEY) {
    return res.status(503).json({
      error: "Real cricket API key is not configured",
      matches: [],
      cached: false,
      updatedAt: cacheUpdatedAt,
    });
  }

  try {
    return res.json(await fetchRealMatches());
  } catch (error) {
    return res.status(502).json({
      error: error.message || "Could not fetch real cricket matches",
      matches: [],
      cached: false,
      updatedAt: cacheUpdatedAt,
    });
  }
});

export default router;
