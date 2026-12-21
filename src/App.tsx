import { useEffect, useState } from 'react';
import { Download, SlidersHorizontal, MessageSquareCode, FolderCode, CheckCircle2 } from 'lucide-react';
import {
  DEFAULT_PROJECT_CONFIG,
  generateProjectFiles,
} from './shared/mcpGenerator.ts';
import { createInitialSandboxState } from './shared/erpnextSandbox.ts';
import type {
  ChatMessage,
  CodeUpdateSummary,
  CustomToolSpec,
  GeneratedFile,
  LocalLlmConfig,
  ProjectConfig,
  SandboxState,
} from './shared/types.ts';
import { SettingsPanel } from './components/SettingsPanel.tsx';
import { ChatWorkspace, type ChatMode } from './components/ChatWorkspace.tsx';
import { FileExplorer } from './components/FileExplorer.tsx';
import { runLocalOpenAiChat } from './lib/localLlm.ts';
import { downloadProjectMarkdown, downloadProjectZip } from './lib/exportUtils.ts';

const STORAGE_KEY = 'erpnext_mcp_studio_state_v1';

const DEFAULT_LLM_CONFIG: LocalLlmConfig = {
  provider: 'gemini',
  baseUrl: 'http://localhost:11434/v1',
  model: 'qwen2.5-coder:7b',
  optionalBearerToken: '',
};

function createWelcomeMessage(sdk: ProjectConfig['sdk']): ChatMessage {
  const mainFile = sdk === 'python' ? 'erpnext_mcp_server.py' : 'src/index.ts';
  return {
    id: 'welcome-1',
    role: 'assistant',
    timestamp: new Date().toISOString(),
    intent: 'general',
    providerLabel: 'Siap Digunakan',
    content: `Proyek awal **${sdk === 'python' ? 'Python FastMCP' : 'TypeScript MCP SDK'}** sudah dibuat tanpa placeholder di panel kanan (\`${mainFile}\`) lengkap dengan 6 tool wajib ERPNext:

- \`get_doctype_schema\` — membaca metadata field DocType via Frappe API
- \`list_documents\` — query dokumen (\`Customer\`, \`Item\`, \`Sales Order\`, \`Sales Invoice\`, \`Purchase Order\`)
- \`get_stock_balance\` — cek \`actual_qty\`, \`reserved_qty\`, dan \`projected_qty\` dari \`Bin\`
- \`get_overdue_invoices\` — rekap faktur Overdue & total \`outstanding_amount\`
- \`create_draft_sales_order\` & \`create_draft_document\` — selalu memaksa \`docstatus: 0\` (Draft)

Pilih perintah cepat di bawah untuk menguji simulasi pemanggilan MCP Tool, atau ketik instruksi untuk menambah tool baru ke kode server Anda.`,
  };
}

interface PersistedWorkspace {
  projectConfig?: ProjectConfig;
  llmConfig?: LocalLlmConfig;
  customTools?: CustomToolSpec[];
  sandboxState?: SandboxState;
}

function loadPersisted(): PersistedWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as PersistedWorkspace;
  } catch {
    return {};
  }
}

