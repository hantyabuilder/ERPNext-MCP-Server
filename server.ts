import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  MCP_SANDBOX_TOOLS,
  createInitialSandboxState,
  executeSandboxTool,
} from './src/shared/erpnextSandbox.ts';
import {
  DEFAULT_PROJECT_CONFIG,
  generateProjectFiles,
} from './src/shared/mcpGenerator.ts';
import type {
  CustomToolSpec,
  SandboxState,
  ToolCallTrace,
  ToolParamSpec,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum tersedia di environment server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ProjectConfigSchema = z.object({
  serverName: z.string().min(1).max(80).default(DEFAULT_PROJECT_CONFIG.serverName),
  sdk: z.enum(['python', 'typescript']).default('python'),
  transport: z.enum(['stdio', 'http_sse']).default('stdio'),
  httpPort: z.number().int().min(1024).max(65535).default(8000),
  modules: z.object({
    sales_crm: z.boolean(),
    inventory: z.boolean(),
    accounting: z.boolean(),
    purchasing: z.boolean(),
    custom_doctype: z.boolean(),
  }),
  erpnextUrlPlaceholder: z.string().max(200).default(DEFAULT_PROJECT_CONFIG.erpnextUrlPlaceholder),
});

const ToolParamSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['string', 'number', 'integer', 'boolean', 'object', 'array']).default('string'),
  description: z.string().default(''),
  required: z.boolean().default(false),
});

const CustomToolSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().min(1).max(500),
  module: z.string().min(1).max(60).default('Custom'),
  httpMethod: z.enum(['GET', 'POST']).default('GET'),
  endpoint: z.string().min(1).max(200),
  parameters: z.array(ToolParamSchema).default([]),
  forceDraftDocstatus: z.boolean().optional(),
  pythonCode: z.string().optional(),
  typescriptCode: z.string().optional(),
});

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(4000),
  mode: z.enum(['auto', 'sandbox', 'code_edit']).default('auto'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(16)
    .default([]),
  projectConfig: ProjectConfigSchema.default(DEFAULT_PROJECT_CONFIG),
  customTools: z.array(CustomToolSchema).max(30).default([]),
  sandboxState: z
    .object({
      salesOrders: z.array(z.any()),
      customDocuments: z.array(z.any()),
    })
    .optional(),
});

const GenerateRequestSchema = z.object({
  projectConfig: ProjectConfigSchema,
  customTools: z.array(CustomToolSchema).max(30).default([]),
  instruction: z.string().max(2000).optional(),
});

const MODIFY_MCP_TOOLS_DECLARATION = {
  type: 'function' as const,
  name: 'add_or_update_mcp_tools',
  description:
    'Menambahkan atau memperbarui definisi MCP tool di dalam kode sumber proyek ERPNext MCP Server (Python FastMCP & TypeScript SDK). Gunakan tool ini HANYA ketika pengguna meminta menambah, mengubah, atau mengedit kode tool MCP server.',
  parameters: {
    type: 'object',
    properties: {
      summary: {
        type: 'string',
        description: 'Ringkasan singkat perubahan kode dalam Bahasa Indonesia.',
      },
      tools: {
        type: 'array',
        description: 'Daftar tool MCP baru atau yang diperbarui untuk disisipkan ke kode server.',
        items: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: 'Nama fungsi snake_case, contoh: get_employee_attendance atau get_salary_slip.',
            },
            description: {
              type: 'string',
              description: 'Deskripsi singkat tool untuk AI client.',
            },
            module: {
              type: 'string',
              description: 'Nama modul ERPNext, contoh: HR, Manufacturing, CRM, Assets.',
            },
            httpMethod: {
              type: 'string',
              enum: ['GET', 'POST'],
              description: 'Metode HTTP REST API Frappe.',
            },
            endpoint: {
              type: 'string',
              description: 'Path endpoint Frappe REST API, contoh: /api/resource/Attendance.',
            },
            forceDraftDocstatus: {
              type: 'boolean',
              description: 'True jika endpoint POST membuat dokumen yang harus dipaksa docstatus: 0.',
            },
            parameters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  type: {
                    type: 'string',
                    enum: ['string', 'number', 'integer', 'boolean', 'object', 'array'],
                  },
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
};

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      message:
        'GEMINI_API_KEY belum terpasang. Pastikan API key sudah dikonfigurasi di Settings > Secrets, atau beralih ke Endpoint Lokal (Ollama / llama.cpp) di panel kiri.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Akses Gemini API ditolak. Periksa API key Anda di panel Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Kuota Gemini API sedang penuh (429). Tunggu sebentar atau gunakan billing-enabled API key di Settings > Secrets, atau beralih ke Endpoint Lokal.',
    };
  }
  return {
    status: 500,
    message: `Gagal memproses permintaan Gemini API: ${raw.slice(0, 260)}`,
  };
}

