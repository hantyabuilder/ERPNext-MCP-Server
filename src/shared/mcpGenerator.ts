import type { CustomToolSpec, GeneratedFile, ProjectConfig } from './types.ts';

export const DEFAULT_PROJECT_CONFIG: ProjectConfig = {
  serverName: 'erpnext-mcp-server',
  sdk: 'python',
  transport: 'stdio',
  httpPort: 8000,
  modules: {
    sales_crm: true,
    inventory: true,
    accounting: true,
    purchasing: true,
    custom_doctype: true,
  },
  erpnextUrlPlaceholder: 'https://erp.perusahaan-anda.co.id',
};

function sanitizeIdentifier(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_{2,}/g, '_').replace(/^_|_$/g, '') || 'custom_tool';
}

function mapPyType(t: string): string {
  switch (t) {
    case 'integer':
      return 'int';
    case 'number':
      return 'float';
    case 'boolean':
      return 'bool';
    case 'object':
      return 'dict[str, Any]';
    case 'array':
      return 'list[Any]';
    default:
      return 'str';
  }
}

function mapZodType(t: string): string {
  switch (t) {
    case 'integer':
      return 'z.number().int()';
    case 'number':
      return 'z.number()';
    case 'boolean':
      return 'z.boolean()';
    case 'object':
      return 'z.record(z.unknown())';
    case 'array':
      return 'z.array(z.unknown())';
    default:
      return 'z.string()';
  }
}

function buildPythonCustomTools(customTools: CustomToolSpec[]): string {
  if (customTools.length === 0) return '';
  const blocks = customTools.map((tool) => {
    if (tool.pythonCode && tool.pythonCode.trim().length > 0) {
      return tool.pythonCode.trim();
    }
    const fnName = sanitizeIdentifier(tool.name);
    const params = tool.parameters
      .map((p) => {
        const pyT = mapPyType(p.type);
        return p.required ? `${sanitizeIdentifier(p.name)}: ${pyT}` : `${sanitizeIdentifier(p.name)}: Optional[${pyT}] = None`;
      })
      .join(', ');
    const queryLines =
      tool.httpMethod === 'GET'
        ? `    params = {k: v for k, v in {${tool.parameters
            .map((p) => `"${p.name}": ${sanitizeIdentifier(p.name)}`)
            .join(', ')}}.items() if v is not None}\n    return await _frappe_request("GET", "${tool.endpoint}", params=params)`
        : `    payload = {k: v for k, v in {${tool.parameters
            .map((p) => `"${p.name}": ${sanitizeIdentifier(p.name)}`)
            .join(', ')}}.items() if v is not None}${
            tool.forceDraftDocstatus ? '\n    payload["docstatus"] = 0  # Wajib Draft demi keamanan akuntansi' : ''
          }\n    return await _frappe_request("POST", "${tool.endpoint}", json_body=payload)`;

    return `@mcp.tool()
async def ${fnName}(${params}) -> str:
    """${tool.description.replace(/"/g, "'")}"""
${queryLines}`;
  });
  return `\n\n# ---------------------------------------------------------------------------\n# Custom Tools Tambahan (Modul: ${customTools.map((t) => t.module).join(', ')})\n# ---------------------------------------------------------------------------\n\n${blocks.join('\n\n')}`;
}

function buildTsCustomTools(customTools: CustomToolSpec[]): string {
  if (customTools.length === 0) return '';
  const blocks = customTools.map((tool) => {
    if (tool.typescriptCode && tool.typescriptCode.trim().length > 0) {
      return tool.typescriptCode.trim();
    }
    const fnName = sanitizeIdentifier(tool.name);
    const schemaFields = tool.parameters
      .map((p) => {
        const zt = mapZodType(p.type);
        const opt = p.required ? '' : '.optional()';
        return `    ${sanitizeIdentifier(p.name)}: ${zt}${opt}.describe(${JSON.stringify(p.description)}),`;
      })
      .join('\n');
    const argsDestructure = tool.parameters.map((p) => sanitizeIdentifier(p.name)).join(', ');
    const callCode =
      tool.httpMethod === 'GET'
        ? `const params: Record<string, string> = {};
    ${tool.parameters
      .map(
        (p) =>
          `if (${sanitizeIdentifier(p.name)} !== undefined) params[${JSON.stringify(p.name)}] = String(${sanitizeIdentifier(p.name)});`
      )
      .join('\n    ')}
    return await frappeRequest("GET", ${JSON.stringify(tool.endpoint)}, { params });`
        : `const payload: Record<string, unknown> = { ${argsDestructure} };${
            tool.forceDraftDocstatus ? '\n    payload.docstatus = 0; // Paksa status Draft' : ''
          }
    return await frappeRequest("POST", ${JSON.stringify(tool.endpoint)}, { body: payload });`;

    return `server.tool(
  ${JSON.stringify(fnName)},
  ${JSON.stringify(tool.description)},
  {
${schemaFields}
  },
  async ({ ${argsDestructure} }) => {
    ${callCode}
  }
);`;
  });
  return `\n\n// ---------------------------------------------------------------------------\n// Custom Tools Tambahan\n// ---------------------------------------------------------------------------\n\n${blocks.join('\n\n')}`;
}

