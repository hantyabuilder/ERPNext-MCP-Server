import React from 'react';
import { RefreshCw, Check, Server, Cpu } from 'lucide-react';
import type {
  ActiveModules,
  LocalLlmConfig,
  ModuleKey,
  ProjectConfig,
} from '../shared/types.ts';

interface SettingsPanelProps {
  config: ProjectConfig;
  onChangeConfig: (next: ProjectConfig) => void;
  llmConfig: LocalLlmConfig;
  onChangeLlmConfig: (next: LocalLlmConfig) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  customToolCount: number;
  geminiConfigured: boolean | null;
}

const MODULE_OPTIONS: Array<{ key: ModuleKey; label: string; desc: string }> = [
  { key: 'sales_crm', label: 'Sales & CRM', desc: 'Customer, Sales Order Draft' },
  { key: 'inventory', label: 'Inventory / Stock', desc: 'Item & saldo Bin gudang' },
  { key: 'accounting', label: 'Accounting / Invoices', desc: 'Sales Invoice Overdue' },
  { key: 'purchasing', label: 'Purchasing', desc: 'Purchase Order & Supplier' },
  { key: 'custom_doctype', label: 'Custom DocType', desc: 'Schema & Draft universal' },
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  config,
  onChangeConfig,
  llmConfig,
  onChangeLlmConfig,
  onGenerate,
  isGenerating,
  customToolCount,
  geminiConfigured,
}) => {
  const toggleModule = (key: ModuleKey) => {
    const nextModules: ActiveModules = {
      ...config.modules,
      [key]: !config.modules[key],
    };
    onChangeConfig({ ...config, modules: nextModules });
  };

  const activeModuleCount = Object.values(config.modules).filter(Boolean).length;

  return (
    <aside className="flex flex-col h-full bg-[#0F172A] border-r border-slate-800 overflow-y-auto">
      <div className="p-4 space-y-5 flex-1">
        <div>
          <h2 className="text-[13px] font-semibold text-slate-100">
            Pengaturan Proyek MCP
          </h2>
          <p className="text-[12px] text-slate-400 mt-1">
            {activeModuleCount} modul aktif · {6 + customToolCount} tool terdaftar
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="server-name"
            className="block text-[12px] font-medium text-slate-300"
          >
            Nama Server
          </label>
          <input
            id="server-name"
            type="text"
            value={config.serverName}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                serverName: e.target.value.replace(/\s+/g, '-').toLowerCase(),
              })
            }
            placeholder="erpnext-mcp-server"
            className="w-full px-3 py-2 text-[13px] font-mono bg-[#0B1120] border border-slate-700 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#2490EF] transition-colors"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-[12px] font-medium text-slate-300">
            Bahasa SDK
          </span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B1120] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, sdk: 'python' })}
              className={`px-2.5 py-2 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.sdk === 'python'
                  ? 'bg-[#2490EF] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Python FastMCP
            </button>
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, sdk: 'typescript' })}
              className={`px-2.5 py-2 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.sdk === 'typescript'
                  ? 'bg-[#2490EF] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              TypeScript SDK
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-[12px] font-medium text-slate-300">
            Transport MCP
          </span>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, transport: 'stdio' })}
              className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors cursor-pointer ${
                config.transport === 'stdio'
                  ? 'bg-[#2490EF]/12 border-[#2490EF]/70 text-slate-100'
                  : 'bg-[#0B1120] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <div className="text-[12px] font-medium">stdio (Lokal Desktop/CLI)</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Claude Desktop, Cursor, Cline
              </div>
            </button>
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, transport: 'http_sse' })}
              className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors cursor-pointer ${
                config.transport === 'http_sse'
                  ? 'bg-[#2490EF]/12 border-[#2490EF]/70 text-slate-100'
                  : 'bg-[#0B1120] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <div className="text-[12px] font-medium">Streamable HTTP / SSE</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Akses remote & orkestrasi container
              </div>
            </button>
          </div>

          {config.transport === 'http_sse' && (
            <div className="pt-1 flex items-center justify-between gap-2">
              <label htmlFor="http-port" className="text-[12px] text-slate-400">
                Port Server
              </label>
              <input
                id="http-port"
                type="number"
                min={1024}
                max={65535}
                value={config.httpPort}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    httpPort: Math.min(65535, Math.max(1024, Number(e.target.value) || 8000)),
                  })
                }
                className="w-24 px-2.5 py-1.5 text-[12px] font-mono tabular-nums bg-[#0B1120] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-[#2490EF]"
              />
            </div>
          )}
        </div>

        <div className="border-t border-slate-800 pt-4 space-y-2.5">
          <span className="block text-[12px] font-medium text-slate-300">
            Modul ERPNext Aktif
          </span>
          <div className="space-y-1.5">
            {MODULE_OPTIONS.map((mod) => {
              const checked = config.modules[mod.key];
              return (
                <button
                  key={mod.key}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggleModule(mod.key)}
                  className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer ${
                    checked
                      ? 'bg-slate-800/70 text-slate-100'
                      : 'hover:bg-slate-800/40 text-slate-400'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                      checked
                        ? 'bg-[#2490EF] border-[#2490EF] text-white'
                        : 'border-slate-600 bg-[#0B1120]'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] font-medium leading-tight">
                      {mod.label}
                    </span>
                    <span className="block text-[11px] text-slate-400 leading-tight mt-0.5">
                      {mod.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-800 pt-4 space-y-1.5">
          <label
            htmlFor="erpnext-url"
            className="block text-[12px] font-medium text-slate-300"
          >
            URL Instance ERPNext (.env)
          </label>
          <input
            id="erpnext-url"
            type="url"
            value={config.erpnextUrlPlaceholder}
            onChange={(e) =>
              onChangeConfig({ ...config, erpnextUrlPlaceholder: e.target.value })
            }
            placeholder="https://erp.perusahaan-anda.co.id"
            className="w-full px-3 py-2 text-[12px] font-mono bg-[#0B1120] border border-slate-700 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#2490EF]"
          />
        </div>

        <div className="border-t border-slate-800 pt-4 space-y-2.5">
          <span className="block text-[12px] font-medium text-slate-300">
            Engine Asisten AI
          </span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B1120] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeLlmConfig({ ...llmConfig, provider: 'gemini' })}
              className={`flex items-center justify-center gap-1.5 px-2 py-1.5 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                llmConfig.provider === 'gemini'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Server className="w-3.5 h-3.5 shrink-0" />
              Gemini
            </button>
            <button
              type="button"
              onClick={() => onChangeLlmConfig({ ...llmConfig, provider: 'local' })}
              className={`flex items-center justify-center gap-1.5 px-2 py-1.5 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                llmConfig.provider === 'local'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 shrink-0" />
              Lokal
            </button>
          </div>

          {llmConfig.provider === 'gemini' ? (
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {geminiConfigured === false
                ? 'Koneksi server Gemini belum aktif di environment ini. Periksa Settings > Secrets atau beralih ke Endpoint Lokal.'
                : 'Menggunakan Gemini API sisi server secara otomatis untuk simulasi tool dan modifikasi kode.'}
            </p>
          ) : (
            <div className="space-y-2.5 pt-1">
              <div className="space-y-1">
                <label htmlFor="local-base-url" className="block text-[11px] text-slate-400">
                  Base URL OpenAI-compatible
                </label>
                <input
                  id="local-base-url"
                  type="url"
                  value={llmConfig.baseUrl}
                  onChange={(e) =>
                    onChangeLlmConfig({ ...llmConfig, baseUrl: e.target.value })
                  }
                  placeholder="http://localhost:11434/v1"
                  className="w-full px-2.5 py-1.5 text-[12px] font-mono bg-[#0B1120] border border-slate-700 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#2490EF]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="local-model" className="block text-[11px] text-slate-400">
                  Nama Model Lokal
                </label>
                <input
                  id="local-model"
                  type="text"
                  value={llmConfig.model}
                  onChange={(e) =>
                    onChangeLlmConfig({ ...llmConfig, model: e.target.value })
                  }
                  placeholder="qwen2.5-coder:7b"
                  className="w-full px-2.5 py-1.5 text-[12px] font-mono bg-[#0B1120] border border-slate-700 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#2490EF]"
                />
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Dipanggil langsung dari browser ke llama-server / Ollama lokal Anda. Pastikan CORS diaktifkan.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="p-4 border-t border-slate-800 bg-[#0F172A] shrink-0">
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-[#2490EF] hover:bg-[#1E7FD6] active:bg-[#1A6FBC] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-4 h-4 shrink-0 ${isGenerating ? 'animate-spin' : ''}`} />
          <span>Generate / Update Kode MCP</span>
        </button>
      </div>
    </aside>
  );
};
