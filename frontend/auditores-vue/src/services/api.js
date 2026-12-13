const API_BASE = "http://localhost:3000/api";
export const API_TOKEN_KEY = "auditores.api-token";

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem(API_TOKEN_KEY);
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const text = await response.text();
  let payload = null;

  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { message: text };
    }
  }

  if (!response.ok) {
    const detail = payload?.message;
    const message = Array.isArray(detail)
      ? detail.join(" ")
      : typeof detail === "string"
        ? detail
        : "The server request failed.";
    throw new Error(message);
  }

  return payload;
}