function generateEnvExample(config: ProjectConfig): GeneratedFile {
  const lines = [
    '# URL instance ERPNext / Frappe Anda (tanpa trailing slash)',
    `ERPNEXT_URL=${config.erpnextUrlPlaceholder}`,
    '',
    '# Kredensial API Key & Secret dari User > API Access di ERPNext',
    'ERPNEXT_API_KEY=isi_api_key_erpnext_anda',
    'ERPNEXT_API_SECRET=isi_api_secret_erpnext_anda',
    '',
    '# Timeout request HTTP ke REST API Frappe (dalam detik)',
    'ERPNEXT_TIMEOUT=30',
    '',
  ];
  if (config.transport === 'http_sse') {
    lines.push(
      '# Pengaturan Transport Streamable HTTP / SSE',
      `MCP_HOST=127.0.0.1`,
      `MCP_PORT=${config.httpPort}`,
      ''
    );
  }
  return {
    path: '.env.example',
    language: 'env',
    description: 'Template environment variables untuk koneksi REST API Frappe/ERPNext',
    content: lines.join('\n'),
  };
}

function generateClaudeConfig(config: ProjectConfig): GeneratedFile {
  let contentObj: Record<string, unknown>;
  if (config.transport === 'http_sse') {
    contentObj = {
      mcpServers: {
        [config.serverName]: {
          url: `http://127.0.0.1:${config.httpPort}/mcp`,
          transport: 'streamable-http',
          note: 'Pastikan server MCP sedang berjalan sebelum menghubungkan Claude Desktop, Cursor, atau Cline.',
        },
      },
    };
  } else if (config.sdk === 'python') {
    contentObj = {
      mcpServers: {
        [config.serverName]: {
          command: 'python',
          args: ['/ABS/PATH/KE/PROYEK/erpnext_mcp_server.py'],
          env: {
            ERPNEXT_URL: config.erpnextUrlPlaceholder,
            ERPNEXT_API_KEY: 'isi_api_key_erpnext_anda',
            ERPNEXT_API_SECRET: 'isi_api_secret_erpnext_anda',
          },
        },
      },
    };
  } else {
    contentObj = {
      mcpServers: {
        [config.serverName]: {
          command: 'node',
          args: ['/ABS/PATH/KE/PROYEK/dist/index.js'],
          env: {
            ERPNEXT_URL: config.erpnextUrlPlaceholder,
            ERPNEXT_API_KEY: 'isi_api_key_erpnext_anda',
            ERPNEXT_API_SECRET: 'isi_api_secret_erpnext_anda',
          },
        },
      },
    };
  }
  return {
    path: 'claude_desktop_config.json',
    language: 'json',
    description: 'Konfigurasi klien siap pakai untuk Claude Desktop, Cursor, dan Cline',
    content: JSON.stringify(contentObj, null, 2) + '\n',
  };
}