function buildSystemInstruction(
  sdk: 'python' | 'typescript',
  transport: 'stdio' | 'http_sse',
  customTools: CustomToolSpec[],
  mode: 'auto' | 'sandbox' | 'code_edit'
): string {
  const customList =
    customTools.length > 0
      ? customTools.map((t) => `- ${t.name} (${t.module}): ${t.httpMethod} ${t.endpoint} — ${t.description}`).join('\n')
      : '- (belum ada tool kustom tambahan)';

  const modeHint =
    mode === 'code_edit'
      ? 'Pengguna berada pada mode Modifikasi Kode. Prioritaskan pemanggilan add_or_update_mcp_tools untuk menyisipkan tool baru atau memperbarui kode MCP Server.'
      : mode === 'sandbox'
        ? 'Pengguna berada pada mode Simulasi Sandbox ERPNext. Panggil tool ERPNext yang relevan (get_doctype_schema, list_documents, get_stock_balance, get_overdue_invoices, create_draft_sales_order, create_draft_document, atau tool kustom) sebelum menjawab.'
        : 'Deteksi maksud pengguna secara otomatis: jika meminta data ERPNext (cek stok, cari pelanggan, faktur overdue, buat draf Sales Order, cek skema DocType) panggil tool ERPNext terkait. Jika meminta menambah atau mengubah kode MCP Server (misalnya menambah modul HR, absensi, slip gaji, manufacturing, dll.), panggil tool `add_or_update_mcp_tools`.';

  return `Anda adalah "ERPNext MCP Architect", asisten teknis Bahasa Indonesia di dalam ERPNext MCP Server Generator & Interactive Sandbox.

Konfigurasi proyek aktif saat ini:
- SDK: ${sdk === 'python' ? 'Python (FastMCP + httpx)' : 'TypeScript (@modelcontextprotocol/sdk + zod)'}
- Transport: ${transport === 'stdio' ? 'stdio (Lokal Desktop/CLI)' : 'Streamable HTTP / SSE'}
- Custom tools saat ini:
${customList}

Panduan perilaku:
1. ${modeHint}
2. Untuk simulasi ERPNext, data yang digunakan adalah data sandbox (PT Nusantara Mandiri, CV Sinar Abadi Teknik, PT Karya Digital Indonesia, UD Maju Jaya Sentosa, ITEM-001 s/d ITEM-004, gudang "Gudang Utama - JKT" dan "Gudang Cabang - SBY").
3. Demi keamanan akuntansi, setiap pembuatan dokumen (Sales Order atau DocType lain) selalu berstatus Draft (docstatus: 0). Tekankan hal ini kepada pengguna bila relevan.
4. Sajikan jawaban dalam Bahasa Indonesia yang ringkas, rapi, profesional, dan mudah dipindai (gunakan poin singkat atau tabel ringkas bila menampilkan angka/stok/faktur). Format angka Rupiah dengan rapi (contoh: Rp 42.250.000).
5. Saat menambah tool kustom melalui \`add_or_update_mcp_tools\`, gunakan nama snake_case yang bersih, endpoint REST API Frappe yang valid (\`/api/resource/<DocType>\` atau \`/api/method/...\`), serta sertakan \`forceDraftDocstatus: true\` jika endpoint POST membuat transaksi akuntansi/operasional.`;
}

