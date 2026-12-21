import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  FileCode2,
  ShieldCheck,
  AlertCircle,
  Loader2,
  TerminalSquare,
  ArrowUpRight,
} from 'lucide-react';
import type { ChatMessage, ToolCallTrace } from '../shared/types.ts';
import { SyntaxViewer } from './SyntaxViewer.tsx';

export type ChatMode = 'auto' | 'sandbox' | 'code_edit';

interface ChatWorkspaceProps {
  messages: ChatMessage[];
  isLoading: boolean;
  mode: ChatMode;
  onModeChange: (mode: ChatMode) => void;
  onSendMessage: (text: string) => void;
  onClearChat: () => void;
  onOpenGeneratedFile: (filePath: string) => void;
  providerLabel: string;
  draftOrderCount: number;
}

const QUICK_CHIPS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Cek stok ITEM-001 & draf SO',
    prompt:
      'Cek stok barang ITEM-001 di semua gudang, lalu buatkan draf Sales Order untuk PT Nusantara Mandiri sebanyak 5 unit.',
  },
  {
    label: 'Daftar faktur Overdue',
    prompt:
      'Ambil semua Sales Invoice yang berstatus Overdue dan hitung total sisa tagihan outstanding.',
  },
  {
    label: 'Skema DocType Sales Order',
    prompt:
      'Ambil skema field dari DocType Sales Order agar saya tahu kolom mana saja yang wajib diisi.',
  },
  {
    label: 'Tambah tool HR & Slip Gaji',
    prompt:
      'Tambahkan tool MCP baru di modul HR untuk cek absensi karyawan (Attendance) dan daftar slip gaji (Salary Slip).',
  },
];

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-800/90 text-[#93C5FD] font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function SafeMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim().toLowerCase();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      const mappedLang =
        lang === 'python' || lang === 'py'
          ? 'python'
          : lang === 'typescript' || lang === 'ts'
            ? 'typescript'
            : lang === 'json'
              ? 'json'
              : 'text';
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-2.5 border border-slate-800 rounded-lg overflow-hidden"
        >
          <SyntaxViewer
            code={codeLines.join('\n')}
            language={mappedLang}
            showLineNumbers={false}
            maxHeightClass="max-h-72"
          />
        </div>
      );
      continue;
    }

    if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
      const headerCells = line
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(
          lines[i]
            .split('|')
            .map((c) => c.trim())
            .filter(Boolean)
        );
        i++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-2.5 overflow-x-auto border border-slate-800 rounded-lg">
          <table className="w-full text-[12px] text-left border-collapse">
            <thead className="bg-slate-800/70 text-slate-300">
              <tr>
                {headerCells.map((h, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 font-medium border-b border-slate-700">
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-slate-800/80 last:border-b-0 hover:bg-slate-800/30">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-slate-200 tabular-nums">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (line.trim().startsWith('### ')) {
      blocks.push(
        <h4 key={`h3-${i}`} className="text-[13px] font-semibold text-white mt-3 mb-1">
          {renderInlineMarkdown(line.trim().slice(4))}
        </h4>
      );
      i++;
      continue;
    }
    if (line.trim().startsWith('## ')) {
      blocks.push(
        <h3 key={`h2-${i}`} className="text-[14px] font-semibold text-white mt-3 mb-1">
          {renderInlineMarkdown(line.trim().slice(3))}
        </h3>
      );
      i++;
      continue;
    }

    if (/^[-*]\s+/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-1.5 space-y-1 pl-4 list-disc text-slate-200">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (!line.trim()) {
      blocks.push(<div key={`sp-${i}`} className="h-1.5" />);
      i++;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed text-slate-200">
        {renderInlineMarkdown(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-1 text-[13.5px]">{blocks}</div>;
}

const ToolTraceCard: React.FC<{ trace: ToolCallTrace }> = ({ trace }) => {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="border border-slate-800 rounded-lg overflow-hidden bg-[#0B1120]">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left hover:bg-slate-800/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
          <TerminalSquare className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
          <span className="font-mono text-[12px] font-medium text-slate-100 truncate">
            {trace.toolName}
          </span>
          <span className="text-[11px] text-slate-500 hidden sm:inline truncate font-mono">
            {trace.method} {trace.endpoint}
          </span>
        </div>
        <span
          className={`font-mono text-[11px] font-medium tabular-nums shrink-0 ${
            trace.isError ? 'text-rose-400' : 'text-emerald-400'
          }`}
        >
          {trace.isError ? `HTTP ${trace.statusCode} Error` : `HTTP ${trace.statusCode} OK`}
        </span>
      </button>

      {expanded && (
        <div className="grid grid-cols-1 xl:grid-cols-2 border-t border-slate-800 divide-y xl:divide-y-0 xl:divide-x divide-slate-800">
          <div className="min-w-0">
            <div className="px-3 py-1.5 bg-slate-900/70 text-[11px] font-medium text-slate-400 border-b border-slate-800/80">
              Tool Call Arguments (JSON)
            </div>
            <SyntaxViewer
              code={JSON.stringify(trace.arguments, null, 2)}
              language="json"
              showLineNumbers={false}
              maxHeightClass="max-h-44"
            />
          </div>
          <div className="min-w-0">
            <div className="px-3 py-1.5 bg-slate-900/70 text-[11px] font-medium text-slate-400 border-b border-slate-800/80">
              Mock Response ERPNext (JSON)
            </div>
            <SyntaxViewer
              code={JSON.stringify(trace.response, null, 2)}
              language="json"
              showLineNumbers={false}
              maxHeightClass="max-h-44"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  messages,
  isLoading,
  mode,
  onModeChange,
  onSendMessage,
  onClearChat,
  onOpenGeneratedFile,
  providerLabel,
  draftOrderCount,
}) => {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    onSendMessage(trimmed);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <section className="flex flex-col h-full bg-[#0B1120] min-w-0">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800 bg-[#0F172A]/80 shrink-0">
        <div className="flex items-center gap-1 p-0.5 bg-[#0B1120] border border-slate-800 rounded-lg">
          {(
            [
              { id: 'auto', label: 'Otomatis' },
              { id: 'sandbox', label: 'Simulasi Sandbox' },
              { id: 'code_edit', label: 'Modifikasi Kode' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onModeChange(item.id)}
              className={`px-2.5 py-1 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === item.id
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 min-w-0">
          <div className="hidden lg:flex items-center gap-2 text-[12px] text-slate-400 whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Draft Safe (docstatus: 0)</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{draftOrderCount} SO dibuat</span>
          </div>
          <button
            type="button"
            onClick={onClearChat}
            className="flex items-center gap-1.5 px-2.5 py-1 text-[12px] text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Bersihkan riwayat chat"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1.5 px-1">
                <span>{isUser ? 'Anda' : 'ERPNext MCP Assistant'}</span>
                {!isUser && msg.providerLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{msg.providerLabel}</span>
                  </>
                )}
              </div>

              {isUser ? (
                <div className="max-w-[85%] px-4 py-2.5 rounded-xl bg-[#2490EF]/18 border border-[#2490EF]/35 text-[13.5px] leading-relaxed text-slate-100 whitespace-pre-wrap">
                  {msg.content}
                </div>
              ) : (
                <div className="w-full max-w-[94%] space-y-3">
                  {msg.toolTraces && msg.toolTraces.length > 0 && (
                    <div className="space-y-2">
                      {msg.toolTraces.map((trace) => (
                        <ToolTraceCard key={trace.id} trace={trace} />
                      ))}
                    </div>
                  )}

                  {msg.codeUpdate && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg bg-emerald-950/35 border border-emerald-800/60">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <FileCode2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-emerald-300">
                            Kode Proyek Diperbarui
                          </div>
                          <div className="text-[12px] text-slate-300 mt-0.5">
                            {msg.codeUpdate.summary}
                          </div>
                          {msg.codeUpdate.addedTools.length > 0 && (
                            <div className="text-[11px] font-mono text-emerald-400/90 mt-1">
                              Tool: {msg.codeUpdate.addedTools.join(', ')}
                            </div>
                          )}
                        </div>
                      </div>
                      {msg.codeUpdate.changedFiles[0] && (
                        <button
                          type="button"
                          onClick={() => onOpenGeneratedFile(msg.codeUpdate!.changedFiles[0])}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12px] font-medium text-emerald-200 hover:text-white bg-emerald-900/50 hover:bg-emerald-800/60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>Lihat Kode</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    className={`px-4 py-3 rounded-xl border ${
                      msg.isError
                        ? 'bg-rose-950/30 border-rose-800/60 text-rose-200'
                        : 'bg-[#0F172A] border-slate-800 text-slate-200'
                    }`}
                  >
                    {msg.isError ? (
                      <div className="flex items-start gap-2 text-[13px]">
                        <AlertCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
                        <p className="leading-relaxed">{msg.content}</p>
                      </div>
                    ) : (
                      <SafeMarkdown content={msg.content} />
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#0F172A] border border-slate-800 text-[13px] text-slate-300 w-fit">
            <Loader2 className="w-4 h-4 text-[#2490EF] animate-spin shrink-0" />
            <span>Menjalankan panggilan tool MCP melalui {providerLabel}...</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      <div className="border-t border-slate-800 bg-[#0F172A] px-4 pt-3 pb-4 space-y-2.5 shrink-0">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={isLoading}
              onClick={() => onSendMessage(chip.prompt)}
              className="text-left px-3 py-2 text-[12px] font-medium text-slate-300 hover:text-white bg-[#0B1120] hover:bg-slate-800/80 border border-slate-800 hover:border-slate-700 rounded-lg transition-colors truncate disabled:opacity-50 cursor-pointer"
              title={chip.prompt}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <div className="flex-1 min-w-0">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              placeholder="Simulasikan perintah ERPNext (mis. cek stok ITEM-001) atau minta tambah tool baru ke kode MCP..."
              className="w-full resize-none px-3.5 py-2.5 text-[13.5px] bg-[#0B1120] border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#2490EF] transition-colors leading-snug"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="h-[46px] px-4 inline-flex items-center justify-center gap-2 bg-[#2490EF] hover:bg-[#1E7FD6] disabled:opacity-50 text-white text-[13px] font-semibold rounded-lg transition-colors shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
      </div>
    </section>
  );
};
