import JSZip from 'jszip';
import type { GeneratedFile, ProjectConfig } from '../shared/types.ts';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadProjectZip(
  files: GeneratedFile[],
  config: ProjectConfig
): Promise<void> {
  const zip = new JSZip();
  const folderName = config.serverName || 'erpnext-mcp-server';
  const root = zip.folder(folderName);
  if (!root) {
    throw new Error('Gagal membuat struktur folder ZIP.');
  }

  for (const file of files) {
    root.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${folderName}-${config.sdk}.zip`);
}

export function downloadProjectMarkdown(
  files: GeneratedFile[],
  config: ProjectConfig
): void {
  const sections = files.map((file) => {
    const fence =
      file.language === 'python'
        ? 'python'
        : file.language === 'typescript'
          ? 'typescript'
          : file.language === 'json'
            ? 'json'
            : file.language === 'markdown'
              ? 'markdown'
              : file.language === 'env'
                ? 'bash'
                : 'text';
    return `## \`${file.path}\`\n\n${file.description}\n\n\`\`\`${fence}\n${file.content.trimEnd()}\n\`\`\``;
  });

  const md = [
    `# ${config.serverName} — Blueprint Lengkap MCP Server ERPNext`,
    '',
    `- **SDK**: ${config.sdk === 'python' ? 'Python FastMCP' : 'TypeScript MCP SDK'}`,
    `- **Transport**: ${config.transport === 'stdio' ? 'stdio (Desktop/CLI)' : `Streamable HTTP / SSE (Port ${config.httpPort})`}`,
    `- **Total File**: ${files.length}`,
    '',
    '---',
    '',
    ...sections,
    '',
  ].join('\n');

  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${config.serverName || 'erpnext-mcp-server'}.md`);
}
