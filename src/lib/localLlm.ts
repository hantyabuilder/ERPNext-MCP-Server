import {
  MCP_SANDBOX_TOOLS,
  executeSandboxTool,
} from '../shared/erpnextSandbox.ts';
import { generateProjectFiles } from '../shared/mcpGenerator.ts';
import type {
  CodeUpdateSummary,
  CustomToolSpec,
  GeneratedFile,
  LocalLlmConfig,
  ProjectConfig,
  SandboxState,
  ToolCallTrace,
  ToolParamSpec,
} from '../shared/types.ts';

interface LocalChatResult {
  reply: string;
  intent: 'sandbox' | 'code_edit' | 'general';
  providerLabel: string;
  toolTraces: ToolCallTrace[];
  sandboxState: SandboxState;
  customTools: CustomToolSpec[];
  files?: GeneratedFile[];
  codeUpdate?: CodeUpdateSummary;
}

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed.slice(0, -'/chat/completions'.length);
  }
  return trimmed;
}

function validateLocalUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL Endpoint Lokal tidak valid. Contoh: http://localhost:11434/v1');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Protokol Endpoint Lokal harus http:// atau https://');
  }
  return normalizeBaseUrl(parsed.toString());
}

const LOCAL_MODIFY_TOOL = {
  type: 'function',
  function: {
    name: 'add_or_update_mcp_tools',
    description:
      'Menambahkan tool MCP baru ke kode sumber ERPNext MCP Server (Python FastMCP & TypeScript SDK).',
    parameters: {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        tools: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              description: { type: 'string' },
              module: { type: 'string' },
              httpMethod: { type: 'string', enum: ['GET', 'POST'] },
              endpoint: { type: 'string' },
              forceDraftDocstatus: { type: 'boolean' },
              parameters: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    type: { type: 'string' },
                    description: { type: 'string' },
                    required: { type: 'boolean' },
                  },
                  required: ['name', 'type', 'description', 'required'],
                },
              },
            },
            required: ['name', 'description', 'module', 'httpMethod', 'endpoint', 'parameters'],
          },
        },
      },
      required: ['summary', 'tools'],
    },
  },
};

function sanitizeLocalTool(raw: Record<string, unknown>): CustomToolSpec | null {
  const name = String(raw.name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_|_$/g, '');
  if (!name) return null;
  const rawParams = Array.isArray(raw.parameters) ? raw.parameters : [];
  const allowedTypes = new Set(['string', 'number', 'integer', 'boolean', 'object', 'array']);
  const parameters: ToolParamSpec[] = rawParams
    .filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
    .map((p) => {
      const t = String(p.type ?? 'string');
      return {
        name: String(p.name ?? 'param').replace(/[^a-z0-9_]/gi, '_'),
        type: (allowedTypes.has(t) ? t : 'string') as ToolParamSpec['type'],
        description: String(p.description ?? ''),
        required: Boolean(p.required),
      };
    });

  return {
    name,
    description: String(raw.description ?? `Tool kustom ${name}`),
    module: String(raw.module ?? 'Custom'),
    httpMethod: raw.httpMethod === 'POST' ? 'POST' : 'GET',
    endpoint: String(raw.endpoint ?? '/api/resource/DocType'),
    parameters,
    forceDraftDocstatus: Boolean(raw.forceDraftDocstatus),
  };
}

