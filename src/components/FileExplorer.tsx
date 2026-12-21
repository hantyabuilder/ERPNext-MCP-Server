import React, { useState } from 'react';
import {
  Copy,
  Check,
  Download,
  FileCode2,
  FileJson,
  FileText,
  FileCog,
} from 'lucide-react';
import type { GeneratedFile, ProjectConfig } from '../shared/types.ts';
import { SyntaxViewer } from './SyntaxViewer.tsx';

interface FileExplorerProps {
  files: GeneratedFile[];
  selectedPath: string;
  onSelectPath: (path: string) => void;
  config: ProjectConfig;
  customToolCount: number;
  onDownloadZip: () => Promise<void>;
  onDownloadMarkdown: () => void;
}

function getFileIcon(language: GeneratedFile['language']) {
  if (language === 'json') return FileJson;
  if (language === 'python' || language === 'typescript') return FileCode2;
  if (language === 'env') return FileCog;
  return FileText;
}

export const FileExplorer: React.FC<FileExplorerProps> = ({
  files,
  selectedPath,
  onSelectPath,
  config,
  customToolCount,
  onDownloadZip,
  onDownloadMarkdown,
}) => {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = activeFile.content;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleZip = async () => {
    setDownloading(true);
    try {
      await onDownloadZip();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <aside className="flex flex-col h-full bg-[#0F172A] border-l border-slate-800 min-w-0">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold text-slate-100 truncate">
            File Proyek Siap Pakai
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {files.length} file · 6 tool inti
            {customToolCount > 0 ? ` + ${customToolCount} kustom` : ''}
          </p>
        </div>
        <span className="text-[11px] font-mono text-emerald-400 whitespace-nowrap shrink-0">
          {config.sdk === 'python' ? 'Python' : 'TypeScript'}
        </span>
      </div>

      <div className="border-b border-slate-800 bg-[#0B1120]/60 max-h-44 overflow-y-auto shrink-0 divide-y divide-slate-800/60">
        {files.map((file) => {
          const Icon = getFileIcon(file.language);
          const isSelected = activeFile?.path === file.path;
          return (
            <button
              key={file.path}
              type="button"
              onClick={() => onSelectPath(file.path)}
              className={`w-full flex items-center gap-2.5 px-4 py-2 text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#2490EF]/15 text-white'
                  : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSelected ? 'text-[#60A5FA]' : 'text-slate-500'
                }`}
              />
              <span className="font-mono text-[12px] truncate flex-1">{file.path}</span>
              <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                {file.content.split('\n').length} baris
              </span>
            </button>
          );
        })}
      </div>

      {activeFile && (
        <>
          <div className="px-4 py-2 border-b border-slate-800 flex items-center justify-between gap-2 bg-[#0F172A] shrink-0">
            <div className="min-w-0">
              <div className="font-mono text-[12px] font-medium text-slate-200 truncate">
                {activeFile.path}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {activeFile.description}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin</span>
                </>
              )}
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            <SyntaxViewer
              code={activeFile.content}
              language={activeFile.language}
              showLineNumbers
              maxHeightClass="flex-1 h-full"
            />
          </div>
        </>
      )}

      <div className="p-3 border-t border-slate-800 bg-[#0F172A] flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleZip}
          disabled={downloading}
          className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-[12.5px] font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Unduh Semua (.zip)</span>
        </button>
        <button
          type="button"
          onClick={onDownloadMarkdown}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Unduh seluruh kode dalam satu file Markdown"
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>.md</span>
        </button>
      </div>
    </aside>
  );
};