function generateReadme(config: ProjectConfig, customTools: CustomToolSpec[]): GeneratedFile {
  const activeModulesList = Object.entries(config.modules)
    .filter(([, enabled]) => enabled)
    .map(([key]) => {
      const labels: Record<string, string> = {
        sales_crm: 'Sales & CRM (`Customer`, `Sales Order`)',
        inventory: 'Inventory / Stock (`Item`, `Bin`)',
        accounting: 'Accounting / Invoices (`Sales Invoice` Overdue)',
        purchasing: 'Purchasing (`Purchase Order`)',
        custom_doctype: 'Custom DocType (Schema & Draft Universal)',
      };
      return `- ${labels[key] ?? key}`;
    })
    .join('\n');

  const customToolRows =
    customTools.length > 0
      ? customTools
          .map((t) => `| \`${t.name}\` | ${t.httpMethod} \`${t.endpoint}\` | ${t.description} |`)
          .join('\n')
      : '| *(belum ada tool kustom tambahan)* | - | Tambahkan melalui Chatbox Sandbox |';

  const setupSteps =
    config.sdk === 'python'
      ? `### 1. Instalasi Dependensi (Python 3.10+)
\`\`\`bash
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
cp .env.example .env
\`\`\`

### 2. Menjalankan Server
\`\`\`bash
python erpnext_mcp_server.py
\`\`\``
      : `### 1. Instalasi Dependensi (Node.js 20+)
\`\`\`bash
npm install
cp .env.example .env
npm run build
\`\`\`

### 2. Menjalankan Server
\`\`\`bash
npm start
# Atau mode pengembangan:
npm run dev
\`\`\``;

  const transportNote =
    config.transport === 'stdio'
      ? 'Transport aktif: **stdio** (cocok untuk Claude Desktop, Cursor, Cline, maupun agen CLI lokal).'
      : `Transport aktif: **Streamable HTTP / SSE** pada port \`${config.httpPort}\` (endpoint \`http://127.0.0.1:${config.httpPort}/mcp\`).`;

  const content = `# ${config.serverName}

Server Model Context Protocol (MCP) siap pakai untuk menghubungkan asisten AI (Claude Desktop, Cursor, Cline, Ollama, atau llama.cpp) ke REST API **ERPNext / Frappe Framework**.

${transportNote}

## Modul Aktif
${activeModulesList}

## Daftar MCP Tools Bawaan
| Tool | Endpoint ERPNext | Deskripsi |
| --- | --- | --- |
| \`get_doctype_schema\` | GET \`/api/method/frappe.desk.form.load.getdoctype\` | Mengambil daftar field dan tipe data DocType |
| \`list_documents\` | GET \`/api/resource/{doctype}\` | Mengambil daftar dokumen dengan filter & limit |
| \`get_stock_balance\` | GET \`/api/resource/Bin\` | Cek stok aktual, reserved, dan projected |
| \`get_overdue_invoices\` | GET \`/api/resource/Sales Invoice\` | Daftar faktur Overdue & total sisa tagihan |
| \`create_draft_sales_order\` | POST \`/api/resource/Sales Order\` | Membuat draf Sales Order (\`docstatus: 0\`) |
| \`create_draft_document\` | POST \`/api/resource/{doctype}\` | Membuat draf dokumen DocType apa pun (\`docstatus: 0\`) |

## Custom Tools Tambahan
| Tool | Endpoint | Deskripsi |
| --- | --- | --- |
${customToolRows}

## Keamanan & Penanganan Error
- Seluruh permintaan memakai header \`Authorization: token <API_KEY>:<API_SECRET>\` dari environment variables.
- **Anti Auto-Submit**: \`create_draft_sales_order\` dan \`create_draft_document\` selalu memaksa \`docstatus: 0\` (Draft).
- Error HTTP \`401/403\` (izin ditolak), \`404\` (dokumen/DocType tidak ditemukan), dan \`417\` (validasi Frappe gagal) dikembalikan sebagai pesan deskriptif tanpa membocorkan kredensial API.

${setupSteps}

## Integrasi ke Claude Desktop / Cursor / Cline
Salin isi file \`claude_desktop_config.json\` ke file konfigurasi klien MCP Anda dan sesuaikan path absolut serta kredensial ERPNext.

## Koneksi ke LLM Lokal (Ollama / llama.cpp)
Anda juga dapat menjalankan host MCP lokal seperti \`mcphost\` atau jembatan OpenAI-compatible untuk menghubungkan server MCP ini ke model lokal via \`http://localhost:11434/v1\` (Ollama) atau \`http://localhost:8080/v1\` (llama-server).
`;

  return {
    path: 'README.md',
    language: 'markdown',
    description: 'Panduan instalasi, keamanan akuntansi, dan integrasi Claude Desktop / Ollama',
    content,
  };
}