export async function runLocalOpenAiChat(params: {
  config: LocalLlmConfig;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  projectConfig: ProjectConfig;
  customTools: CustomToolSpec[];
  sandboxState: SandboxState;
}): Promise<LocalChatResult> {
  const baseUrl = validateLocalUrl(params.config.baseUrl);
  const endpoint = `${baseUrl}/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.config.optionalBearerToken.trim()) {
    headers.Authorization = `Bearer ${params.config.optionalBearerToken.trim()}`;
  }

  const tools = [
    ...MCP_SANDBOX_TOOLS.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    })),
    LOCAL_MODIFY_TOOL,
  ];

  const messages: Array<Record<string, unknown>> = [
    {
      role: 'system',
      content:
        'Anda adalah ERPNext MCP Architect dalam Bahasa Indonesia. Gunakan tool yang tersedia untuk cek stok, daftar dokumen, faktur overdue, atau membuat draf Sales Order (wajib docstatus: 0). Bila diminta menambah tool kode MCP Server, panggil add_or_update_mcp_tools.',
    },
    ...params.history.slice(-8).map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: params.message },
  ];

  let sandboxState = params.sandboxState;
  let customTools = [...params.customTools];
  const toolTraces: ToolCallTrace[] = [];
  const addedTools: string[] = [];
  let didCodeEdit = false;
  let codeEditSummary = '';
  let finalReply = '';

  for (let round = 0; round < 4; round++) {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: params.config.model || 'llama3.1',
          messages,
          tools,
          tool_choice: 'auto',
          temperature: 0.2,
        }),
      });
    } catch {
      throw new Error(
        `Tidak dapat menghubungi Endpoint Lokal di ${baseUrl}. Pastikan Ollama / llama-server berjalan dan mengizinkan CORS dari browser, atau beralih ke mode Gemini Server.`
      );
    }

    if (!response.ok) {
      const txt = await response.text();
      throw new Error(`Endpoint Lokal mengembalikan HTTP ${response.status}: ${txt.slice(0, 220)}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{
        message?: {
          role?: string;
          content?: string | null;
          tool_calls?: Array<{
            id?: string;
            function?: { name?: string; arguments?: string };
          }>;
        };
      }>;
    };

    const assistantMsg = json.choices?.[0]?.message;
    if (!assistantMsg) {
      throw new Error('Respons Endpoint Lokal tidak berisi choices[0].message.');
    }

    const calls = assistantMsg.tool_calls ?? [];
    if (calls.length === 0) {
      finalReply = (assistantMsg.content ?? '').trim();
      break;
    }

    messages.push(assistantMsg);

    for (const call of calls) {
      const fnName = call.function?.name ?? '';
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = call.function?.arguments
          ? (JSON.parse(call.function.arguments) as Record<string, unknown>)
          : {};
      } catch {
        parsedArgs = {};
      }

      if (fnName === 'add_or_update_mcp_tools') {
        const incoming = Array.isArray(parsedArgs.tools) ? parsedArgs.tools : [];
        const normalized = incoming
          .filter((i): i is Record<string, unknown> => typeof i === 'object' && i !== null)
          .map(sanitizeLocalTool)
          .filter((t): t is CustomToolSpec => t !== null);

        const map = new Map<string, CustomToolSpec>();
        customTools.forEach((t) => map.set(t.name, t));
        normalized.forEach((t) => {
          map.set(t.name, t);
          if (!addedTools.includes(t.name)) addedTools.push(t.name);
        });
        customTools = Array.from(map.values());
        codeEditSummary = String(parsedArgs.summary ?? `Menambahkan ${normalized.length} tool kustom.`);
        didCodeEdit = true;

        messages.push({
          role: 'tool',
          tool_call_id: call.id ?? fnName,
          content: JSON.stringify({ status: 'updated', summary: codeEditSummary, addedTools }),
        });
      } else {
        const exec = executeSandboxTool(fnName, parsedArgs, sandboxState);
        sandboxState = exec.nextState;
        toolTraces.push(exec.trace);
        messages.push({
          role: 'tool',
          tool_call_id: call.id ?? fnName,
          content: JSON.stringify(exec.trace.response),
        });
      }
    }
  }

  const updatedFiles = didCodeEdit
    ? generateProjectFiles(params.projectConfig, customTools)
    : undefined;

  return {
    reply:
      finalReply ||
      (didCodeEdit
        ? `Kode MCP Server diperbarui oleh endpoint lokal: ${codeEditSummary}`
        : 'Simulasi tool selesai melalui endpoint lokal.'),
    intent: didCodeEdit ? 'code_edit' : toolTraces.length > 0 ? 'sandbox' : 'general',
    providerLabel: `Lokal (${params.config.model || 'OpenAI-compatible'})`,
    toolTraces,
    sandboxState,
    customTools,
    ...(updatedFiles
      ? {
          files: updatedFiles,
          codeUpdate: {
            action: 'added_tool',
            summary: codeEditSummary,
            changedFiles: updatedFiles.map((f) => f.path),
            addedTools,
          },
        }
      : {}),
  };
}
