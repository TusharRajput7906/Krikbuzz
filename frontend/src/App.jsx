import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CircleHelp,
  LogIn,
  LogOut,
  MessageCircle,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  User,
  Wifi,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import {
  askMatch,
  getBalls,
  getChat,
  getLeaderboard,
  getMatches,
  getRealMatches,
  login,
  sendChat,
  signup,
  simulateBall,
  submitPrediction,
} from "./services/api.js";
import useMatchSocket from "./hooks/useMatchSocket.js";

const MATCH_ID = "demo";
const tabs = [
  { id: "feed", label: "Live feed", icon: Activity },
  { id: "predict", label: "Predict", icon: Target },
  { id: "chat", label: "Fan chat", icon: MessageCircle },
  { id: "ask", label: "Ask AI", icon: Sparkles },
  { id: "real", label: "Real scores", icon: Radio },
];
const buckets = ["0-5", "6-10", "11+"];
const suggestions = [
  "Who is the top scorer?",
  "Current run rate?",
  "Who has the most wickets?",
];

const formatOvers = (legalBalls = 0) =>
  `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

const getLegalBallsFromOvers = (value) => {
  if (value === undefined || value === null) {
    return 0;
  }
  const [oversPart, ballsPart = "0"] = String(value).split(".");
  const overs = Number.parseInt(oversPart, 10);
  const balls = Number.parseInt(ballsPart, 10);
  if (!Number.isInteger(overs) || !Number.isInteger(balls) || balls < 0 || balls > 5) {
    return 0;
  }
  return overs * 6 + balls;
};

const readSavedAuth = () => {
  try {
    const saved = localStorage.getItem("krikbuzz-auth");
    return saved ? JSON.parse(saved) : null;
  } catch {
    localStorage.removeItem("krikbuzz-auth");
    return null;
  }
};

const formatTime = (value) => {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const getBallOutcome = (ball) => {
  if (ball.isWicket) {
    return { label: "W", className: "wicket" };
  }
  if (ball.extraType === "wide") {
    return { label: "WD", className: "extra" };
  }
  if (ball.extraType === "noball") {
    return { label: "NB", className: "extra" };
  }
  const runs = ball.runs ?? 0;
  return { label: String(runs), className: runs === 0 ? "dot" : "runs" };
};

function StatusIndicator({ status }) {
  const Icon = status === "Connected" ? Wifi : WifiOff;
  const className =
    status === "Connected"
      ? "connection connected"
      : status === "Offline"
        ? "connection offline"
        : "connection reconnecting";

  return (
    <div className={className} aria-live="polite">
      <Icon size={15} aria-hidden="true" />
      <span>{status}</span>
    </div>
  );
}

function ErrorBanner({ children, kind = "error" }) {
  if (!children) {
    return null;
  }
  return (
    <div className={`notice notice-${kind}`} role={kind === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

function Scoreboard({
  match,
  balls,
  auth,
  isRealMatch,
  onSimulate,
  onSwitchToDemo,
  scoreboardRef,
  simulateState,
}) {
  const legalBalls = match?.legalBalls ?? 0;
  const recent = balls.slice(-7);
  const teamA = isRealMatch ? match?.teams?.[0] || "Team A" : match?.teamA || "IND";
  const teamB = isRealMatch ? match?.teams?.[1] || "Team B" : match?.teamB || "AUS";
  const runs = match?.runs ?? 0;
  const wickets = match?.wickets ?? 0;
  const runRate =
    legalBalls > 0
      ? ((runs / legalBalls) * 6).toFixed(2)
      : Number(match?.runRate ?? 0).toFixed(2);
  const realScores = Array.isArray(match?.score) ? match.score : [];

  return (
    <section ref={scoreboardRef} className="score-card" aria-label="Live scoreboard">
      <div className="score-card-top">
        <div className="match-meta">
          <span className="score-live-dot" />
          <span>{isRealMatch ? match?.status || "REAL MATCH" : "LIVE MATCH"}</span>
          <span className="meta-divider">/</span>
          <span>{isRealMatch ? match?.name : match?.title || `${teamA} vs ${teamB}`}</span>
        </div>
        {isRealMatch ? (
          <div className="score-card-actions">
            <span className="real-match-badge">Real Match</span>
            <button className="button button-simulate" type="button" onClick={onSwitchToDemo}>
              Switch back to Demo
            </button>
          </div>
        ) : auth?.user?.role === "admin" && (
          <button
            className="button button-simulate"
            type="button"
            aria-label="Bowl next ball"
            disabled={simulateState.loading}
            onClick={onSimulate}
          >
            {simulateState.loading ? (
              <RefreshCw className="spin" size={15} />
            ) : (
              <Zap size={15} />
            )}
            Bowl next ball
          </button>
        )}
      </div>

      {isRealMatch ? (
        <div className="score-card-main real-score-main">
          <div className="real-score-teams">{match?.teams?.join(" vs ") || match?.name}</div>
          <div className="real-innings-list">
            {realScores.length ? realScores.map((innings, index) => {
              const isTextScore = typeof innings === "string";
              const score = innings && typeof innings === "object" ? innings : {};
              const label = isTextScore
                ? `Innings ${index + 1}`
                : score.inning || `Innings ${index + 1}`;
              const scoreText = isTextScore
                ? innings
                : `${score.r ?? score.run ?? "—"}${score.w !== undefined && score.w !== null ? `/${score.w}` : ""}`;
              return (
                <div className="real-score-line" key={`${label}-${index}`}>
                  <span>{label}</span>
                  <strong>{scoreText}</strong>
                  {!isTextScore && score.o !== undefined && (
                    <small>{score.o} overs</small>
                  )}
                </div>
              );
            }) : (
              <div className="real-score-line">
                <span>Current score</span>
                <strong>Score unavailable</strong>
              </div>
            )}
          </div>
          <div className="real-match-details">
            <span className="real-status-text">{match?.status || "Status unavailable"}</span>
            {match?.venue && <span>{match.venue}</span>}
          </div>
        </div>
      ) : (
      <div className="score-card-main">
        <div className="team-versus">
          <span className="team-crest">{teamA.slice(0, 1)}</span>
          <span className="team-name">{teamA}</span>
          <span className="versus">vs</span>
          <span className="team-crest team-crest-alt">{teamB.slice(0, 1)}</span>
          <span className="team-name">{teamB}</span>
        </div>
        <div className="score-mainline">
          <span className="score-figures">{runs}/{wickets}</span>
          <span className="innings-label">
            {match?.battingTeam || teamA} batting
          </span>
        </div>
        <div className="score-stats">
          <div className="score-stat">
            <span>OVERS</span>
            <strong>{formatOvers(legalBalls)}</strong>
          </div>
          <div className="score-stat">
            <span>RUN RATE</span>
            <strong>{runRate}</strong>
          </div>
        </div>
      </div>
      )}

      {!isRealMatch && <div className="score-card-bottom">
        <div className="player-summary">
          <div className="player-line">
            <span className="player-role">BAT</span>
            <strong>{match?.striker || "Waiting for striker"}</strong>
            <span className="on-strike" aria-label="On strike">●</span>
          </div>
          <div className="player-line">
            <span className="player-role bowler-role">BOWL</span>
            <strong>{match?.bowler || "Waiting for bowler"}</strong>
          </div>
        </div>
        <div className="recent-over">
          <span className="recent-label">RECENT BALLS</span>
          <div className="ball-strip" aria-label="Recent ball outcomes">
            {recent.length ? (
              recent.map((ball) => {
                const outcome = getBallOutcome(ball);
                return (
                  <span
                    className={`ball-pill ball-pill-${outcome.className}`}
                    key={ball.seq}
                    title={`Ball ${ball.over}.${ball.ballInOver}: ${outcome.label}`}
                  >
                    {outcome.label}
                  </span>
                );
              })
            ) : (
              <span className="recent-placeholder">First ball is coming up</span>
            )}
          </div>
        </div>
      </div>
      }
      {!isRealMatch && simulateState.error && (
        <div className="score-error">
          <ErrorBanner>{simulateState.error}</ErrorBanner>
        </div>
      )}
    </section>
  );
}

function TabNavigation({ activeTab, onChange }) {
  return (
    <div className="tab-bar" role="tablist" aria-label="Match centre sections">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          aria-controls="match-tab-panel"
          aria-label={`Show ${label}`}
          aria-selected={activeTab === id}
          className={`tab-button ${activeTab === id ? "active" : ""}`}
          id={`tab-${id}`}
          key={id}
          onClick={() => onChange(id)}
          role="tab"
          type="button"
        >
          <Icon size={17} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

function LiveFeed({ balls, isLoading, error }) {
  const displayBalls = useMemo(() => [...balls].reverse(), [balls]);
  const overOptions = useMemo(() => {
    const seen = new Set();
    return displayBalls.filter((ball) => {
      const key = `${ball.innings}:${ball.over}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }, [displayBalls]);

  return (
    <div className="panel-content">
      <div className="panel-heading">
        <div>
          <p className="section-kicker">THE ACTION</p>
          <h2>Ball-by-ball</h2>
        </div>
        <div className="feed-heading-tools">
          <label className="feed-jump">
            <span>Jump to over</span>
            <select
              aria-label="Jump to an innings and over"
              defaultValue=""
              disabled={!overOptions.length}
              onChange={(event) => {
                const target = event.currentTarget;
                if (target.value) {
                  document
                    .getElementById(`feed-ball-${target.value}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }
                target.value = "";
              }}
            >
              <option value="">Select</option>
              {overOptions.map((ball) => (
                <option key={`${ball.innings}:${ball.over}`} value={ball.seq}>
                  Innings {ball.innings ?? 1}, over {ball.over}
                </option>
              ))}
            </select>
          </label>
          <span className="live-feed-label"><span /> Updating live</span>
        </div>
      </div>
      <ErrorBanner>{error}</ErrorBanner>
      {isLoading && balls.length === 0 ? (
        <div className="empty-state"><RefreshCw className="spin" /> Loading live feed...</div>
      ) : displayBalls.length === 0 ? (
        <div className="empty-state">
          <Activity size={24} />
          <strong>Waiting for the first delivery</strong>
          <span>The ball-by-ball feed will appear here.</span>
        </div>
      ) : (
        <div className="feed-list">
          {displayBalls.map((ball) => {
            const outcome = getBallOutcome(ball);
            return (
              <article className="feed-item" id={`feed-ball-${ball.seq}`} key={ball.seq}>
                <div className="feed-over">
                  <span>{ball.over}.{ball.ballInOver}</span>
                  <span className={`feed-outcome outcome-${outcome.className}`}>
                    {outcome.label}
                  </span>
                </div>
                <div className="feed-details">
                  <div className="feed-matchup">
                    <strong>{ball.batter || "Batter"}</strong>
                    <span>vs</span>
                    <strong>{ball.bowler || "Bowler"}</strong>
                    {ball.isWicket && (
                      <span className="wicket-tag">
                        {ball.wicketType || "WICKET"}
                      </span>
                    )}
                  </div>
                  <p className={ball.commentary ? "commentary" : "commentary pending"}>
                    {ball.commentary || "AI commentary is on the way..."}
                  </p>
                </div>
                <span className="feed-score">
                  {ball.totalRuns}/{ball.totalWickets}
                </span>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PredictionPanel({
  auth,
  match,
  leaderboard,
  leaderboardLoading,
  leaderboardError,
  selectedBucket,
  onSelectBucket,
  onSubmit,
  predictionState,
  onLogin,
}) {
  const upcomingOver = Math.floor((match?.legalBalls ?? 0) / 6) + 1;
  const innings = match?.currentInnings ?? 1;

  return (
    <div className="panel-content">
      <div className="panel-heading">
        <div>
          <p className="section-kicker">MAKE YOUR CALL</p>
          <h2>Over prediction</h2>
        </div>
        <div className="over-chip">
          <Target size={15} /> Innings {innings} · Over {upcomingOver}
        </div>
      </div>
      <p className="panel-intro">How many runs will be scored in the upcoming over?</p>
      <div className="bucket-options" role="group" aria-label="Choose predicted run bucket">
        {buckets.map((bucket) => (
          <button
            aria-pressed={selectedBucket === bucket}
            className={`bucket-button ${selectedBucket === bucket ? "selected" : ""}`}
            disabled={!auth?.token || predictionState.loading}
            key={bucket}
            onClick={() => onSelectBucket(bucket)}
            type="button"
          >
            <span>{bucket}</span>
            <small>{bucket === "0-5" ? "Build steady" : bucket === "6-10" ? "Good over" : "Big over"}</small>
          </button>
        ))}
      </div>
      {auth?.token ? (
        <button
          className="button button-primary"
          disabled={!selectedBucket || predictionState.loading}
          onClick={onSubmit}
          type="button"
        >
          {predictionState.loading ? <RefreshCw className="spin" size={16} /> : <Target size={16} />}
          Lock in prediction
        </button>
      ) : (
        <button className="button button-primary" onClick={onLogin} type="button">
          <LogIn size={16} /> Sign in to predict
        </button>
      )}
      <ErrorBanner>{predictionState.error}</ErrorBanner>
      {predictionState.success && (
        <ErrorBanner kind="success">{predictionState.success}</ErrorBanner>
      )}
      <p className="fine-print">
        Predictions lock as soon as an over begins. Exact calls earn 10 points.
      </p>

      <div className="leaderboard">
        <div className="subsection-heading">
          <div className="subsection-title">
            <Trophy size={18} />
            <h3>Live leaderboard</h3>
          </div>
          <span className="live-feed-label"><span /> Live</span>
        </div>
        <ErrorBanner>{leaderboardError}</ErrorBanner>
        {leaderboardLoading && leaderboard.length === 0 ? (
          <div className="small-loading"><RefreshCw className="spin" size={15} /> Updating scores...</div>
        ) : leaderboard.length === 0 ? (
          <div className="leaderboard-empty">No points yet. Make the first prediction.</div>
        ) : (
          <ol className="leaderboard-list">
            {leaderboard.map((entry, index) => (
              <li key={entry.userId}>
                <span className={`rank rank-${index + 1}`}>{index + 1}</span>
                <span className="leader-name">{entry.name || "Fan"}</span>
                <span className="prediction-count">{entry.predictionsCount} picks</span>
                <strong className="leader-points">{entry.points} pts</strong>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function ChatPanel({
  auth,
  messages,
  isLoading,
  error,
  draft,
  onDraftChange,
  onSubmit,
  sending,
  onLogin,
}) {
  const feedRef = useRef(null);
  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <div className="panel-content chat-panel">
      <div className="panel-heading">
        <div>
          <p className="section-kicker">THE FAN STAND</p>
          <h2>Fan chat</h2>
        </div>
        <span className="chat-safety"><ShieldCheck size={15} /> Friendly chat</span>
      </div>
      <ErrorBanner>{error}</ErrorBanner>
      <div className="chat-feed" ref={feedRef} aria-live="polite" aria-label="Chat messages">
        {isLoading && messages.length === 0 ? (
          <div className="empty-state"><RefreshCw className="spin" /> Loading chat...</div>
        ) : messages.length === 0 ? (
          <div className="empty-state">
            <MessageCircle size={24} />
            <strong>Start the conversation</strong>
            <span>Share your match take with other fans.</span>
          </div>
        ) : (
          messages.map((message) => (
            <article className="chat-message" key={message._id || message.createdAt}>
              <div className="chat-avatar">{(message.userName || "F").slice(0, 1).toUpperCase()}</div>
              <div className="chat-message-body">
                <div className="chat-message-meta">
                  <strong>{message.userName || "Fan"}</strong>
                  <time>{formatTime(message.createdAt)}</time>
                </div>
                <p>{message.text}</p>
              </div>
            </article>
          ))
        )}
      </div>
      {auth?.token ? (
        <form className="chat-compose" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor="chat-input">Write a chat message</label>
          <input
            id="chat-input"
            maxLength={500}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder="Share a friendly match take..."
            value={draft}
          />
          <span className="char-count">{draft.length}/500</span>
          <button
            className="button button-primary send-button"
            type="submit"
            aria-label="Send chat message"
            disabled={!draft.trim() || sending}
          >
            {sending ? <RefreshCw className="spin" size={17} /> : <Send size={17} />}
          </button>
        </form>
      ) : (
        <div className="chat-signin">
          <span>Sign in to join the chat.</span>
          <button className="text-button" onClick={onLogin} type="button">Login <ArrowRight size={14} /></button>
        </div>
      )}
      <p className="fine-print chat-footnote">Keep it about cricket. Messages are moderated.</p>
    </div>
  );
}

function RealScoresPanel({
  matches,
  isLoading,
  error,
  updatedAt,
  cached,
  selectedMatchId,
  onRefresh,
  onSelectMatch,
}) {
  return (
    <div className="panel-content">
      <div className="panel-heading">
        <div>
          <p className="section-kicker">CRICKET WORLDWIDE</p>
          <h2>Real scores</h2>
        </div>
        <button
          className="icon-button"
          type="button"
          aria-label="Refresh real match scores"
          onClick={onRefresh}
          disabled={isLoading}
        >
          <RefreshCw className={isLoading ? "spin" : ""} size={16} />
        </button>
      </div>

      <p className="fine-print real-scores-cache">
        Updates cached for 5 min to preserve API quota
        {updatedAt ? ` · Updated ${formatTime(updatedAt)}` : ""}
        {cached ? " · Cached" : ""}
      </p>
      <ErrorBanner>{error}</ErrorBanner>

      {isLoading ? (
        <div className="empty-state">
          <RefreshCw className="spin" size={24} />
          <strong>Loading real match scores...</strong>
        </div>
      ) : matches.length === 0 ? (
        <div className="empty-state">
          <Radio size={24} />
          <strong>No real matches available</strong>
          <span>Check back when CricketData.org has a live fixture.</span>
        </div>
      ) : (
        <div className="real-match-grid" aria-label="Real cricket matches">
          {matches.map((match) => {
            const scoreText = Array.isArray(match.score) && match.score.length
              ? match.score
                  .map((innings) =>
                    typeof innings === "string"
                      ? innings
                      : innings && typeof innings === "object"
                        ? `${innings.r ?? innings.run ?? ""}${innings.w !== undefined ? `/${innings.w}` : ""}${innings.o ? ` (${innings.o} ov)` : ""}`
                        : ""
                  )
                  .filter(Boolean)
                  .join(" · ")
              : "Score unavailable";

            return (
              <button
                aria-pressed={selectedMatchId === match.id}
                className={`real-match-card ${selectedMatchId === match.id ? "selected" : ""}`}
                key={match.id || match.name}
                onClick={() => onSelectMatch(match)}
                type="button"
              >
                <div className="real-match-topline">
                  <span className={match.matchStarted && !match.matchEnded ? "real-live-dot" : "real-match-type"}>
                    {match.matchStarted && !match.matchEnded ? "LIVE" : match.matchType || "MATCH"}
                  </span>
                  {match.date ? (
                    <time>{formatTime(match.date) || match.date}</time>
                  ) : null}
                </div>
                <h3>{match.name || "Cricket match"}</h3>
                {match.teams?.length > 0 && (
                  <p className="real-match-teams">{match.teams.join(" vs ")}</p>
                )}
                <div className="real-match-score">{scoreText}</div>
                <p className="real-match-status">{match.status || "Status unavailable"}</p>
                {match.venue && (
                  <p className="real-match-venue">{match.venue}</p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AskPanel({ onAsk, isLoading, question, onQuestionChange, answer, error }) {
  return (
    <div className="panel-content ask-panel">
      <div className="panel-heading">
        <div>
          <p className="section-kicker">DATA-GROUNDED ANSWERS</p>
          <h2>Ask the match</h2>
        </div>
        <div className="ai-mark"><Sparkles size={17} /> AI</div>
      </div>
      <p className="panel-intro">
        Ask about this match. Answers use the live score and ball-by-ball data.
      </p>
      <div className="suggestion-list" aria-label="Suggested questions">
        {suggestions.map((suggestion) => (
          <button
            className="suggestion-chip"
            key={suggestion}
            onClick={() => onQuestionChange(suggestion)}
            type="button"
          >
            {suggestion}
          </button>
        ))}
      </div>
      <form className="ask-form" onSubmit={onAsk}>
        <label className="sr-only" htmlFor="ask-input">Ask a question about the match</label>
        <input
          id="ask-input"
          onChange={(event) => onQuestionChange(event.target.value)}
          placeholder="Ask about the score, players, or recent balls..."
          value={question}
        />
        <button className="button button-primary" disabled={!question.trim() || isLoading}>
          {isLoading ? <RefreshCw className="spin" size={16} /> : <ArrowRight size={16} />}
          Ask
        </button>
      </form>
      <ErrorBanner>{error}</ErrorBanner>
      {answer ? (
        <article className="answer-card" aria-live="polite">
          <div className="answer-icon"><Sparkles size={17} /></div>
          <div>
            <span className="answer-label">MATCH ASSISTANT</span>
            <p>{answer}</p>
          </div>
        </article>
      ) : (
        <div className="answer-empty">
          <CircleHelp size={19} />
          <span>Your answer will appear here, grounded in current match data.</span>
        </div>
      )}
    </div>
  );
}

function AuthModal({ initialMode, onClose, onAuthenticated }) {
  const [mode, setMode] = useState(initialMode);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const emailRef = useRef(null);
  const isSignup = mode === "signup";

  useEffect(() => {
    emailRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const result = isSignup
        ? await signup(form.name.trim(), form.email.trim(), form.password)
        : await login(form.email.trim(), form.password);
      onAuthenticated(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="icon-button modal-close"
          type="button"
          aria-label="Close authentication dialog"
          onClick={onClose}
        >
          <X size={18} />
        </button>
        <div className="modal-mark"><ShieldCheck size={22} /></div>
        <p className="section-kicker">JOIN THE MATCH</p>
        <h2 id="auth-title">{isSignup ? "Create your fan account" : "Welcome back"}</h2>
        <p className="muted">
          {isSignup
            ? "Save predictions and join the conversation."
            : "Sign in to predict, chat, and follow the leaderboard."}
        </p>
        <div className="auth-switch" role="tablist" aria-label="Authentication type">
          <button
            type="button"
            role="tab"
            aria-selected={!isSignup}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isSignup}
            onClick={() => {
              setMode("signup");
              setError("");
            }}
          >
            Sign up
          </button>
        </div>
        <form className="form-stack" onSubmit={handleSubmit}>
          {isSignup && (
            <label>
              Your name
              <input
                autoComplete="name"
                name="name"
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="e.g. Alex Patel"
                required
                value={form.name}
              />
            </label>
          )}
          <label>
            Email
            <input
              ref={emailRef}
              autoComplete="email"
              name="email"
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
              placeholder="you@example.com"
              required
              type="email"
              value={form.email}
            />
          </label>
          <label>
            Password
            <input
              autoComplete={isSignup ? "new-password" : "current-password"}
              name="password"
              onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
              placeholder="Enter your password"
              required
              type="password"
              value={form.password}
            />
          </label>
          <ErrorBanner>{error}</ErrorBanner>
          <button className="button button-primary button-wide" disabled={isSubmitting}>
            {isSubmitting ? <RefreshCw className="spin" size={17} /> : isSignup ? <User size={17} /> : <LogIn size={17} />}
            {isSubmitting ? "Please wait..." : isSignup ? "Create account" : "Login"}
          </button>
        </form>
        <p className="modal-footnote">Fan accounts are created with the fan role.</p>
      </section>
    </div>
  );
}

export default function App() {
  const [auth, setAuth] = useState(readSavedAuth);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [matches, setMatches] = useState([]);
  const [matchLoading, setMatchLoading] = useState(true);
  const [matchError, setMatchError] = useState("");
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState("");
  const [activeTab, setActiveTab] = useState("feed");
  const [selectedBucket, setSelectedBucket] = useState("");
  const [predictionState, setPredictionState] = useState({ loading: false, error: "", success: "" });
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState("");
  const [chatLoading, setChatLoading] = useState(true);
  const [chatError, setChatError] = useState("");
  const [chatDraft, setChatDraft] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [askQuestion, setAskQuestion] = useState("");
  const [askAnswer, setAskAnswer] = useState("");
  const [askError, setAskError] = useState("");
  const [askLoading, setAskLoading] = useState(false);
  const [simulateState, setSimulateState] = useState({ loading: false, error: "" });
  const [realMatches, setRealMatches] = useState([]);
  const [realMatchesLoading, setRealMatchesLoading] = useState(true);
  const [realMatchesError, setRealMatchesError] = useState("");
  const [realMatchesUpdatedAt, setRealMatchesUpdatedAt] = useState("");
  const [realMatchesCached, setRealMatchesCached] = useState(false);
  const autoSelectRealMatchRef = useRef(true);
  const connectedOnceRef = useRef(false);
  const scoreboardRef = useRef(null);
  const [authMode, setAuthMode] = useState("login");
  const activeMatchId = selectedMatch ? selectedMatch.id : MATCH_ID;
  const {
    connectionStatus,
    balls,
    chatMessages,
    leaderboardVersion,
    seedBalls,
    seedChatMessages,
    addChatMessage,
  } = useMatchSocket(activeMatchId);

  const demoMatch = useMemo(
    () => matches.find((item) => item.matchId === MATCH_ID) || null,
    [matches]
  );
  const match = selectedMatch || demoMatch;
  const isRealMatch = Boolean(selectedMatch);
  const currentRealInnings = selectedMatch?.score?.length || 1;
  const currentRealScore = selectedMatch?.score?.at(-1);
  const predictionMatch = isRealMatch
    ? {
        ...selectedMatch,
        currentInnings: currentRealInnings,
        legalBalls: getLegalBallsFromOvers(currentRealScore?.o),
      }
    : demoMatch;

  const refreshRealMatches = useCallback(async () => {
    setRealMatchesLoading(true);
    setRealMatchesError("");
    try {
      const data = await getRealMatches();
      setRealMatches(Array.isArray(data.matches) ? data.matches : []);
      setRealMatchesUpdatedAt(data.updatedAt || "");
      setRealMatchesCached(Boolean(data.cached));
      const liveMatch = data.matches?.find(
        (realMatch) => realMatch.matchStarted && !realMatch.matchEnded
      );
      const shouldAutoSelect = autoSelectRealMatchRef.current;
      autoSelectRealMatchRef.current = false;
      setSelectedMatch((current) => {
        const refreshedMatch = data.matches?.find(
          (realMatch) => realMatch.id === current?.id
        );
        if (current) {
          return refreshedMatch || current;
        }
        return shouldAutoSelect ? liveMatch || null : null;
      });
    } catch (error) {
      setRealMatchesError(error.message);
    } finally {
      setRealMatchesLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshRealMatches();
  }, [refreshRealMatches]);

  useEffect(() => {
    setLeaderboard([]);
    setLeaderboardError("");
    setPredictionState({ loading: false, error: "", success: "" });
    setAskAnswer("");
    setAskError("");
  }, [activeMatchId]);

  useEffect(() => {
    let active = true;
    getMatches()
      .then((data) => {
        if (active) setMatches(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (active) setMatchError(error.message);
      })
      .finally(() => {
        if (active) setMatchLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const latestBallSeq = balls.at(-1)?.seq ?? 0;
  useEffect(() => {
    if (activeMatchId !== MATCH_ID) {
      return undefined;
    }
    if (!latestBallSeq) {
      return undefined;
    }
    let active = true;
    getMatches()
      .then((data) => {
        if (active) {
          setMatches(Array.isArray(data) ? data : []);
          setMatchError("");
        }
      })
      .catch((error) => {
        if (active) setMatchError(error.message);
      });
    return () => {
      active = false;
    };
  }, [activeMatchId, latestBallSeq]);

  useEffect(() => {
    let active = true;
    setFeedLoading(true);
    setFeedError("");
    getBalls(activeMatchId)
      .then((data) => {
        if (active) seedBalls(data.balls || []);
      })
      .catch((error) => {
        if (active) setFeedError(error.message);
      })
      .finally(() => {
        if (active) setFeedLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeMatchId, seedBalls]);

  const refreshLeaderboard = useCallback(async () => {
    setLeaderboardError("");
    setLeaderboardLoading(true);
    try {
      const data = await getLeaderboard(activeMatchId);
      setLeaderboard(data.leaderboard || []);
    } catch (error) {
      setLeaderboardError(error.message);
    } finally {
      setLeaderboardLoading(false);
    }
  }, [activeMatchId]);

  useEffect(() => {
    refreshLeaderboard();
  }, [leaderboardVersion, refreshLeaderboard]);

  useEffect(() => {
    let active = true;
    setChatLoading(true);
    setChatError("");
    getChat(activeMatchId)
      .then((data) => {
        if (active) seedChatMessages(data.messages || []);
      })
      .catch((error) => {
        if (active) setChatError(error.message);
      })
      .finally(() => {
        if (active) setChatLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeMatchId, seedChatMessages]);

  useEffect(() => {
    if (connectionStatus !== "Connected") {
      return;
    }
    if (!connectedOnceRef.current) {
      connectedOnceRef.current = true;
      return;
    }

    getChat(activeMatchId)
      .then((data) => seedChatMessages(data.messages || []))
      .catch((error) => setChatError(error.message));
  }, [activeMatchId, connectionStatus, seedChatMessages]);

  const handleAuthenticated = (result) => {
    localStorage.setItem("krikbuzz-auth", JSON.stringify(result));
    setAuth(result);
    setShowAuth(false);
  };

  const handleLogout = () => {
    localStorage.removeItem("krikbuzz-auth");
    setAuth(null);
  };

  const openAuth = (mode = "login") => {
    setAuthMode(mode);
    setShowAuth(true);
  };
  const closeAuth = useCallback(() => setShowAuth(false), []);
  const openLogin = () => openAuth("login");

  const handlePrediction = async () => {
    if (!auth?.token) {
      openLogin();
      return;
    }
    if (!selectedBucket) {
      setPredictionState((current) => ({ ...current, error: "Choose a run bucket first." }));
      return;
    }
    const upcomingOver = Math.floor((predictionMatch?.legalBalls ?? 0) / 6) + 1;
    setPredictionState({ loading: true, error: "", success: "" });
    try {
      await submitPrediction(
        activeMatchId,
        {
          innings: predictionMatch?.currentInnings ?? 1,
          over: upcomingOver - 1,
          bucket: selectedBucket,
        },
        auth.token
      );
      setPredictionState({
        loading: false,
        error: "",
        success: `Prediction locked for over ${upcomingOver}. Good luck!`,
      });
      setSelectedBucket("");
    } catch (error) {
      setPredictionState({ loading: false, error: error.message, success: "" });
    }
  };

  const handleChatSubmit = async (event) => {
    event.preventDefault();
    if (!auth?.token) {
      openLogin();
      return;
    }
    if (!chatDraft.trim()) {
      return;
    }
    setChatSending(true);
    setChatError("");
    try {
      const data = await sendChat(activeMatchId, chatDraft, auth.token);
      addChatMessage(data.message);
      setChatDraft("");
    } catch (error) {
      if (error.status === 422) {
        setChatError(`${error.message} Try rephrasing your message.`);
      } else if (error.status === 429) {
        setChatError(`${error.message} Please wait a moment and try again.`);
      } else {
        setChatError(error.message);
      }
    } finally {
      setChatSending(false);
    }
  };

  const handleAsk = async (event) => {
    event.preventDefault();
    if (!askQuestion.trim()) return;
    setAskLoading(true);
    setAskError("");
    setAskAnswer("");
    try {
      const data = await askMatch(activeMatchId, askQuestion.trim());
      setAskAnswer(data.answer);
    } catch (error) {
      setAskError(error.message);
    } finally {
      setAskLoading(false);
    }
  };

  const handleSimulate = async () => {
    if (!auth?.token) return;
    setSimulateState({ loading: true, error: "" });
    try {
      const data = await simulateBall(MATCH_ID, auth.token);
      if (data.match) {
        setMatches((current) =>
          current.map((item) =>
            item.matchId === MATCH_ID ? { ...item, ...data.match } : item
          )
        );
      }
      setSimulateState({ loading: false, error: "" });
    } catch (error) {
      setSimulateState({ loading: false, error: error.message });
    }
  };

  const selectRealMatch = (realMatch) => {
    setSelectedMatch(realMatch);
    requestAnimationFrame(() => {
      scoreboardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const switchToDemo = () => {
    setSelectedMatch(null);
    requestAnimationFrame(() => {
      scoreboardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Krikbuzz Live home">
          <span className="brand-mark"><Activity size={19} /></span>
          <span className="brand-name">Krikbuzz<span>Live</span></span>
        </a>
        <div className="header-live">
          <span className="live-pulse" />
          <span>LIVE</span>
        </div>
        <StatusIndicator status={connectionStatus} />
        <div className="header-account">
          {auth?.user ? (
            <>
              <div className="signed-in-user">
                <span className="user-avatar">{auth.user.name?.slice(0, 1).toUpperCase()}</span>
                <span className="signed-in-name">{auth.user.name}</span>
                <span className={`role-badge ${auth.user.role === "admin" ? "admin" : ""}`}>
                  {auth.user.role}
                </span>
              </div>
              <button className="icon-button logout-button" type="button" onClick={handleLogout} aria-label="Logout">
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <>
              <button className="button button-quiet header-login" type="button" onClick={openLogin}>
                Login
              </button>
              <button className="button button-primary header-signup" type="button" onClick={() => openAuth("signup")}>
                Sign up <ArrowRight size={15} />
              </button>
            </>
          )}
        </div>
      </header>

      <main className="page-content">
        <div className="page-title-row">
          <div>
            <p className="section-kicker">YOUR LIVE CRICKET DESK</p>
            <h1>Match centre</h1>
            <button
              className="back-to-matches"
              onClick={() => setActiveTab("real")}
              type="button"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Back to all matches
            </button>
          </div>
          {matchLoading ? (
            <span className="match-status loading-status"><RefreshCw className="spin" size={14} /> Loading match</span>
          ) : (
            <span className="match-status"><span /> {match?.status || "Waiting for match"}</span>
          )}
        </div>
        {matchError && <ErrorBanner>{matchError}</ErrorBanner>}
        <div className="match-sticky-shell">
          <Scoreboard
            auth={auth}
            balls={balls}
            isRealMatch={isRealMatch}
            match={match}
            onSimulate={handleSimulate}
            onSwitchToDemo={switchToDemo}
            scoreboardRef={scoreboardRef}
            simulateState={simulateState}
          />
          <div className="workspace-card workspace-tabs">
            <TabNavigation activeTab={activeTab} onChange={setActiveTab} />
          </div>
        </div>

        <section className="workspace-card workspace-panel">
          <div
            aria-labelledby={`tab-${activeTab}`}
            className="tab-panel"
            id="match-tab-panel"
            role="tabpanel"
          >
            {activeTab === "feed" && (
              <LiveFeed balls={balls} error={feedError} isLoading={feedLoading} />
            )}
            {activeTab === "predict" && (
              <PredictionPanel
                auth={auth}
                leaderboard={leaderboard}
                leaderboardError={leaderboardError}
                leaderboardLoading={leaderboardLoading}
                match={predictionMatch}
                onLogin={openLogin}
                onSelectBucket={(bucket) => {
                  setSelectedBucket(bucket);
                  setPredictionState({ loading: false, error: "", success: "" });
                }}
                onSubmit={handlePrediction}
                predictionState={predictionState}
                selectedBucket={selectedBucket}
              />
            )}
            {activeTab === "chat" && (
              <ChatPanel
                auth={auth}
                draft={chatDraft}
                error={chatError}
                isLoading={chatLoading}
                messages={chatMessages}
                onDraftChange={setChatDraft}
                onLogin={openLogin}
                onSubmit={handleChatSubmit}
                sending={chatSending}
              />
            )}
            {activeTab === "ask" && (
              <AskPanel
                answer={askAnswer}
                error={askError}
                isLoading={askLoading}
                onAsk={handleAsk}
                onQuestionChange={setAskQuestion}
                question={askQuestion}
              />
            )}
            {activeTab === "real" && (
              <RealScoresPanel
                cached={realMatchesCached}
                error={realMatchesError}
                isLoading={realMatchesLoading}
                matches={realMatches}
                onRefresh={refreshRealMatches}
                onSelectMatch={selectRealMatch}
                selectedMatchId={selectedMatch?.id || ""}
                updatedAt={realMatchesUpdatedAt}
              />
            )}
          </div>
        </section>
        <footer className="page-footer">
          <span><Radio size={14} /> Ball-by-ball, as it happens.</span>
          <span>Krikbuzz Live <span className="footer-dot">·</span> Made for fans</span>
        </footer>
      </main>

      {activeTab === "feed" && (
        <button
          aria-label="Back to match scoreboard"
          className="back-to-top"
          onClick={() => scoreboardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
          title="Back to match scoreboard"
          type="button"
        >
          <ArrowUp size={18} aria-hidden="true" />
        </button>
      )}

      {showAuth && (
        <AuthModal
          initialMode={authMode}
          onAuthenticated={handleAuthenticated}
          onClose={closeAuth}
        />
      )}
    </div>
  );
}
