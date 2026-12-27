import { API_BASE } from "../config.js";

const request = async (path, { token, ...options } = {}) => {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch (error) {
    throw new Error(`Could not reach the Krikbuzz API: ${error.message}`);
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (!response.ok) {
    const error = new Error(
      data?.error || `Request failed with HTTP ${response.status}`
    );
    error.status = response.status;
    throw error;
  }

  return data;
};

const matchPath = (matchId) => `/api/matches/${encodeURIComponent(matchId)}`;

export const signup = (name, email, password) =>
  request("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password }),
  });

export const login = (email, password) =>
  request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

export const getMatches = () => request("/api/matches");

export const getRealMatches = () => request("/api/real-matches");

export const getBalls = (matchId, since = 0) =>
  request(`${matchPath(matchId)}/balls?since=${encodeURIComponent(since)}`);

export const submitPrediction = (matchId, prediction, token) =>
  request(`${matchPath(matchId)}/predictions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(prediction),
    token,
  });

export const getLeaderboard = (matchId) =>
  request(`${matchPath(matchId)}/leaderboard`);

export const getChat = (matchId) => request(`${matchPath(matchId)}/chat`);

export const sendChat = (matchId, text, token) =>
  request(`${matchPath(matchId)}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    token,
  });

export const askMatch = (matchId, question) =>
  request(`${matchPath(matchId)}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });

export const simulateBall = (matchId, token) =>
  request(`${matchPath(matchId)}/simulate`, {
    method: "POST",
    token,
  });
