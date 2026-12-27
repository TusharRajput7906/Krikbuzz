const defaultApiBase = "https://krikbuzz-live-backend-gj41.onrender.com";

export const API_BASE =
  import.meta.env.VITE_API_URL || defaultApiBase;
export const WS_BASE =
  import.meta.env.VITE_WS_URL || API_BASE.replace(/^http/, "ws");
