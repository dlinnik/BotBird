import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ElicitRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { config } from '../config.js';

export interface McpToolDef {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface BirdMCPConnection {
  tools: McpToolDef[];
  callTool: (name: string, args: Record<string, unknown>) => Promise<string>;
  close: () => Promise<void>;
}

function resultToText(result: unknown): string {
  const content = (result as { content?: Array<{ type?: string; text?: string }> })?.content;
  if (Array.isArray(content)) {
    const parts = content
      .map((item) => (item?.type === 'text' && typeof item.text === 'string' ? item.text : ''))
      .filter(Boolean);
    if (parts.length > 0) return parts.join('\n');
  }
  const structured = (result as { structuredContent?: unknown })?.structuredContent;
  if (structured !== undefined) return JSON.stringify(structured);
  try {
    return JSON.stringify(result);
  } catch {
    return String(result);
  }
}

export async function connectBirdMCP(params: {
  token: string;
  projectId?: string;
  onElicitation: (params: {
    message: string;
    requestedSchema?: Record<string, unknown>;
  }) => Promise<boolean>;
}): Promise<BirdMCPConnection> {
  const headers: Record<string, string> = {
    'X-Databird-Token': params.token,
  };
  if (params.projectId) {
    headers['X-Databird-Project-Id'] = params.projectId;
  }

  const transport = new StreamableHTTPClientTransport(new URL(config.birdmcp.url), {
    requestInit: { headers },
  });

  const client = new Client(
    { name: 'birdbot', version: '1.0.0' },
    {
      capabilities: {
        elicitation: { form: {} },
      },
    }
  );

  client.setRequestHandler(ElicitRequestSchema, async (request) => {
    const reqParams = request.params as {
      message?: string;
      requestedSchema?: Record<string, unknown>;
    };
    const approved = await params.onElicitation({
      message: reqParams.message ?? 'Подтвердите действие',
      requestedSchema: reqParams.requestedSchema,
    });
    if (approved) {
      return { action: 'accept', content: { confirm: true } };
    }
    return { action: 'decline' };
  });

  await client.connect(transport);

  const toolsResult = await client.listTools();
  const tools: McpToolDef[] = (toolsResult.tools ?? []).map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema as Record<string, unknown>,
  }));

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    try {
      await client.close();
    } catch {
      /* ignore close errors */
    }
  };

  return {
    tools,
    callTool: async (name, args) => {
      const result = await client.callTool({ name, arguments: args });
      return resultToText(result);
    },
    close,
  };
}