function mapCustomToolToGeminiDeclaration(tool: CustomToolSpec) {
  const properties: Record<string, { type: string; description: string }> = {};
  const required: string[] = [];
  for (const param of tool.parameters) {
    properties[param.name] = {
      type: param.type === 'integer' ? 'integer' : param.type === 'number' ? 'number' : param.type === 'boolean' ? 'boolean' : param.type === 'array' ? 'array' : param.type === 'object' ? 'object' : 'string',
      description: param.description || param.name,
    };
    if (param.required) required.push(param.name);
  }
  return {
    type: 'function' as const,
    name: tool.name,
    description: `${tool.description} (Custom tool modul ${tool.module})`,
    parameters: {
      type: 'object',
      properties,
      ...(required.length > 0 ? { required } : {}),
    },
  };
}

function sanitizeCustomToolSpec(raw: Record<string, unknown>): CustomToolSpec | null {
  const name = String(raw.name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_|_$/g, '');
  if (!name) return null;

  const rawParams = Array.isArray(raw.parameters) ? raw.parameters : [];
  const parameters: ToolParamSpec[] = rawParams
    .filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
    .map((p) => {
      const allowedTypes = new Set(['string', 'number', 'integer', 'boolean', 'object', 'array']);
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
    endpoint: String(raw.endpoint ?? '/api/resource/DocType').startsWith('/')
      ? String(raw.endpoint)
      : `/${String(raw.endpoint)}`,
    parameters,
    forceDraftDocstatus: Boolean(raw.forceDraftDocstatus),
  };
}

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.post('/api/generate-project', (req, res) => {
  const parsed = GenerateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Konfigurasi proyek tidak valid.', details: parsed.error.flatten() });
    return;
  }
  const { projectConfig, customTools } = parsed.data;
  const files = generateProjectFiles(projectConfig, customTools);
  res.json({
    files,
    customTools,
    codeUpdate: {
      action: 'generated',
      summary: `Berhasil membuat ulang ${files.length} file proyek ${projectConfig.sdk === 'python' ? 'Python FastMCP' : 'TypeScript MCP SDK'} (${projectConfig.transport === 'stdio' ? 'stdio' : 'Streamable HTTP / SSE'}) dengan ${6 + customTools.length} MCP tools aktif.`,
      changedFiles: files.map((f) => f.path),
      addedTools: [],
    },
  });
});

