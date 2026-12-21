export type SdkLanguage = 'python' | 'typescript';
export type TransportMode = 'stdio' | 'http_sse';
export type LlmProvider = 'gemini' | 'local';

export type ModuleKey =
  | 'sales_crm'
  | 'inventory'
  | 'accounting'
  | 'purchasing'
  | 'custom_doctype';

export interface ActiveModules {
  sales_crm: boolean;
  inventory: boolean;
  accounting: boolean;
  purchasing: boolean;
  custom_doctype: boolean;
}

export interface ProjectConfig {
  serverName: string;
  sdk: SdkLanguage;
  transport: TransportMode;
  httpPort: number;
  modules: ActiveModules;
  erpnextUrlPlaceholder: string;
}

export interface LocalLlmConfig {
  provider: LlmProvider;
  baseUrl: string;
  model: string;
  optionalBearerToken: string;
}

export interface GeneratedFile {
  path: string;
  language: 'python' | 'typescript' | 'json' | 'markdown' | 'env' | 'text';
  content: string;
  description: string;
  updatedAt?: string;
}

export interface ToolParamSpec {
  name: string;
  type: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array';
  description: string;
  required: boolean;
}

export interface CustomToolSpec {
  name: string;
  description: string;
  module: string;
  httpMethod: 'GET' | 'POST';
  endpoint: string;
  parameters: ToolParamSpec[];
  forceDraftDocstatus?: boolean;
  pythonCode?: string;
  typescriptCode?: string;
}

export interface ToolCallTrace {
  id: string;
  toolName: string;
  endpoint: string;
  method: 'GET' | 'POST';
  arguments: Record<string, unknown>;
  response: unknown;
  isError: boolean;
  statusCode: number;
  timestamp: string;
}

export interface CodeUpdateSummary {
  action: 'generated' | 'modified' | 'added_tool';
  summary: string;
  changedFiles: string[];
  addedTools: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  intent?: 'sandbox' | 'code_edit' | 'general';
  providerLabel?: string;
  toolTraces?: ToolCallTrace[];
  codeUpdate?: CodeUpdateSummary;
  isError?: boolean;
}

export interface SandboxState {
  salesOrders: Array<{
    name: string;
    customer: string;
    transaction_date: string;
    delivery_date: string;
    docstatus: number;
    status: string;
    currency: string;
    grand_total: number;
    items: Array<{
      item_code: string;
      item_name: string;
      qty: number;
      rate: number;
      amount: number;
    }>;
  }>;
  customDocuments: Array<{
    name: string;
    doctype: string;
    docstatus: number;
    status: string;
    data: Record<string, unknown>;
    creation: string;
  }>;
}