export default function App() {
  const [persisted] = useState<PersistedWorkspace>(() => loadPersisted());
  const [projectConfig, setProjectConfig] = useState<ProjectConfig>(
    persisted.projectConfig ?? DEFAULT_PROJECT_CONFIG
  );
  const [llmConfig, setLlmConfig] = useState<LocalLlmConfig>(
    persisted.llmConfig ?? DEFAULT_LLM_CONFIG
  );
  const [customTools, setCustomTools] = useState<CustomToolSpec[]>(
    persisted.customTools ?? []
  );
  const [files, setFiles] = useState<GeneratedFile[]>(() =>
    generateProjectFiles(
      persisted.projectConfig ?? DEFAULT_PROJECT_CONFIG,
      persisted.customTools ?? []
    )
  );
  const [selectedPath, setSelectedPath] = useState<string>(() =>
    (persisted.projectConfig?.sdk ?? 'python') === 'python'
      ? 'erpnext_mcp_server.py'
      : 'src/index.ts'
  );
  const [sandboxState, setSandboxState] = useState<SandboxState>(
    persisted.sandboxState ?? createInitialSandboxState()
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(persisted.projectConfig?.sdk ?? 'python'),
  ]);
  const [chatMode, setChatMode] = useState<ChatMode>('auto');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [mobilePanel, setMobilePanel] = useState<'settings' | 'chat' | 'files'>('chat');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: { geminiConfigured?: boolean }) => {
        if (typeof data.geminiConfigured === 'boolean') {
          setGeminiConfigured(data.geminiConfigured);
        }
      })
      .catch(() => {
        setGeminiConfigured(null);
      });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ projectConfig, llmConfig, customTools, sandboxState })
      );
    } catch {
      // Abaikan kegagalan quota localStorage
    }
  }, [projectConfig, llmConfig, customTools, sandboxState]);

  const showToast = (text: string) => {
    setToast(text);
    setTimeout(() => {
      setToast((current) => (current === text ? null : current));
    }, 2800);
  };

  const handleConfigChange = (next: ProjectConfig) => {
    const sdkChanged = next.sdk !== projectConfig.sdk;
    setProjectConfig(next);
    if (sdkChanged) {
      const updated = generateProjectFiles(next, customTools);
      setFiles(updated);
      setSelectedPath(next.sdk === 'python' ? 'erpnext_mcp_server.py' : 'src/index.ts');
    }
  };

  const handleGenerateProject = async () => {
    setIsGenerating(true);
    try {
      const response = await fetch('/api/generate-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectConfig, customTools }),
      });

      if (!response.ok) {
        throw new Error('Gagal memperbarui file proyek dari server.');
      }

      const data = (await response.json()) as {
        files: GeneratedFile[];
        codeUpdate: CodeUpdateSummary;
      };
      setFiles(data.files);
      const preferred =
        projectConfig.sdk === 'python' ? 'erpnext_mcp_server.py' : 'src/index.ts';
      setSelectedPath((curr) =>
        data.files.some((f) => f.path === curr) ? curr : preferred
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `gen-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toISOString(),
          intent: 'code_edit',
          providerLabel: 'Generator Kode',
          content: data.codeUpdate.summary,
          codeUpdate: data.codeUpdate,
        },
      ]);
      showToast(`Kode ${projectConfig.sdk === 'python' ? 'Python' : 'TypeScript'} diperbarui.`);
    } catch {
      const regenerated = generateProjectFiles(projectConfig, customTools);
      setFiles(regenerated);
      showToast('Kode proyek diperbarui secara lokal.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSendMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setIsChatLoading(true);

    try {
      const historyPayload = nextHistory
        .filter((m) => m.id !== 'welcome-1' && !m.isError)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      if (llmConfig.provider === 'local') {
        const result = await runLocalOpenAiChat({
          config: llmConfig,
          message: text,
          history: historyPayload,
          projectConfig,
          customTools,
          sandboxState,
        });

        setSandboxState(result.sandboxState);
        setCustomTools(result.customTools);
        if (result.files) {
          setFiles(result.files);
          setSelectedPath(
            projectConfig.sdk === 'python' ? 'erpnext_mcp_server.py' : 'src/index.ts'
          );
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: result.reply,
            timestamp: new Date().toISOString(),
            intent: result.intent,
            providerLabel: result.providerLabel,
            toolTraces: result.toolTraces,
            codeUpdate: result.codeUpdate,
          },
        ]);
        return;
      }

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          mode: chatMode,
          history: historyPayload.slice(0, -1),
          projectConfig,
          customTools,
          sandboxState,
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        reply?: string;
        intent?: 'sandbox' | 'code_edit' | 'general';
        providerLabel?: string;
        toolTraces?: ChatMessage['toolTraces'];
        sandboxState?: SandboxState;
        customTools?: CustomToolSpec[];
        files?: GeneratedFile[];
        codeUpdate?: CodeUpdateSummary;
      };

      if (!response.ok) {
        throw new Error(data.error ?? `HTTP ${response.status}`);
      }

      if (data.sandboxState) setSandboxState(data.sandboxState);
      if (data.customTools) setCustomTools(data.customTools);
      if (data.files) {
        setFiles(data.files);
        setSelectedPath(
          projectConfig.sdk === 'python' ? 'erpnext_mcp_server.py' : 'src/index.ts'
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply ?? 'Selesai.',
          timestamp: new Date().toISOString(),
          intent: data.intent,
          providerLabel: data.providerLabel ?? 'Gemini API',
          toolTraces: data.toolTraces,
          codeUpdate: data.codeUpdate,
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil asisten AI.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: msg,
          timestamp: new Date().toISOString(),
          providerLabel: llmConfig.provider === 'local' ? 'Endpoint Lokal' : 'Gemini API',
          isError: true,
        },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleClearChat = () => {
    setSandboxState(createInitialSandboxState());
    setMessages([createWelcomeMessage(projectConfig.sdk)]);
    showToast('Riwayat sandbox dikembalikan ke kondisi awal.');
  };

  const handleOpenFile = (filePath: string) => {
    if (files.some((f) => f.path === filePath)) {
      setSelectedPath(filePath);
    }
    setMobilePanel('files');
  };

  const handleDownloadZip = async () => {
    try {
      await downloadProjectZip(files, projectConfig);
      showToast(`Mengunduh ${projectConfig.serverName}-${projectConfig.sdk}.zip`);
    } catch {
      showToast('Gagal membuat file ZIP.');
    }
  };

  const handleDownloadMarkdown = () => {
    downloadProjectMarkdown(files, projectConfig);
    showToast(`Mengunduh ${projectConfig.serverName}.md`);
  };

  const activeProviderLabel =
    llmConfig.provider === 'local'
      ? `Endpoint Lokal (${llmConfig.model || 'OpenAI'})`
      : 'Gemini API';

  const draftOrderCount = sandboxState.salesOrders.filter((o) => o.docstatus === 0).length;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B1120] text-slate-100 overflow-hidden">
      <header className="h-14 px-4 sm:px-5 border-b border-slate-800 bg-[#0F172A] flex items-center justify-between gap-8 shrink-0">
        <a
          href="#top"
          className="text-[15px] font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          ERPNext MCP Studio
        </a>

        <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-slate-400">
          <span className="text-slate-200 whitespace-nowrap shrink-0">
            {projectConfig.sdk === 'python' ? 'Python FastMCP' : 'TypeScript SDK'}
          </span>
          <span aria-hidden="true" className="text-slate-700">·</span>
          <span className="whitespace-nowrap shrink-0">
            {projectConfig.transport === 'stdio' ? 'Transport stdio' : 'Streamable HTTP / SSE'}
          </span>
          <span aria-hidden="true" className="text-slate-700">·</span>
          <span className="whitespace-nowrap shrink-0 tabular-nums">
            {6 + customTools.length} MCP Tools
          </span>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-[12.5px] font-semibold text-white bg-[#2490EF] hover:bg-[#1E7FD6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh ZIP</span>
          </button>
        </div>
      </header>

      <div className="flex xl:hidden border-b border-slate-800 bg-[#0F172A] px-2 py-1.5 gap-1 shrink-0">
        {(
          [
            { id: 'settings', label: 'Pengaturan', icon: SlidersHorizontal },
            { id: 'chat', label: 'Chat Sandbox', icon: MessageSquareCode },
            { id: 'files', label: `File Kode (${files.length})`, icon: FolderCode },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobilePanel === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobilePanel(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#2490EF]/20 text-white border border-[#2490EF]/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <main className="flex-1 min-h-0 flex overflow-hidden">
        <div
          className={`${
            mobilePanel === 'settings' ? 'flex' : 'hidden'
          } xl:flex w-full xl:w-[276px] shrink-0 h-full min-h-0 flex-col`}
        >
          <SettingsPanel
            config={projectConfig}
            onChangeConfig={handleConfigChange}
            llmConfig={llmConfig}
            onChangeLlmConfig={setLlmConfig}
            onGenerate={handleGenerateProject}
            isGenerating={isGenerating}
            customToolCount={customTools.length}
            geminiConfigured={geminiConfigured}
          />
        </div>

        <div
          className={`${
            mobilePanel === 'chat' ? 'flex' : 'hidden'
          } xl:flex flex-1 min-w-0 h-full min-h-0 flex-col`}
        >
          <ChatWorkspace
            messages={messages}
            isLoading={isChatLoading}
            mode={chatMode}
            onModeChange={setChatMode}
            onSendMessage={handleSendMessage}
            onClearChat={handleClearChat}
            onOpenGeneratedFile={handleOpenFile}
            providerLabel={activeProviderLabel}
            draftOrderCount={draftOrderCount}
          />
        </div>

        <div
          className={`${
            mobilePanel === 'files' ? 'flex' : 'hidden'
          } xl:flex w-full xl:w-[420px] 2xl:w-[480px] shrink-0 h-full min-h-0 flex-col`}
        >
          <FileExplorer
            files={files}
            selectedPath={selectedPath}
            onSelectPath={setSelectedPath}
            config={projectConfig}
            customToolCount={customTools.length}
            onDownloadZip={handleDownloadZip}
            onDownloadMarkdown={handleDownloadMarkdown}
          />
        </div>
      </main>

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#0F172A] border border-emerald-700/70 text-[12.5px] text-emerald-200 shadow-lg"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