app.post('/api/chat', async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload pesan tidak valid.', details: parsed.error.flatten() });
    return;
  }

  const { message, mode, history, projectConfig, customTools } = parsed.data;
  let sandboxState: SandboxState = parsed.data.sandboxState
    ? (parsed.data.sandboxState as SandboxState)
    : createInitialSandboxState();

  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
    return;
  }

  const systemInstruction = buildSystemInstruction(
    projectConfig.sdk,
    projectConfig.transport,
    customTools,
    mode
  );

  const tools = [
    ...MCP_SANDBOX_TOOLS,
    ...customTools.map(mapCustomToolToGeminiDeclaration),
    MODIFY_MCP_TOOLS_DECLARATION,
  ];

  const conversationPrefix: Array<Record<string, unknown>> = history.slice(-10).map((turn) =>
    turn.role === 'user'
      ? {
          type: 'user_input',
          content: [{ type: 'text', text: turn.content }],
        }
      : {
          type: 'model_output',
          content: [{ type: 'text', text: turn.content }],
        }
  );

  const stepHistory: Array<Record<string, unknown>> = [
    ...conversationPrefix,
    {
      type: 'user_input',
      content: [{ type: 'text', text: message }],
    },
  ];

  const toolTraces: ToolCallTrace[] = [];
  let updatedCustomTools = [...customTools];
  let addedToolNames: string[] = [];
  let codeEditSummary = '';
  let finalReply = '';
  let didCodeEdit = false;

  try {
    for (let round = 0; round < 5; round++) {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: stepHistory as Parameters<typeof ai.interactions.create>[0]['input'],
        system_instruction: systemInstruction,
        tools: tools as Parameters<typeof ai.interactions.create>[0]['tools'],
        store: false,
      });

      const steps = interaction.steps ?? [];
      const functionCalls = steps.filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> =>
          step.type === 'function_call'
      );

      if (functionCalls.length === 0) {
        finalReply = interaction.output_text?.trim() ?? '';
        break;
      }

      stepHistory.push(...(steps as unknown as Array<Record<string, unknown>>));

      for (const call of functionCalls) {
        const callArgs =
          call.arguments && typeof call.arguments === 'object'
            ? (call.arguments as Record<string, unknown>)
            : {};

        if (call.name === 'add_or_update_mcp_tools') {
          const incomingTools = Array.isArray(callArgs.tools) ? callArgs.tools : [];
          const normalized = incomingTools
            .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
            .map(sanitizeCustomToolSpec)
            .filter((t): t is CustomToolSpec => t !== null);

          const toolMap = new Map<string, CustomToolSpec>();
          for (const existing of updatedCustomTools) {
            toolMap.set(existing.name, existing);
          }
          for (const added of normalized) {
            toolMap.set(added.name, added);
            if (!addedToolNames.includes(added.name)) {
              addedToolNames.push(added.name);
            }
          }
          updatedCustomTools = Array.from(toolMap.values());
          codeEditSummary = String(
            callArgs.summary ?? `Menambahkan ${normalized.length} tool kustom ke proyek MCP Server.`
          );
          didCodeEdit = true;

          const resultPayload = {
            status: 'updated',
            summary: codeEditSummary,
            added_or_updated_tools: normalized.map((t) => ({
              name: t.name,
              module: t.module,
              endpoint: `${t.httpMethod} ${t.endpoint}`,
            })),
            total_tools_now: 6 + updatedCustomTools.length,
          };

          stepHistory.push({
            type: 'function_result',
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(resultPayload),
          });
        } else {
          const execution = executeSandboxTool(call.name, callArgs, sandboxState);
          sandboxState = execution.nextState;
          toolTraces.push(execution.trace);

          stepHistory.push({
            type: 'function_result',
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(execution.trace.response),
          });
        }
      }
    }

    if (!finalReply) {
      if (didCodeEdit) {
        finalReply = `Kode MCP Server telah diperbarui: ${codeEditSummary}. Tool baru (${addedToolNames.join(', ')}) sudah disisipkan ke file utama di panel kanan.`;
      } else if (toolTraces.length > 0) {
        finalReply =
          'Eksekusi simulasi MCP Tool selesai. Periksa detail request dan respons JSON pada kartu tool di atas.';
      } else {
        finalReply = 'Tidak ada respons teks yang dihasilkan. Silakan coba rumuskan ulang pertanyaan Anda.';
      }
    }

    const updatedFiles = didCodeEdit
      ? generateProjectFiles(projectConfig, updatedCustomTools)
      : undefined;

    res.json({
      reply: finalReply,
      intent: didCodeEdit ? 'code_edit' : toolTraces.length > 0 ? 'sandbox' : 'general',
      providerLabel: 'Gemini API (gemini-helium)',
      toolTraces,
      sandboxState,
      customTools: updatedCustomTools,
      ...(updatedFiles
        ? {
            files: updatedFiles,
            codeUpdate: {
              action: 'added_tool',
              summary: codeEditSummary,
              changedFiles: updatedFiles.map((f) => f.path),
              addedTools: addedToolNames,
            },
          }
        : {}),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan pada http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal memulai server:', err);
  process.exit(1);
});