function generatePythonServer(config: ProjectConfig, customTools: CustomToolSpec[]): GeneratedFile {
  const transportRun =
    config.transport === 'stdio'
      ? `if __name__ == "__main__":
    mcp.run(transport="stdio")`
      : `if __name__ == "__main__":
    host = os.getenv("MCP_HOST", "127.0.0.1")
    port = int(os.getenv("MCP_PORT", "${config.httpPort}"))
    mcp.settings.host = host
    mcp.settings.port = port
    mcp.run(transport="streamable-http")`;

  const moduleComments = Object.entries(config.modules)
    .filter(([, v]) => v)
    .map(([k]) => k)
    .join(', ');

  const content = `"""
${config.serverName} — ERPNext / Frappe Framework MCP Server (Python FastMCP)
Transport: ${config.transport === 'stdio' ? 'stdio (Desktop/CLI)' : `Streamable HTTP / SSE (Port ${config.httpPort})`}
Modul aktif: ${moduleComments || 'core'}
"""

from __future__ import annotations

import json
import os
from typing import Any, Optional
from urllib.parse import quote

import httpx
from dotenv import load_dotenv
from mcp.server.fastmcp import FastMCP

load_dotenv()

ERPNEXT_URL = os.getenv("ERPNEXT_URL", "").rstrip("/")
ERPNEXT_API_KEY = os.getenv("ERPNEXT_API_KEY", "")
ERPNEXT_API_SECRET = os.getenv("ERPNEXT_API_SECRET", "")
ERPNEXT_TIMEOUT = float(os.getenv("ERPNEXT_TIMEOUT", "30"))

mcp = FastMCP("${config.serverName}")


def _build_headers() -> dict[str, str]:
    """Bangun header autentikasi standar token Frappe tanpa mengekspos secret ke log."""
    if not ERPNEXT_URL or not ERPNEXT_API_KEY or not ERPNEXT_API_SECRET:
        raise ValueError(
            "Konfigurasi belum lengkap: pastikan ERPNEXT_URL, ERPNEXT_API_KEY, "
            "dan ERPNEXT_API_SECRET tersedia di environment variables atau file .env."
        )
    return {
        "Authorization": f"token {ERPNEXT_API_KEY}:{ERPNEXT_API_SECRET}",
        "Accept": "application/json",
        "Content-Type": "application/json",
    }


def _sanitize_error_text(raw: str) -> str:
    """Pastikan tidak ada kredensial API yang ikut tercetak pada pesan error."""
    cleaned = raw
    for secret in (ERPNEXT_API_KEY, ERPNEXT_API_SECRET):
        if secret and len(secret) > 3:
            cleaned = cleaned.replace(secret, "[REDACTED]")
    return cleaned[:1200]


def _extract_frappe_exception(response: httpx.Response) -> str:
    """Ekstrak pesan validasi Frappe yang ramah dibaca AI dari payload JSON."""
    try:
        payload = response.json()
    except Exception:
        return _sanitize_error_text(response.text)

    if isinstance(payload, dict):
        server_messages = payload.get("_server_messages")
        if server_messages:
            try:
                parsed = json.loads(server_messages)
                msgs = []
                for item in parsed:
                    obj = json.loads(item) if isinstance(item, str) else item
                    if isinstance(obj, dict) and obj.get("message"):
                        msgs.append(str(obj["message"]))
                if msgs:
                    return _sanitize_error_text(" | ".join(msgs))
            except Exception:
                pass
        if payload.get("exception"):
            return _sanitize_error_text(str(payload["exception"]))
        if payload.get("message"):
            return _sanitize_error_text(str(payload["message"]))
    return _sanitize_error_text(response.text)


def _format_error(status_code: int, context: str, detail: str) -> str:
    return json.dumps(
        {
            "isError": True,
            "http_status": status_code,
            "context": context,
            "message": detail,
        },
        ensure_ascii=False,
        indent=2,
    )


async def _frappe_request(
    method: str,
    path: str,
    *,
    params: Optional[dict[str, Any]] = None,
    json_body: Optional[dict[str, Any]] = None,
) -> str:
    try:
        headers = _build_headers()
    except ValueError as err:
        return _format_error(401, "Konfigurasi Autentikasi", str(err))

    url = f"{ERPNEXT_URL}{path}"
    try:
        async with httpx.AsyncClient(timeout=ERPNEXT_TIMEOUT) as client:
            response = await client.request(
                method=method.upper(),
                url=url,
                headers=headers,
                params=params,
                json=json_body,
            )
    except httpx.TimeoutException:
        return _format_error(504, path, f"Koneksi ke ERPNext timeout setelah {ERPNEXT_TIMEOUT} detik.")
    except httpx.RequestError as exc:
        return _format_error(502, path, _sanitize_error_text(f"Gagal menghubungi ERPNext: {exc}"))

    if response.status_code in (401, 403):
        return _format_error(
            response.status_code,
            path,
            "Izin ditolak oleh ERPNext (HTTP 401/403). Periksa API Key/Secret dan Role Permission pengguna API.",
        )
    if response.status_code == 404:
        return _format_error(
            404,
            path,
            "Dokumen atau DocType tidak ditemukan di ERPNext (HTTP 404). Pastikan nama DocType dan filter tepat.",
        )
    if response.status_code == 417:
        frappe_msg = _extract_frappe_exception(response)
        return _format_error(
            417,
            path,
            f"Validasi Frappe gagal (HTTP 417): {frappe_msg}",
        )
    if response.status_code >= 400:
        frappe_msg = _extract_frappe_exception(response)
        return _format_error(
            response.status_code,
            path,
            f"Permintaan gagal dengan status HTTP {response.status_code}: {frappe_msg}",
        )

    try:
        data = response.json()
    except Exception:
        data = {"raw": _sanitize_error_text(response.text)}

    return json.dumps(data, ensure_ascii=False, indent=2)


# ---------------------------------------------------------------------------
# Mandatory ERPNext MCP Tools (6 Core Tools)
# ---------------------------------------------------------------------------


@mcp.tool()
async def get_doctype_schema(doctype: str) -> str:
    """Mengambil daftar field, label, dan tipe data suatu DocType ERPNext via metadata Frappe."""
    encoded_doctype = quote(doctype.strip(), safe="")
    raw = await _frappe_request(
        "GET",
        "/api/method/frappe.desk.form.load.getdoctype",
        params={"doctype": doctype.strip()},
    )
    try:
        payload = json.loads(raw)
        if payload.get("isError"):
            return raw
        docs = payload.get("docs", [])
        if not docs:
            return _frappe_request("GET", f"/api/resource/DocType/{encoded_doctype}")
        meta = docs[0]
        fields = [
            {
                "fieldname": f.get("fieldname"),
                "label": f.get("label"),
                "fieldtype": f.get("fieldtype"),
                "reqd": f.get("reqd", 0),
                "options": f.get("options"),
            }
            for f in meta.get("fields", [])
            if f.get("fieldname")
        ]
        return json.dumps(
            {
                "doctype": meta.get("name", doctype),
                "module": meta.get("module"),
                "is_submittable": meta.get("is_submittable", 0),
                "required_fields": [f["fieldname"] for f in fields if f["reqd"] == 1],
                "fields": fields,
            },
            ensure_ascii=False,
            indent=2,
        )
    except Exception:
        return raw


@mcp.tool()
async def list_documents(
    doctype: str,
    fields: Optional[list[str]] = None,
    filters: Optional[dict[str, Any] | list[Any]] = None,
    limit: int = 20,
) -> str:
    """Mengambil daftar dokumen (Customer, Item, Sales Order, Sales Invoice, Purchase Order, dll.)."""
    safe_limit = max(1, min(int(limit), 100))
    params: dict[str, Any] = {"limit_page_length": safe_limit}
    if fields:
        params["fields"] = json.dumps(fields)
    if filters:
        params["filters"] = json.dumps(filters)
    encoded_doctype = quote(doctype.strip(), safe="")
    return await _frappe_request("GET", f"/api/resource/{encoded_doctype}", params=params)


@mcp.tool()
async def get_stock_balance(item_code: str, warehouse: Optional[str] = None) -> str:
    """Mengecek sisa stok aktual (actual_qty, reserved_qty, projected_qty) dari DocType Bin."""
    filter_list: list[list[str]] = [["item_code", "=", item_code.strip()]]
    if warehouse and warehouse.strip():
        filter_list.append(["warehouse", "=", warehouse.strip()])

    params = {
        "fields": json.dumps(
            [
                "item_code",
                "warehouse",
                "actual_qty",
                "reserved_qty",
                "ordered_qty",
                "projected_qty",
                "valuation_rate",
            ]
        ),
        "filters": json.dumps(filter_list),
        "limit_page_length": 50,
    }
    return await _frappe_request("GET", "/api/resource/Bin", params=params)


@mcp.tool()
async def get_overdue_invoices(limit: int = 20) -> str:
    """Mengambil daftar Sales Invoice berstatus Overdue beserta total sisa tagihan (outstanding_amount)."""
    safe_limit = max(1, min(int(limit), 100))
    params = {
        "fields": json.dumps(
            [
                "name",
                "customer",
                "posting_date",
                "due_date",
                "status",
                "currency",
                "grand_total",
                "outstanding_amount",
            ]
        ),
        "filters": json.dumps([["status", "=", "Overdue"], ["docstatus", "=", 1]]),
        "order_by": "due_date asc",
        "limit_page_length": safe_limit,
    }
    raw = await _frappe_request("GET", "/api/resource/Sales%20Invoice", params=params)
    try:
        payload = json.loads(raw)
        if payload.get("isError"):
            return raw
        rows = payload.get("data", [])
        total_outstanding = sum(float(r.get("outstanding_amount") or 0) for r in rows)
        return json.dumps(
            {
                "count": len(rows),
                "total_outstanding_amount": total_outstanding,
                "invoices": rows,
            },
            ensure_ascii=False,
            indent=2,
        )
    except Exception:
        return raw


@mcp.tool()
async def create_draft_sales_order(
    customer: str,
    transaction_date: str,
    delivery_date: str,
    items: list[dict[str, Any]],
) -> str:
    """Membuat draf Sales Order baru via POST /api/resource/Sales Order (wajib docstatus: 0 / Draft)."""
    if not items:
        return _format_error(417, "Sales Order", "Daftar items tidak boleh kosong.")

    normalized_items = []
    for row in items:
        normalized_items.append(
            {
                "item_code": row["item_code"],
                "qty": row.get("qty", 1),
                "delivery_date": row.get("delivery_date", delivery_date),
                **({"rate": row["rate"]} if "rate" in row and row["rate"] is not None else {}),
            }
        )

    payload: dict[str, Any] = {
        "doctype": "Sales Order",
        "customer": customer.strip(),
        "transaction_date": transaction_date.strip(),
        "delivery_date": delivery_date.strip(),
        "items": normalized_items,
        "docstatus": 0,  # Keamanan akuntansi: wajib Draft, dilarang auto-submit
    }
    return await _frappe_request("POST", "/api/resource/Sales%20Order", json_body=payload)


@mcp.tool()
async def create_draft_document(doctype: str, data: dict[str, Any]) -> str:
    """Membuat draf dokumen untuk DocType apa pun dengan paksaan docstatus: 0 (anti auto-submit)."""
    if not isinstance(data, dict):
        return _format_error(417, doctype, "Parameter 'data' harus berupa objek JSON key-value.")

    safe_payload = dict(data)
    attempted_submit = safe_payload.get("docstatus") == 1
    safe_payload["doctype"] = doctype.strip()
    safe_payload["docstatus"] = 0  # Paksa Draft: melarang auto-submit docstatus: 1

    encoded_doctype = quote(doctype.strip(), safe="")
    raw = await _frappe_request("POST", f"/api/resource/{encoded_doctype}", json_body=safe_payload)
    if attempted_submit:
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict) and not parsed.get("isError"):
                parsed["safety_note"] = "Auto-submit (docstatus: 1) dicegah dan dipaksa ke Draft (docstatus: 0)."
                return json.dumps(parsed, ensure_ascii=False, indent=2)
        except Exception:
            pass
    return raw${buildPythonCustomTools(customTools)}


${transportRun}
`;

  return {
    path: 'erpnext_mcp_server.py',
    language: 'python',
    description: 'Server MCP Python FastMCP dengan 6 tool inti ERPNext dan pengamanan Draft',
    content,
  };
}

