import { PRODUCTS } from "./constants.mjs";

const DEFAULT_BASE_URL = "https://sourcing.pozhuai.com";
const CASE_ID_RE = /^case_[A-Za-z0-9_-]{8,64}$/;
const DEFAULT_RETRY_DELAYS_MS = [1000, 2000, 5000, 10000];
const MAX_SERVER_CHUNK_SEC = 240;

export function isValidCaseId(value) {
  return typeof value === "string" && CASE_ID_RE.test(value.trim());
}

export function formatPrettyEvent(event) {
  const kind = event?.event || "update";
  const seq = event?.seq !== undefined ? ` #${event.seq}` : "";
  const rev =
    kind === "brief_updated" && event?.brief_revision !== undefined
      ? ` rev=${event.brief_revision}`
      : "";
  const status = event?.status ? ` [${event.status}]` : "";
  const lines = [`[${kind}${seq}${rev}${status}] case=${event?.case_id || ""}`];
  if (Array.isArray(event?.updated_fields) && event.updated_fields.length > 0) {
    lines.push(`  Updated fields: ${event.updated_fields.join(", ")}`);
  }
  if (event?.message?.content) {
    lines.push(`  ${String(event.message.content).trim()}`);
  }
  if (Array.isArray(event?.suppliers) && event.suppliers.length > 0) {
    lines.push(`  Matched suppliers (${event.suppliers.length}):`);
    for (const sup of event.suppliers) {
      const parts = [sup.company_name || "Factory"];
      if (sup.moq) parts.push(`MOQ ${sup.moq}`);
      if (sup.fob_price_range) parts.push(`FOB ${sup.fob_price_range}`);
      if (sup.whatsapp_url) parts.push(sup.whatsapp_url);
      else if (sup.contact_email) parts.push(sup.contact_email);
      lines.push(`    - ${parts.join(" | ")}`);
    }
  }
  if (event?.action_hint) {
    lines.push(`  Next: ${event.action_hint}`);
  }
  return lines.join("\n");
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      resolve();
    };
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    void reject;
  });
}

function createAbortLink(parentSignal, chunkTimeoutMs) {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort(parentSignal.reason);
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort(parentSignal.reason);
    } else {
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }
  }
  const timer =
    chunkTimeoutMs > 0
      ? setTimeout(() => controller.abort(new Error("chunk_timeout")), chunkTimeoutMs)
      : null;
  return {
    signal: controller.signal,
    cleanup() {
      if (timer) clearTimeout(timer);
      parentSignal?.removeEventListener("abort", onParentAbort);
    },
  };
}

/**
 * Consume real-time SSE events for a Pozoo Sourcing case until `maxEvents` is reached,
 * overall `timeoutSec` elapses, or `signal` is aborted.
 */
