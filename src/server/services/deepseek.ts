import { config } from '../config.js';

export interface DeepSeekTool {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
}

export interface DeepSeekMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content?: unknown;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

export interface DeepSeekAssistantMessage {
  role: 'assistant';
  content?: string | null;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
}

function buildSignal(external?: AbortSignal, timeoutMs = config.deepseek.requestTimeoutMs): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('DeepSeek request timeout')), timeoutMs);
  const onAbort = (): void => controller.abort(external?.reason ?? new Error('Aborted'));
  if (external) {
    if (external.aborted) onAbort();
    else external.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', onAbort);
    },
  };
}

async function readError(response: Response): Promise<string> {
  const text = await response.text().catch(() => '');
  return `DeepSeek HTTP ${response.status}: ${text.slice(0, 500)}`;
}

export function isDeepSeekConfigured(): boolean {
  return Boolean(config.deepseek.apiKey);
}

export async function chatCompletion(params: {
  messages: DeepSeekMessage[];
  tools?: DeepSeekTool[];
  signal?: AbortSignal;
}): Promise<DeepSeekAssistantMessage> {
  if (!config.deepseek.apiKey) {
    throw new Error('DEEPSEEK_API_KEY is not configured');
  }

  const body: Record<string, unknown> = {
    model: config.deepseek.model,
    messages: params.messages,
  };
  if (params.tools && params.tools.length > 0) {
    body.tools = params.tools;
    body.tool_choice = 'auto';
  }

  const { signal, cleanup } = buildSignal(params.signal);
  try {
    const response = await fetch(`${config.deepseek.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.deepseek.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });

    if (!response.ok) {
      throw new Error(await readError(response));
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: DeepSeekAssistantMessage }>;
    };
    const message = data.choices?.[0]?.message;
    if (!message) {
      throw new Error('DeepSeek returned empty response');
    }
    return message;
  } finally {
    cleanup();
  }
}

export async function uploadFileToDeepSeek(params: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  purpose: 'user_data' | 'text_recognition' | 'rich_layout_recognition';
}): Promise<string> {
  if (!config.deepseek.apiKey) {
    throw new Error('DEEPSEEK_API_KEY is not configured');
  }

  const form = new FormData();
  // Docs require `purpose` before `file`.
  form.append('purpose', params.purpose);
  form.append('expires_after[anchor]', 'created_at');
  form.append('expires_after[seconds]', '86400');
  const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType || 'application/octet-stream' });
  form.append('file', blob, params.filename);

  const { signal, cleanup } = buildSignal(undefined, Math.max(config.deepseek.requestTimeoutMs, 180000));
  try {
    const response = await fetch(`${config.deepseek.baseUrl}/files`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.deepseek.apiKey}` },
      body: form,
      signal,
    });
    if (!response.ok) {
      throw new Error(await readError(response));
    }
    const data = (await response.json()) as { id?: string };
    if (!data.id) throw new Error('DeepSeek Files API returned no file id');
    return data.id;
  } finally {
    cleanup();
  }
}