function generatePythonRequirements(config: ProjectConfig): GeneratedFile {
  const lines = [
    'mcp[cli]>=1.6.0',
    'httpx>=0.28.1',
    'python-dotenv>=1.0.1',
  ];
  if (config.transport === 'http_sse') {
    lines.push('uvicorn>=0.34.0');
  }
  return {
    path: 'requirements.txt',
    language: 'text',
    description: 'Daftar paket Python untuk menjalankan FastMCP dan httpx async client',
    content: lines.join('\n') + '\n',
  };
}

function generateTsServer(config: ProjectConfig, customTools: CustomToolSpec[]): GeneratedFile {
  const transportImport =
    config.transport === 'stdio'
      ? `import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";`
      : `import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";`;

  const transportBootstrap =
    config.transport === 'stdio'
      ? `async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("${config.serverName} berjalan via stdio.");
}

main().catch((err) => {
  console.error("Gagal menjalankan MCP server:", err);
  process.exit(1);
});`
      : `async function main(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  const port = Number(process.env.MCP_PORT ?? "${config.httpPort}");
  const host = process.env.MCP_HOST ?? "127.0.0.1";

  app.post("/mcp", async (req, res) => {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on("close", () => {
      void transport.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  app.listen(port, host, () => {
    console.error(\`${config.serverName} berjalan di http://\${host}:\${port}/mcp\`);
  });
}

main().catch((err) => {
  console.error("Gagal menjalankan Streamable HTTP MCP server:", err);
  process.exit(1);
});`;

  const content = `/**
 * ${config.serverName} — ERPNext / Frappe Framework MCP Server (TypeScript SDK)
 * Transport: ${config.transport === 'stdio' ? 'stdio (Desktop/CLI)' : `Streamable HTTP / SSE (Port ${config.httpPort})`}
 */

import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
${transportImport}
import { z } from "zod";

const ERPNEXT_URL = (process.env.ERPNEXT_URL ?? "").replace(/\\/+$/, "");
const ERPNEXT_API_KEY = process.env.ERPNEXT_API_KEY ?? "";
const ERPNEXT_API_SECRET = process.env.ERPNEXT_API_SECRET ?? "";
const ERPNEXT_TIMEOUT_MS = Number(process.env.ERPNEXT_TIMEOUT ?? "30") * 1000;

const server = new McpServer({
  name: "${config.serverName}",
  version: "1.0.0",
});

type McpToolResult = {
  isError?: boolean;
  content: Array<{ type: "text"; text: string }>;
};

function sanitizeText(raw: string): string {
  let cleaned = raw;
  for (const secret of [ERPNEXT_API_KEY, ERPNEXT_API_SECRET]) {
    if (secret && secret.length > 3) {
      cleaned = cleaned.split(secret).join("[REDACTED]");
    }
  }
  return cleaned.slice(0, 1200);
}

function errorResult(httpStatus: number, context: string, message: string): McpToolResult {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify(
          { isError: true, http_status: httpStatus, context, message: sanitizeText(message) },
          null,
          2
        ),
      },
    ],
  };
}

function extractFrappeError(bodyText: string): string {
  try {
    const json = JSON.parse(bodyText) as Record<string, unknown>;
    if (typeof json._server_messages === "string") {
      const outer = JSON.parse(json._server_messages) as unknown[];
      const messages = outer
        .map((entry) => {
          const obj = typeof entry === "string" ? (JSON.parse(entry) as Record<string, unknown>) : (entry as Record<string, unknown>);
          return obj?.message ? String(obj.message) : "";
        })
        .filter(Boolean);
      if (messages.length > 0) return sanitizeText(messages.join(" | "));
    }
    if (json.exception) return sanitizeText(String(json.exception));
    if (json.message) return sanitizeText(String(json.message));
  } catch {
    // fallback ke teks mentah tersanitasi
  }
  return sanitizeText(bodyText);
}

async function frappeRequest(
  method: "GET" | "POST",
  path: string,
  options?: { params?: Record<string, string>; body?: Record<string, unknown> }
): Promise<McpToolResult> {
  if (!ERPNEXT_URL || !ERPNEXT_API_KEY || !ERPNEXT_API_SECRET) {
    return errorResult(
      401,
      "Konfigurasi Autentikasi",
      "ERPNEXT_URL, ERPNEXT_API_KEY, dan ERPNEXT_API_SECRET wajib diisi di environment variables."
    );
  }

  const url = new URL(\`\${ERPNEXT_URL}\${path}\`);
  if (options?.params) {
    for (const [key, value] of Object.entries(options.params)) {
      url.searchParams.set(key, value);
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ERPNEXT_TIMEOUT_MS);

  try {
    const response = await fetch(url.toString(), {
      method,
      headers: {
        Authorization: \`token \${ERPNEXT_API_KEY}:\${ERPNEXT_API_SECRET}\`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: method === "POST" && options?.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const rawText = await response.text();

    if (response.status === 401 || response.status === 403) {
      return errorResult(
        response.status,
        path,
        "Izin ditolak oleh ERPNext (HTTP 401/403). Periksa API Key/Secret serta Role Permission user API."
      );
    }
    if (response.status === 404) {
      return errorResult(
        404,
        path,
        "Dokumen atau DocType tidak ditemukan di ERPNext (HTTP 404)."
      );
    }
    if (response.status === 417) {
      return errorResult(
        417,
        path,
        \`Validasi Frappe gagal (HTTP 417): \${extractFrappeError(rawText)}\`
      );
    }
    if (!response.ok) {
      return errorResult(
        response.status,
        path,
        \`Permintaan ERPNext gagal (HTTP \${response.status}): \${extractFrappeError(rawText)}\`
      );
    }

    let formatted = rawText;
    try {
      formatted = JSON.stringify(JSON.parse(rawText), null, 2);
    } catch {
      formatted = sanitizeText(rawText);
    }

    return { content: [{ type: "text", text: formatted }] };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Koneksi ERPNext gagal";
    return errorResult(502, path, \`Gagal menghubungi ERPNext: \${message}\`);
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Mandatory ERPNext MCP Tools (6 Core Tools)
// ---------------------------------------------------------------------------

server.tool(
  "get_doctype_schema",
  "Mengambil daftar field dan tipe data suatu DocType ERPNext via metadata Frappe.",
  {
    doctype: z.string().min(1).describe("Nama DocType ERPNext, contoh: Sales Order"),
  },
  async ({ doctype }) => {
    const res = await frappeRequest("GET", "/api/method/frappe.desk.form.load.getdoctype", {
      params: { doctype: doctype.trim() },
    });
    if (res.isError) return res;
    try {
      const payload = JSON.parse(res.content[0].text) as { docs?: Array<Record<string, unknown>> };
      const meta = payload.docs?.[0];
      if (!meta) return res;
      const fields = Array.isArray(meta.fields)
        ? meta.fields
            .filter((f): f is Record<string, unknown> => typeof f === "object" && f !== null && Boolean(f.fieldname))
            .map((f) => ({
              fieldname: f.fieldname,
              label: f.label,
              fieldtype: f.fieldtype,
              reqd: f.reqd ?? 0,
              options: f.options,
            }))
        : [];
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                doctype: meta.name ?? doctype,
                module: meta.module,
                required_fields: fields.filter((f) => f.reqd === 1).map((f) => f.fieldname),
                fields,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch {
      return res;
    }
  }
);

server.tool(
  "list_documents",
  "Mengambil daftar dokumen ERPNext (Customer, Item, Sales Order, Sales Invoice, Purchase Order, dll.).",
  {
    doctype: z.string().min(1).describe("Nama DocType target"),
    fields: z.array(z.string()).optional().describe("Daftar kolom yang diambil"),
    filters: z.record(z.unknown()).optional().describe("Filter key-value sederhana"),
    limit: z.number().int().min(1).max(100).default(20).describe("Batas jumlah dokumen"),
  },
  async ({ doctype, fields, filters, limit }) => {
    const params: Record<string, string> = { limit_page_length: String(limit) };
    if (fields && fields.length > 0) params.fields = JSON.stringify(fields);
    if (filters && Object.keys(filters).length > 0) params.filters = JSON.stringify(filters);
    return await frappeRequest("GET", \`/api/resource/\${encodeURIComponent(doctype.trim())}\`, { params });
  }
);

server.tool(
  "get_stock_balance",
  "Mengecek sisa stok aktual (actual_qty, reserved_qty, projected_qty) dari DocType Bin.",
  {
    item_code: z.string().min(1).describe("Kode barang ERPNext"),
    warehouse: z.string().optional().describe("Filter nama gudang opsional"),
  },
  async ({ item_code, warehouse }) => {
    const filters: Array<[string, string, string]> = [["item_code", "=", item_code.trim()]];
    if (warehouse && warehouse.trim()) {
      filters.push(["warehouse", "=", warehouse.trim()]);
    }
    return await frappeRequest("GET", "/api/resource/Bin", {
      params: {
        fields: JSON.stringify([
          "item_code",
          "warehouse",
          "actual_qty",
          "reserved_qty",
          "ordered_qty",
          "projected_qty",
          "valuation_rate",
        ]),
        filters: JSON.stringify(filters),
        limit_page_length: "50",
      },
    });
  }
);

server.tool(
  "get_overdue_invoices",
  "Mengambil daftar Sales Invoice berstatus Overdue beserta total sisa tagihan (outstanding_amount).",
  {
    limit: z.number().int().min(1).max(100).default(20).describe("Maksimum faktur overdue"),
  },
  async ({ limit }) => {
    const res = await frappeRequest("GET", "/api/resource/Sales%20Invoice", {
      params: {
        fields: JSON.stringify([
          "name",
          "customer",
          "posting_date",
          "due_date",
          "status",
          "currency",
          "grand_total",
          "outstanding_amount",
        ]),
        filters: JSON.stringify([
          ["status", "=", "Overdue"],
          ["docstatus", "=", 1],
        ]),
        order_by: "due_date asc",
        limit_page_length: String(limit),
      },
    });
    if (res.isError) return res;
    try {
      const parsed = JSON.parse(res.content[0].text) as { data?: Array<Record<string, unknown>> };
      const rows = parsed.data ?? [];
      const totalOutstanding = rows.reduce((sum, row) => sum + Number(row.outstanding_amount ?? 0), 0);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              { count: rows.length, total_outstanding_amount: totalOutstanding, invoices: rows },
              null,
              2
            ),
          },
        ],
      };
    } catch {
      return res;
    }
  }
);

server.tool(
  "create_draft_sales_order",
  "Membuat draf Sales Order baru via POST /api/resource/Sales Order (wajib docstatus: 0 / Draft).",
  {
    customer: z.string().min(1).describe("Nama pelanggan terdaftar di ERPNext"),
    transaction_date: z.string().describe("Tanggal transaksi YYYY-MM-DD"),
    delivery_date: z.string().describe("Tanggal pengiriman YYYY-MM-DD"),
    items: z
      .array(
        z.object({
          item_code: z.string().min(1),
          qty: z.number().positive(),
          rate: z.number().nonnegative().optional(),
        })
      )
      .min(1)
      .describe("Daftar barang pesanan"),
  },
  async ({ customer, transaction_date, delivery_date, items }) => {
    const payload: Record<string, unknown> = {
      doctype: "Sales Order",
      customer: customer.trim(),
      transaction_date: transaction_date.trim(),
      delivery_date: delivery_date.trim(),
      items: items.map((item) => ({ ...item, delivery_date: delivery_date.trim() })),
      docstatus: 0, // Keamanan akuntansi: wajib Draft
    };
    return await frappeRequest("POST", "/api/resource/Sales%20Order", { body: payload });
  }
);

server.tool(
  "create_draft_document",
  "Membuat draf dokumen untuk DocType apa pun dengan paksaan docstatus: 0 (anti auto-submit).",
  {
    doctype: z.string().min(1).describe("Nama DocType target"),
    data: z.record(z.unknown()).describe("Field payload dokumen (docstatus selalu dipaksa ke 0)"),
  },
  async ({ doctype, data }) => {
    const attemptedSubmit = Number(data.docstatus ?? 0) === 1;
    const safePayload: Record<string, unknown> = {
      ...data,
      doctype: doctype.trim(),
      docstatus: 0,
    };
    const res = await frappeRequest("POST", \`/api/resource/\${encodeURIComponent(doctype.trim())}\`, {
      body: safePayload,
    });
    if (attemptedSubmit && !res.isError) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                safety_note: "Auto-submit (docstatus: 1) dicegah dan dipaksa ke Draft (docstatus: 0).",
                result: JSON.parse(res.content[0].text),
              },
              null,
              2
            ),
          },
        ],
      };
    }
    return res;
  }
);${buildTsCustomTools(customTools)}

${transportBootstrap}
`;

  return {
    path: 'src/index.ts',
    language: 'typescript',
    description: 'Server MCP TypeScript SDK dengan validasi Zod dan 6 tool inti ERPNext',
    content,
  };
}

