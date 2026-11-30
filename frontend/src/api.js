const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

async function request(path, options = {}, timeoutMs) {
  let response;
  let payload;
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    timeoutMs ?? (path === "/api/chat" ? 120000 : 15000),
  );
  try {
    response = await fetch(API_BASE_URL + path, {
      ...options,
      signal: controller.signal,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
    payload = await response.json().catch(() => ({}));
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(path === "/api/chat"
        ? "This question is taking too long. Please try again in a moment."
        : "Loading programs timed out. Check that the backend is running, then reload.");
    }
    throw new Error("The UniInfo service could not be reached. Check that the backend is running and try again.");
  } finally {
    window.clearTimeout(timeout);
  }

  if (!response.ok) {
    const detail = payload.detail;
    const message = typeof detail === "string"
      ? detail
      : Array.isArray(detail)
        ? detail.map((item) => item.msg).filter(Boolean).join(" ")
        : "Something went wrong. Please try again.";
    throw new Error(message);
  }
  return payload;
}

export function getPrograms() {
  return request("/api/programs");
}

export function checkHealth() {
  return request("/health", {}, 8000);
}

export function askQuestion(payload) {
  return request("/api/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