export async function watchSourcingCase({
  caseId,
  sinceSeq = 0,
  sinceBriefRevision = 0,
  maxEvents = 1,
  timeoutSec = 1800,
  role = "specialist",
  baseUrl = process.env.POZOO_SOURCING_BASE_URL || DEFAULT_BASE_URL,
  fetchImpl = globalThis.fetch,
  onEvent = () => {},
  onStatus = () => {},
  signal = undefined,
  retryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
  serverChunkSec = MAX_SERVER_CHUNK_SEC,
} = {}) {
  const cleanCaseId = String(caseId || "").trim();
  if (!isValidCaseId(cleanCaseId)) {
    throw new Error(
      `Invalid case_id "${cleanCaseId}". Expected a Pozoo sourcing case ID like "case_<id>".`,
    );
  }
  const cleanRole = String(role || "specialist").trim().toLowerCase();
  if (cleanRole !== "specialist" && cleanRole !== "all") {
    throw new Error(`Invalid --role "${role}". Supported values: specialist, all.`);
  }
  const cleanBase = String(baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+/i.test(cleanBase)) {
    throw new Error(`Invalid --base-url "${baseUrl}".`);
  }

  let cursorSeq = Math.max(0, Number.isFinite(Number(sinceSeq)) ? Math.floor(Number(sinceSeq)) : 0);
  let cursorBriefRev = Math.max(
    0,
    Number.isFinite(Number(sinceBriefRevision)) ? Math.floor(Number(sinceBriefRevision)) : 0,
  );
  const targetEvents = Math.max(0, Number.isFinite(Number(maxEvents)) ? Math.floor(Number(maxEvents)) : 1);
  const totalTimeoutMs =
    Number.isFinite(Number(timeoutSec)) && Number(timeoutSec) > 0
      ? Math.round(Number(timeoutSec) * 1000)
      : 0;
  const deadlineMs = totalTimeoutMs > 0 ? Date.now() + totalTimeoutMs : 0;

  let delivered = 0;
  let announcedReady = false;
  let retryAttempt = 0;
  const events = [];

  while (!signal?.aborted) {
    if (targetEvents > 0 && delivered >= targetEvents) {
      return {
        ok: true,
        reason: "max_events",
        caseId: cleanCaseId,
        lastSeq: cursorSeq,
        briefRevision: cursorBriefRev,
        delivered,
        events,
      };
    }

    let chunkSec = Math.max(1, Math.min(Number(serverChunkSec) || MAX_SERVER_CHUNK_SEC, MAX_SERVER_CHUNK_SEC));
    if (deadlineMs > 0) {
      const remainingMs = deadlineMs - Date.now();
      if (remainingMs <= 0) {
        const timeoutEvent = {
          event: "timeout",
          case_id: cleanCaseId,
          last_seq: cursorSeq,
          brief_revision: cursorBriefRev,
          delivered,
          track_url: `${cleanBase}/track/${cleanCaseId}`,
        };
        onEvent(timeoutEvent);
        return {
          ok: true,
          reason: "timeout",
          caseId: cleanCaseId,
          lastSeq: cursorSeq,
          briefRevision: cursorBriefRev,
          delivered,
          events,
        };
      }
      chunkSec = Math.max(1, Math.min(chunkSec, Math.ceil(remainingMs / 1000)));
    }

    const params = new URLSearchParams({
      since_seq: String(cursorSeq),
      role: cleanRole,
      timeout: String(chunkSec),
    });
    if (cursorBriefRev > 0) {
      params.set("since_brief_revision", String(cursorBriefRev));
    }
    if (targetEvents > 0) {
      params.set("max_events", String(Math.max(1, targetEvents - delivered)));
    }
    const streamUrl = `${cleanBase}/v1/sourcing/track/${encodeURIComponent(cleanCaseId)}/stream?${params.toString()}`;
    const headers = {
      Accept: "text/event-stream",
      "Cache-Control": "no-cache",
      "User-Agent": `pozoo-watch/${PRODUCTS.sourcing.id}`,
    };
    if (cursorSeq > 0) {
      headers["Last-Event-ID"] = String(cursorSeq);
    }

    const abortLink = createAbortLink(signal, (chunkSec + 20) * 1000);
    let serverDoneReason = "";

    try {
      const resp = await fetchImpl(streamUrl, {
        method: "GET",
        headers,
        signal: abortLink.signal,
      });

      if (resp.status >= 400 && resp.status < 500 && resp.status !== 408 && resp.status !== 429) {
        let detail = "";
        try {
          const errJson = await resp.json();
          detail = errJson?.error?.message || errJson?.error?.code || "";
        } catch {
          // ignore non-JSON body
        }
        const fallbackMsg =
          resp.status === 400 || resp.status === 404
            ? `Sourcing case "${cleanCaseId}" not found or invalid (HTTP ${resp.status}).`
            : `Stream rejected (HTTP ${resp.status}).`;
        throw Object.assign(
          new Error(detail ? `Stream rejected (HTTP ${resp.status}): ${detail}` : fallbackMsg),
          { fatal: true, status: resp.status },
        );
      }

      if (!resp.ok || !resp.body) {
        await resp.body?.cancel().catch(() => {});
        throw new Error(`Stream endpoint returned HTTP ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let frameEvent = "message";
      let frameId = "";
      let frameDataLines = [];

      const flushFrame = () => {
        if (frameDataLines.length === 0) {
          frameEvent = "message";
          frameId = "";
          return;
        }
        const raw = frameDataLines.join("\n");
        const evName = frameEvent;
        const evId = frameId;
        frameEvent = "message";
        frameId = "";
        frameDataLines = [];

        let data;
        try {
          data = JSON.parse(raw);
        } catch {
          data = { event: evName, raw };
        }

        if (evName === "ready") {
          if (Number.isFinite(Number(data?.brief_revision)) && cursorBriefRev === 0) {
            cursorBriefRev = Math.max(0, Math.floor(Number(data.brief_revision)));
          }
          if (!announcedReady) {
            announcedReady = true;
            onStatus(
              `[pozoo-watch] listening case=${cleanCaseId} since_seq=${cursorSeq} role=${cleanRole} stream=${cleanBase}/v1/sourcing/track/${cleanCaseId}/stream`,
            );
          }
          return;
        }

        if (evName === "done") {
          serverDoneReason = String(data?.reason || "");
          if (Number.isFinite(Number(data?.last_seq))) {
            cursorSeq = Math.max(cursorSeq, Number(data.last_seq));
          }
          if (Number.isFinite(Number(data?.brief_revision))) {
            cursorBriefRev = Math.max(cursorBriefRev, Number(data.brief_revision));
          }
          return;
        }

        if (evId && /^\d+$/.test(evId)) {
          cursorSeq = Math.max(cursorSeq, Number(evId));
        }
        if (evName !== "brief_updated" && Number.isFinite(Number(data?.seq))) {
          cursorSeq = Math.max(cursorSeq, Number(data.seq));
        }
        if (Number.isFinite(Number(data?.brief_revision))) {
          cursorBriefRev = Math.max(cursorBriefRev, Number(data.brief_revision));
        }

        retryAttempt = 0;
        delivered += 1;
        events.push(data);
        onEvent(data);
      };

      const processLines = (chunkText) => {
        buffer += chunkText;
        let idx;
        while ((idx = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          if (line.endsWith("\r")) {
            line = line.slice(0, -1);
          }
          if (line === "") {
            flushFrame();
            if (targetEvents > 0 && delivered >= targetEvents) {
              return true;
            }
            continue;
          }
          if (line.startsWith(":")) {
            continue;
          }
          if (line.startsWith("event:")) {
            frameEvent = line.slice(6).trim() || "message";
          } else if (line.startsWith("id:")) {
            frameId = line.slice(3).trim();
          } else if (line.startsWith("data:")) {
            frameDataLines.push(line.slice(5).replace(/^ /, ""));
          }
        }
        return false;
      };

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) {
            const tail = decoder.decode();
            if (tail) processLines(tail);
            if (buffer.length > 0) {
              processLines("\n");
            }
            flushFrame();
            break;
          }
          const text = decoder.decode(value, { stream: true });
          const reached = processLines(text);
          if (reached) {
            try {
              await reader.cancel();
            } catch {
              // ignore cancel error
            }
            break;
          }
        }
      } finally {
        reader.releaseLock();
      }

      if (targetEvents > 0 && delivered >= targetEvents) {
        return {
          ok: true,
          reason: "max_events",
          caseId: cleanCaseId,
          lastSeq: cursorSeq,
          briefRevision: cursorBriefRev,
          delivered,
          events,
        };
      }

      if (signal?.aborted) {
        break;
      }

      // Clean chunk rotation from server timeout: immediately reconnect without error backoff.
      if (serverDoneReason === "timeout") {
        retryAttempt = 0;
        continue;
      }

      // Unexpected clean EOF (without server timeout done frame): back off via retryDelaysMs to avoid hot loops.
      throw new Error(
        serverDoneReason
          ? `stream ended unexpectedly (${serverDoneReason})`
          : "stream closed unexpectedly (EOF)",
      );
    } catch (err) {
      if (err?.fatal) {
        throw err;
      }
      if (signal?.aborted) {
        break;
      }
      const delays = retryDelaysMs.length > 0 ? retryDelaysMs : DEFAULT_RETRY_DELAYS_MS;
      const delayMs = delays[Math.min(retryAttempt, delays.length - 1)];
      retryAttempt += 1;
      const reason = err instanceof Error ? err.message : String(err);
      onStatus(`[pozoo-watch] connection interrupted (${reason}); reconnecting in ${Math.round(delayMs / 100) / 10}s...`);
      if (deadlineMs > 0) {
        const remainingMs = deadlineMs - Date.now();
        if (remainingMs <= 0) {
          continue;
        }
        await sleep(Math.min(delayMs, remainingMs), signal);
      } else {
        await sleep(delayMs, signal);
      }
    } finally {
      abortLink.cleanup();
    }
  }

  return { ok: true, reason: "aborted", caseId: cleanCaseId, lastSeq: cursorSeq, delivered, events };
}