function generateTsPackageJson(config: ProjectConfig): GeneratedFile {
  const deps: Record<string, string> = {
    '@modelcontextprotocol/sdk': '^1.11.0',
    dotenv: '^16.4.7',
    zod: '^3.24.2',
  };
  const devDeps: Record<string, string> = {
    '@types/node': '^22.10.0',
    tsx: '^4.19.3',
    typescript: '^5.7.3',
  };
  if (config.transport === 'http_sse') {
    deps.express = '^4.21.2';
    devDeps['@types/express'] = '^4.17.21';
  }
  const pkg = {
    name: config.serverName,
    version: '1.0.0',
    private: true,
    type: 'module',
    bin: {
      [config.serverName]: './dist/index.js',
    },
    scripts: {
      dev: 'tsx src/index.ts',
      build: 'tsc',
      start: 'node dist/index.js',
    },
    dependencies: deps,
    devDependencies: devDeps,
  };
  return {
    path: 'package.json',
    language: 'json',
    description: 'Manifest paket Node.js untuk server MCP TypeScript',
    content: JSON.stringify(pkg, null, 2) + '\n',
  };
}

function generateTsConfig(): GeneratedFile {
  const cfg = {
    compilerOptions: {
      target: 'ES2022',
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      outDir: './dist',
      rootDir: './src',
      strict: true,
      esModuleInterop: true,
      skipLibCheck: true,
      forceConsistentCasingInFileNames: true,
    },
    include: ['src/**/*'],
  };
  return {
    path: 'tsconfig.json',
    language: 'json',
    description: 'Konfigurasi compiler TypeScript untuk target Node.js ESM',
    content: JSON.stringify(cfg, null, 2) + '\n',
  };
}

export function generateProjectFiles(
  config: ProjectConfig,
  customTools: CustomToolSpec[] = []
): GeneratedFile[] {
  const stamp = new Date().toISOString();
  const files: GeneratedFile[] =
    config.sdk === 'python'
      ? [
          generatePythonServer(config, customTools),
          generatePythonRequirements(config),
          generateEnvExample(config),
          generateClaudeConfig(config),
          generateReadme(config, customTools),
        ]
      : [
          generateTsServer(config, customTools),
          generateTsPackageJson(config),
          generateTsConfig(),
          generateEnvExample(config),
          generateClaudeConfig(config),
          generateReadme(config, customTools),
        ];

  return files.map((file) => ({ ...file, updatedAt: stamp }));
}
