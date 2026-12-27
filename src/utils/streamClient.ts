export interface RuntimeStreamConfig {
  streamingEnabled: boolean;
  maxOutputTokens: number;
  timeoutSec: number;
  defaultModel: string;
}

const STORAGE_KEY = 'ngeebuild_runtime_config';

export const DEFAULT_RUNTIME_CONFIG: RuntimeStreamConfig = {
  streamingEnabled: true,
  maxOutputTokens: 65536,
  timeoutSec: 600,
  defaultModel: 'gemini-2.5-flash',
};

export function loadRuntimeConfig(): RuntimeStreamConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_RUNTIME_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      streamingEnabled: typeof parsed.streamingEnabled === 'boolean' ? parsed.streamingEnabled : true,
      maxOutputTokens: Math.min(Math.max(Number(parsed.maxOutputTokens) || 65536, 1024), 65536),
      timeoutSec: Math.min(Math.max(Number(parsed.timeoutSec) || 600, 30), 600),
      defaultModel: typeof parsed.defaultModel === 'string' && parsed.defaultModel ? parsed.defaultModel : 'gemini-2.5-flash',
    };
  } catch {
    return DEFAULT_RUNTIME_CONFIG;
  }
}

export function saveRuntimeConfig(config: RuntimeStreamConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export interface StreamChatOptions {
  messages: Array<{ role: string; content: string }>;
  targetMode: string;
  model?: string;
  signal?: AbortSignal;
  onChunk?: (accumulatedText: string, bytes: number) => void;
  onStatus?: (status: { model?: string; maxOutputTokens?: number; timeoutMs?: number }) => void;
}

export interface StreamChatResult {
  reply: string;
  bytes: number;
  warning?: string;
}

/**
 * Consume AI response via SSE streaming (with chunk buffer reassembly)
 * or fall back to standard JSON when streaming is disabled.
 */
export async function streamChatRequest(options: StreamChatOptions): Promise<StreamChatResult> {
  const cfg = loadRuntimeConfig();
  const timeoutMs = cfg.timeoutSec * 1000;
  const controller = new AbortController();
  let timedOut = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  try {
    const endpoint = cfg.streamingEnabled ? '/api/chat/stream' : '/api/chat';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.streamingEnabled ? { Accept: 'text/event-stream' } : {}),
      },
      body: JSON.stringify({
        messages: options.messages,
        targetMode: options.targetMode,
        model: options.model || cfg.defaultModel,
        stream: cfg.streamingEnabled,
        maxOutputTokens: cfg.maxOutputTokens,
        timeoutMs,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Server merespon dengan status HTTP ${res.status}`);
    }

    const contentType = res.headers.get('content-type') || '';
    if (!cfg.streamingEnabled || !contentType.includes('text/event-stream') || !res.body) {
      const data = await res.json();
      const reply = String(data.reply || 'Berhasil diproses.');
      options.onChunk?.(reply, reply.length);
      return { reply, bytes: reply.length };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let accumulated = '';
    let totalBytes = 0;
    let warning: string | undefined;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      // Keep the trailing incomplete frame in the buffer for next packet
      buffer = events.pop() || '';

      for (const rawEvent of events) {
        const lines = rawEvent.split(/\r?\n/);
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payload);
            if (parsed.status === 'started') {
              options.onStatus?.({
                model: parsed.model,
                maxOutputTokens: parsed.maxOutputTokens,
                timeoutMs: parsed.timeoutMs,
              });
            }
            if (typeof parsed.chunk === 'string' && parsed.chunk.length > 0) {
              accumulated += parsed.chunk;
              totalBytes = typeof parsed.bytes === 'number' ? parsed.bytes : accumulated.length;
              options.onChunk?.(accumulated, totalBytes);
            } else if (typeof parsed.fullText === 'string' && parsed.fullText.length > accumulated.length) {
              accumulated = parsed.fullText;
              totalBytes = accumulated.length;
              options.onChunk?.(accumulated, totalBytes);
            }
            if (typeof parsed.warning === 'string') {
              warning = parsed.warning;
            }
          } catch {
            // Ignore malformed keepalive or partial JSON frames
          }
        }
      }
    }

    // Flush any remaining decoder bytes
    const tail = decoder.decode();
    if (tail) {
      buffer += tail;
    }

    return {
      reply: accumulated || 'Berhasil diproses.',
      bytes: totalBytes || accumulated.length,
      warning,
    };
  } catch (err: any) {
    if (timedOut) {
      throw new Error(`Melewati batas waktu streaming (${cfg.timeoutSec} detik). Coba lagi atau perbesar timeout di panel Admin.`);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', forwardAbort);
    }
  }
}
