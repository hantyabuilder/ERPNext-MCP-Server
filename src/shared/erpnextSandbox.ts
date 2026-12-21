import type { SandboxState, ToolCallTrace } from './types.ts';

export interface DocTypeField {
  fieldname: string;
  label: string;
  fieldtype: string;
  reqd: 0 | 1;
  options?: string;
  description?: string;
}

export const MOCK_DOCTYPES: Record<string, DocTypeField[]> = {
  Customer: [
    { fieldname: 'name', label: 'ID Pelanggan', fieldtype: 'Data', reqd: 1 },
    { fieldname: 'customer_name', label: 'Nama Pelanggan', fieldtype: 'Data', reqd: 1 },
    { fieldname: 'customer_type', label: 'Tipe', fieldtype: 'Select', reqd: 1, options: 'Company\nIndividual' },
    { fieldname: 'customer_group', label: 'Grup Pelanggan', fieldtype: 'Link', reqd: 0, options: 'Customer Group' },
    { fieldname: 'territory', label: 'Wilayah', fieldtype: 'Link', reqd: 0, options: 'Territory' },
    { fieldname: 'tax_id', label: 'NPWP', fieldtype: 'Data', reqd: 0 },
  ],
  Item: [
    { fieldname: 'item_code', label: 'Kode Barang', fieldtype: 'Data', reqd: 1 },
    { fieldname: 'item_name', label: 'Nama Barang', fieldtype: 'Data', reqd: 1 },
    { fieldname: 'item_group', label: 'Grup Barang', fieldtype: 'Link', reqd: 1, options: 'Item Group' },
    { fieldname: 'stock_uom', label: 'Satuan Stok', fieldtype: 'Link', reqd: 1, options: 'UOM' },
    { fieldname: 'standard_rate', label: 'Harga Standar (IDR)', fieldtype: 'Currency', reqd: 0 },
    { fieldname: 'is_stock_item', label: 'Kelola Stok', fieldtype: 'Check', reqd: 0 },
  ],
  Bin: [
    { fieldname: 'item_code', label: 'Kode Barang', fieldtype: 'Link', reqd: 1, options: 'Item' },
    { fieldname: 'warehouse', label: 'Gudang', fieldtype: 'Link', reqd: 1, options: 'Warehouse' },
    { fieldname: 'actual_qty', label: 'Stok Aktual', fieldtype: 'Float', reqd: 0 },
    { fieldname: 'reserved_qty', label: 'Stok Dipesan', fieldtype: 'Float', reqd: 0 },
    { fieldname: 'ordered_qty', label: 'Stok Dalam Pesanan Beli', fieldtype: 'Float', reqd: 0 },
    { fieldname: 'projected_qty', label: 'Proyeksi Stok', fieldtype: 'Float', reqd: 0 },
    { fieldname: 'valuation_rate', label: 'HPP / Valuation Rate', fieldtype: 'Currency', reqd: 0 },
  ],
  'Sales Order': [
    { fieldname: 'name', label: 'No. Dokumen', fieldtype: 'Data', reqd: 0 },
    { fieldname: 'customer', label: 'Pelanggan', fieldtype: 'Link', reqd: 1, options: 'Customer' },
    { fieldname: 'transaction_date', label: 'Tanggal Transaksi', fieldtype: 'Date', reqd: 1 },
    { fieldname: 'delivery_date', label: 'Tanggal Pengiriman', fieldtype: 'Date', reqd: 1 },
    { fieldname: 'docstatus', label: 'Status Dokumen (0=Draft)', fieldtype: 'Int', reqd: 1 },
    { fieldname: 'items', label: 'Daftar Barang', fieldtype: 'Table', reqd: 1, options: 'Sales Order Item' },
    { fieldname: 'grand_total', label: 'Total Nilai', fieldtype: 'Currency', reqd: 0 },
  ],
  'Sales Invoice': [
    { fieldname: 'name', label: 'No. Faktur', fieldtype: 'Data', reqd: 0 },
    { fieldname: 'customer', label: 'Pelanggan', fieldtype: 'Link', reqd: 1, options: 'Customer' },
    { fieldname: 'posting_date', label: 'Tanggal Posting', fieldtype: 'Date', reqd: 1 },
    { fieldname: 'due_date', label: 'Jatuh Tempo', fieldtype: 'Date', reqd: 1 },
    { fieldname: 'status', label: 'Status', fieldtype: 'Select', reqd: 0, options: 'Draft\nUnpaid\nOverdue\nPaid' },
    { fieldname: 'grand_total', label: 'Total Faktur', fieldtype: 'Currency', reqd: 0 },
    { fieldname: 'outstanding_amount', label: 'Sisa Tagihan', fieldtype: 'Currency', reqd: 0 },
  ],
  'Purchase Order': [
    { fieldname: 'name', label: 'No. PO', fieldtype: 'Data', reqd: 0 },
    { fieldname: 'supplier', label: 'Pemasok', fieldtype: 'Link', reqd: 1, options: 'Supplier' },
    { fieldname: 'transaction_date', label: 'Tanggal PO', fieldtype: 'Date', reqd: 1 },
    { fieldname: 'schedule_date', label: 'Estimasi Terima', fieldtype: 'Date', reqd: 1 },
    { fieldname: 'status', label: 'Status', fieldtype: 'Select', reqd: 0 },
    { fieldname: 'grand_total', label: 'Total Nilai', fieldtype: 'Currency', reqd: 0 },
  ],
};

export const MOCK_CUSTOMERS = [
  {
    name: 'PT Nusantara Mandiri',
    customer_name: 'PT Nusantara Mandiri',
    customer_type: 'Company',
    customer_group: 'Commercial',
    territory: 'Jakarta',
    tax_id: '01.234.567.8-012.000',
  },
  {
    name: 'CV Sinar Abadi Teknik',
    customer_name: 'CV Sinar Abadi Teknik',
    customer_type: 'Company',
    customer_group: 'Distributor',
    territory: 'Surabaya',
    tax_id: '02.876.543.2-605.000',
  },
  {
    name: 'PT Karya Digital Indonesia',
    customer_name: 'PT Karya Digital Indonesia',
    customer_type: 'Company',
    customer_group: 'Enterprise',
    territory: 'Bandung',
    tax_id: '03.112.998.4-421.000',
  },
  {
    name: 'UD Maju Jaya Sentosa',
    customer_name: 'UD Maju Jaya Sentosa',
    customer_type: 'Company',
    customer_group: 'Retail',
    territory: 'Semarang',
    tax_id: '04.554.321.0-502.000',
  },
];

export const MOCK_ITEMS = [
  {
    item_code: 'ITEM-001',
    item_name: 'Industrial Servo Drive 2.2kW',
    item_group: 'Automation',
    stock_uom: 'Unit',
    standard_rate: 8450000,
    is_stock_item: 1,
  },
  {
    item_code: 'ITEM-002',
    item_name: 'PLC Controller Modular 32-IO',
    item_group: 'Automation',
    stock_uom: 'Unit',
    standard_rate: 12900000,
    is_stock_item: 1,
  },
  {
    item_code: 'ITEM-003',
    item_name: 'Panel Enclosure Stainless IP65',
    item_group: 'Hardware',
    stock_uom: 'Set',
    standard_rate: 3750000,
    is_stock_item: 1,
  },
  {
    item_code: 'ITEM-004',
    item_name: 'Kabel Sensor Shielded 4-Core (100m)',
    item_group: 'Consumables',
    stock_uom: 'Roll',
    standard_rate: 1650000,
    is_stock_item: 1,
  },
];

export const MOCK_BINS = [
  {
    item_code: 'ITEM-001',
    item_name: 'Industrial Servo Drive 2.2kW',
    warehouse: 'Gudang Utama - JKT',
    actual_qty: 42,
    reserved_qty: 8,
    ordered_qty: 15,
    projected_qty: 49,
    valuation_rate: 6900000,
  },
  {
    item_code: 'ITEM-001',
    item_name: 'Industrial Servo Drive 2.2kW',
    warehouse: 'Gudang Cabang - SBY',
    actual_qty: 14,
    reserved_qty: 2,
    ordered_qty: 0,
    projected_qty: 12,
    valuation_rate: 6900000,
  },
  {
    item_code: 'ITEM-002',
    item_name: 'PLC Controller Modular 32-IO',
    warehouse: 'Gudang Utama - JKT',
    actual_qty: 19,
    reserved_qty: 5,
    ordered_qty: 10,
    projected_qty: 24,
    valuation_rate: 10200000,
  },
  {
    item_code: 'ITEM-003',
    item_name: 'Panel Enclosure Stainless IP65',
    warehouse: 'Gudang Utama - JKT',
    actual_qty: 31,
    reserved_qty: 4,
    ordered_qty: 0,
    projected_qty: 27,
    valuation_rate: 2850000,
  },
  {
    item_code: 'ITEM-004',
    item_name: 'Kabel Sensor Shielded 4-Core (100m)',
    warehouse: 'Gudang Utama - JKT',
    actual_qty: 68,
    reserved_qty: 12,
    ordered_qty: 20,
    projected_qty: 76,
    valuation_rate: 1200000,
  },
];

export const MOCK_SALES_INVOICES = [
  {
    name: 'ACC-SINV-2026-0142',
    customer: 'PT Nusantara Mandiri',
    posting_date: '2026-10-18',
    due_date: '2026-11-17',
    status: 'Overdue',
    currency: 'IDR',
    grand_total: 42250000,
    outstanding_amount: 42250000,
    days_overdue: 33,
  },
  {
    name: 'ACC-SINV-2026-0158',
    customer: 'CV Sinar Abadi Teknik',
    posting_date: '2026-10-29',
    due_date: '2026-11-28',
    status: 'Overdue',
    currency: 'IDR',
    grand_total: 64500000,
    outstanding_amount: 29500000,
    days_overdue: 22,
  },
  {
    name: 'ACC-SINV-2026-0171',
    customer: 'UD Maju Jaya Sentosa',
    posting_date: '2026-11-05',
    due_date: '2026-12-05',
    status: 'Overdue',
    currency: 'IDR',
    grand_total: 18750000,
    outstanding_amount: 18750000,
    days_overdue: 15,
  },
  {
    name: 'ACC-SINV-2026-0189',
    customer: 'PT Karya Digital Indonesia',
    posting_date: '2026-12-01',
    due_date: '2026-12-31',
    status: 'Unpaid',
    currency: 'IDR',
    grand_total: 51600000,
    outstanding_amount: 51600000,
    days_overdue: 0,
  },
];

export const MOCK_PURCHASE_ORDERS = [
  {
    name: 'PUR-ORD-2026-0088',
    supplier: 'PT Elektro Komponen Nusantara',
    transaction_date: '2026-12-04',
    schedule_date: '2026-12-26',
    status: 'To Receive and Bill',
    currency: 'IDR',
    grand_total: 103500000,
  },
  {
    name: 'PUR-ORD-2026-0091',
    supplier: 'CV Baja Presisi Jaya',
    transaction_date: '2026-12-10',
    schedule_date: '2026-12-29',
    status: 'To Receive',
    currency: 'IDR',
    grand_total: 28500000,
  },
];

export function createInitialSandboxState(): SandboxState {
  return {
    salesOrders: [
      {
        name: 'SAL-ORD-2026-0311',
        customer: 'PT Karya Digital Indonesia',
        transaction_date: '2026-12-14',
        delivery_date: '2026-12-28',
        docstatus: 1,
        status: 'To Deliver and Bill',
        currency: 'IDR',
        grand_total: 25800000,
        items: [
          {
            item_code: 'ITEM-002',
            item_name: 'PLC Controller Modular 32-IO',
            qty: 2,
            rate: 12900000,
            amount: 25800000,
          },
        ],
      },
    ],
    customDocuments: [],
  };
}

export const MCP_SANDBOX_TOOLS = [
  {
    type: 'function' as const,
    name: 'get_doctype_schema',
    description:
      'Mengambil daftar field, tipe data, dan kewajiban kolom (reqd) dari DocType ERPNext via /api/method/frappe.desk.form.load.getdoctype.',
    parameters: {
      type: 'object',
      properties: {
        doctype: {
          type: 'string',
          description:
            'Nama DocType ERPNext (contoh: Customer, Item, Sales Order, Sales Invoice, Purchase Order, Bin).',
        },
      },
      required: ['doctype'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_documents',
    description:
      'Mengambil daftar dokumen ERPNext melalui GET /api/resource/{doctype} dengan filter dan batas jumlah.',
    parameters: {
      type: 'object',
      properties: {
        doctype: {
          type: 'string',
          description:
            'Nama DocType (Customer, Item, Sales Order, Sales Invoice, Purchase Order, Bin).',
        },
        fields: {
          type: 'array',
          items: { type: 'string' },
          description: 'Daftar field yang ingin ditampilkan.',
        },
        filters: {
          type: 'object',
          description: 'Filter key-value sederhana untuk menyaring dokumen.',
          properties: {
            customer: { type: 'string' },
            status: { type: 'string' },
            item_code: { type: 'string' },
            territory: { type: 'string' },
            warehouse: { type: 'string' },
          },
        },
        limit: {
          type: 'integer',
          description: 'Maksimum dokumen yang diambil (default 10).',
        },
      },
      required: ['doctype'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_stock_balance',
    description:
      'Mengecek saldo stok aktual (actual_qty, reserved_qty, projected_qty) dari DocType Bin.',
    parameters: {
      type: 'object',
      properties: {
        item_code: {
          type: 'string',
          description: 'Kode barang ERPNext, contoh: ITEM-001.',
        },
        warehouse: {
          type: 'string',
          description: 'Filter nama gudang (opsional), contoh: Gudang Utama - JKT.',
        },
      },
      required: ['item_code'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_overdue_invoices',
    description:
      'Mengambil daftar Sales Invoice berstatus Overdue beserta total sisa tagihan (outstanding_amount).',
    parameters: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          description: 'Maksimum faktur overdue yang ditampilkan (default 10).',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'create_draft_sales_order',
    description:
      'Membuat draf Sales Order baru via POST /api/resource/Sales Order. Server otomatis memaksa docstatus: 0 (Draft).',
    parameters: {
      type: 'object',
      properties: {
        customer: {
          type: 'string',
          description: 'Nama pelanggan terdaftar (contoh: PT Nusantara Mandiri).',
        },
        transaction_date: {
          type: 'string',
          description: 'Tanggal transaksi YYYY-MM-DD.',
        },
        delivery_date: {
          type: 'string',
          description: 'Tanggal pengiriman YYYY-MM-DD.',
        },
        items: {
          type: 'array',
          description: 'Daftar barang pesanan.',
          items: {
            type: 'object',
            properties: {
              item_code: { type: 'string', description: 'Kode barang, contoh ITEM-001.' },
              qty: { type: 'number', description: 'Jumlah pesanan.' },
              rate: { type: 'number', description: 'Harga satuan opsional (IDR).' },
            },
            required: ['item_code', 'qty'],
          },
        },
      },
      required: ['customer', 'items'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_draft_document',
    description:
      'Membuat draf dokumen untuk DocType ERPNext apa pun dengan paksaan docstatus: 0 (melarang auto-submit docstatus: 1).',
    parameters: {
      type: 'object',
      properties: {
        doctype: {
          type: 'string',
          description: 'Nama DocType target.',
        },
        data: {
          type: 'object',
          description: 'Payload field dokumen (docstatus akan selalu dipaksa ke 0).',
          properties: {
            docstatus: { type: 'integer' },
            subject: { type: 'string' },
            title: { type: 'string' },
            customer: { type: 'string' },
            supplier: { type: 'string' },
            notes: { type: 'string' },
          },
        },
      },
      required: ['doctype', 'data'],
    },
  },
];

function nowIso(): string {
  return new Date().toISOString();
}

function makeTraceId(): string {
  return `tr_${Math.random().toString(36).slice(2, 9)}`;
}

function pickFields<T extends Record<string, unknown>>(row: T, fields?: string[]): Record<string, unknown> {
  if (!fields || fields.length === 0) return { ...row };
  const result: Record<string, unknown> = {};
  for (const field of fields) {
    if (field in row) {
      result[field] = row[field];
    }
  }
  return Object.keys(result).length > 0 ? result : { ...row };
}

export function executeSandboxTool(
  toolName: string,
  rawArgs: Record<string, unknown>,
  state: SandboxState
): { trace: ToolCallTrace; nextState: SandboxState } {
  const args = rawArgs ?? {};
  const nextState: SandboxState = {
    salesOrders: [...state.salesOrders],
    customDocuments: [...state.customDocuments],
  };

  if (toolName === 'get_doctype_schema') {
    const doctype = String(args.doctype ?? '').trim();
    const matchKey = Object.keys(MOCK_DOCTYPES).find(
      (k) => k.toLowerCase() === doctype.toLowerCase()
    );
    if (!matchKey) {
      return {
        nextState,
        trace: {
          id: makeTraceId(),
          toolName,
          method: 'GET',
          endpoint: `/api/method/frappe.desk.form.load.getdoctype?doctype=${encodeURIComponent(doctype)}`,
          arguments: args,
          statusCode: 404,
          isError: true,
          timestamp: nowIso(),
          response: {
            isError: true,
            http_status: 404,
            message: `DocType '${doctype}' tidak ditemukan di ERPNext sandbox. DocType tersedia: ${Object.keys(MOCK_DOCTYPES).join(', ')}.`,
          },
        },
      };
    }
    return {
      nextState,
      trace: {
        id: makeTraceId(),
        toolName,
        method: 'GET',
        endpoint: `/api/method/frappe.desk.form.load.getdoctype?doctype=${encodeURIComponent(matchKey)}`,
        arguments: args,
        statusCode: 200,
        isError: false,
        timestamp: nowIso(),
        response: {
          doctype: matchKey,
          module: matchKey === 'Bin' ? 'Stock' : matchKey === 'Sales Invoice' ? 'Accounts' : matchKey === 'Purchase Order' ? 'Buying' : 'Selling',
          fields: MOCK_DOCTYPES[matchKey],
          required_fields: MOCK_DOCTYPES[matchKey].filter((f) => f.reqd === 1).map((f) => f.fieldname),
        },
      },
    };
  }

  if (toolName === 'list_documents') {
    const doctype = String(args.doctype ?? '').trim();
    const limit = Math.min(Math.max(Number(args.limit ?? 10) || 10, 1), 50);
    const fields = Array.isArray(args.fields) ? args.fields.map(String) : undefined;
    const filters =
      args.filters && typeof args.filters === 'object' && !Array.isArray(args.filters)
        ? (args.filters as Record<string, unknown>)
        : {};

    let dataset: Array<Record<string, unknown>> | null = null;
    const normalized = doctype.toLowerCase();
    if (normalized === 'customer') dataset = MOCK_CUSTOMERS;
    else if (normalized === 'item') dataset = MOCK_ITEMS;
    else if (normalized === 'bin') dataset = MOCK_BINS;
    else if (normalized === 'sales invoice') dataset = MOCK_SALES_INVOICES;
    else if (normalized === 'sales order') dataset = nextState.salesOrders;
    else if (normalized === 'purchase order') dataset = MOCK_PURCHASE_ORDERS;

    if (!dataset) {
      return {
        nextState,
        trace: {
          id: makeTraceId(),
          toolName,
          method: 'GET',
          endpoint: `/api/resource/${encodeURIComponent(doctype)}`,
          arguments: args,
          statusCode: 404,
          isError: true,
          timestamp: nowIso(),
          response: {
            isError: true,
            http_status: 404,
            message: `Resource '${doctype}' tidak ditemukan (HTTP 404). Coba Customer, Item, Bin, Sales Order, Sales Invoice, atau Purchase Order.`,
          },
        },
      };
    }

    const filtered = dataset.filter((row) =>
      Object.entries(filters).every(([key, val]) => {
        if (val === undefined || val === null || val === '') return true;
        const rowVal = String(row[key] ?? '').toLowerCase();
        return rowVal.includes(String(val).toLowerCase());
      })
    );

    const rows = filtered.slice(0, limit).map((row) => pickFields(row, fields));
    return {
      nextState,
      trace: {
        id: makeTraceId(),
        toolName,
        method: 'GET',
        endpoint: `/api/resource/${encodeURIComponent(doctype)}?limit_page_length=${limit}`,
        arguments: args,
        statusCode: 200,
        isError: false,
        timestamp: nowIso(),
        response: {
          doctype,
          count: rows.length,
          data: rows,
        },
      },
    };
  }

  if (toolName === 'get_stock_balance') {
    const itemCode = String(args.item_code ?? '').trim().toUpperCase();
    const warehouseFilter = String(args.warehouse ?? '').trim().toLowerCase();

    const matches = MOCK_BINS.filter((b) => {
      const codeMatch = b.item_code.toUpperCase() === itemCode || b.item_name.toLowerCase().includes(itemCode.toLowerCase());
      const whMatch = !warehouseFilter || b.warehouse.toLowerCase().includes(warehouseFilter);
      return codeMatch && whMatch;
    });

    if (matches.length === 0) {
      return {
        nextState,
        trace: {
          id: makeTraceId(),
          toolName,
          method: 'GET',
          endpoint: `/api/resource/Bin?filters=[["item_code","=","${itemCode}"]]`,
          arguments: args,
          statusCode: 404,
          isError: true,
          timestamp: nowIso(),
          response: {
            isError: true,
            http_status: 404,
            message: `Saldo stok untuk '${itemCode}' tidak ditemukan di DocType Bin. Barang tersedia: ITEM-001 s/d ITEM-004.`,
          },
        },
      };
    }

    const totalActual = matches.reduce((s, r) => s + r.actual_qty, 0);
    const totalReserved = matches.reduce((s, r) => s + r.reserved_qty, 0);
    const totalProjected = matches.reduce((s, r) => s + r.projected_qty, 0);

    return {
      nextState,
      trace: {
        id: makeTraceId(),
        toolName,
        method: 'GET',
        endpoint: `/api/resource/Bin?filters=[["item_code","=","${itemCode}"]]`,
        arguments: args,
        statusCode: 200,
        isError: false,
        timestamp: nowIso(),
        response: {
          item_code: matches[0].item_code,
          item_name: matches[0].item_name,
          summary: {
            total_actual_qty: totalActual,
            total_reserved_qty: totalReserved,
            total_projected_qty: totalProjected,
          },
          warehouses: matches.map((m) => ({
            warehouse: m.warehouse,
            actual_qty: m.actual_qty,
            reserved_qty: m.reserved_qty,
            ordered_qty: m.ordered_qty,
            projected_qty: m.projected_qty,
          })),
        },
      },
    };
  }

  if (toolName === 'get_overdue_invoices') {
    const limit = Math.min(Math.max(Number(args.limit ?? 10) || 10, 1), 50);
    const overdue = MOCK_SALES_INVOICES.filter((inv) => inv.status === 'Overdue').slice(0, limit);
    const totalOutstanding = overdue.reduce((acc, inv) => acc + inv.outstanding_amount, 0);

    return {
      nextState,
      trace: {
        id: makeTraceId(),
        toolName,
        method: 'GET',
        endpoint: `/api/resource/Sales%20Invoice?filters=[["status","=","Overdue"]]&limit_page_length=${limit}`,
        arguments: args,
        statusCode: 200,
        isError: false,
        timestamp: nowIso(),
        response: {
          status_filter: 'Overdue',
          count: overdue.length,
          currency: 'IDR',
          total_outstanding_amount: totalOutstanding,
          invoices: overdue,
        },
      },
    };
  }

  if (toolName === 'create_draft_sales_order') {
    const rawCustomer = String(args.customer ?? '').trim();
    const matchedCustomer = MOCK_CUSTOMERS.find(
      (c) =>
        c.name.toLowerCase() === rawCustomer.toLowerCase() ||
        c.customer_name.toLowerCase().includes(rawCustomer.toLowerCase())
    );
    const customerName = matchedCustomer ? matchedCustomer.name : rawCustomer;

    if (!customerName) {
      return {
        nextState,
        trace: {
          id: makeTraceId(),
          toolName,
          method: 'POST',
          endpoint: '/api/resource/Sales Order',
          arguments: args,
          statusCode: 417,
          isError: true,
          timestamp: nowIso(),
          response: {
            isError: true,
            http_status: 417,
            message: 'Validasi Frappe gagal (HTTP 417): Field wajib `customer` belum diisi.',
          },
        },
      };
    }

    const rawItems = Array.isArray(args.items) ? args.items : [];
    if (rawItems.length === 0) {
      return {
        nextState,
        trace: {
          id: makeTraceId(),
          toolName,
          method: 'POST',
          endpoint: '/api/resource/Sales Order',
          arguments: args,
          statusCode: 417,
          isError: true,
          timestamp: nowIso(),
          response: {
            isError: true,
            http_status: 417,
            message: 'Validasi Frappe gagal (HTTP 417): Tabel `items` minimal harus berisi 1 baris barang.',
          },
        },
      };
    }

    const resolvedItems = rawItems.map((entry) => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      const code = String(obj.item_code ?? 'ITEM-001').toUpperCase();
      const catalog = MOCK_ITEMS.find((i) => i.item_code === code);
      const qty = Math.max(Number(obj.qty ?? 1) || 1, 1);
      const rate = Number(obj.rate ?? catalog?.standard_rate ?? 0) || 0;
      return {
        item_code: code,
        item_name: catalog?.item_name ?? code,
        qty,
        rate,
        amount: qty * rate,
      };
    });

    const transactionDate = String(args.transaction_date ?? '2026-12-20');
    const deliveryDate = String(args.delivery_date ?? '2026-12-27');
    const grandTotal = resolvedItems.reduce((sum, item) => sum + item.amount, 0);
    const seq = 312 + nextState.salesOrders.length;
    const docName = `SAL-ORD-2026-0${seq}`;

    const newOrder = {
      name: docName,
      customer: customerName,
      transaction_date: transactionDate,
      delivery_date: deliveryDate,
      docstatus: 0,
      status: 'Draft',
      currency: 'IDR',
      grand_total: grandTotal,
      items: resolvedItems,
    };

    nextState.salesOrders = [newOrder, ...nextState.salesOrders];

    return {
      nextState,
      trace: {
        id: makeTraceId(),
        toolName,
        method: 'POST',
        endpoint: '/api/resource/Sales Order',
        arguments: {
          ...args,
          docstatus: 0,
        },
        statusCode: 200,
        isError: false,
        timestamp: nowIso(),
        response: {
          message: 'Draf Sales Order berhasil dibuat dengan pengamanan docstatus: 0 (Draft).',
          safety_guard: 'docstatus dipaksa ke 0; submit akuntansi tetap memerlukan persetujuan manusia di ERPNext.',
          data: newOrder,
        },
      },
    };
  }

  if (toolName === 'create_draft_document') {
    const doctype = String(args.doctype ?? '').trim();
    const rawData =
      args.data && typeof args.data === 'object' && !Array.isArray(args.data)
        ? (args.data as Record<string, unknown>)
        : {};

    if (!doctype) {
      return {
        nextState,
        trace: {
          id: makeTraceId(),
          toolName,
          method: 'POST',
          endpoint: '/api/resource/',
          arguments: args,
          statusCode: 417,
          isError: true,
          timestamp: nowIso(),
          response: {
            isError: true,
            http_status: 417,
            message: 'Validasi Frappe gagal (HTTP 417): Nama `doctype` wajib disertakan.',
          },
        },
      };
    }

    const attemptedSubmit = Number(rawData.docstatus ?? 0) === 1;
    const safeData: Record<string, unknown> = {
      ...rawData,
      docstatus: 0,
    };
    const docName = `${doctype.toUpperCase().replace(/\s+/g, '-').slice(0, 8)}-DRAFT-${String(nextState.customDocuments.length + 1).padStart(4, '0')}`;

    const doc = {
      name: docName,
      doctype,
      docstatus: 0,
      status: 'Draft',
      data: safeData,
      creation: nowIso(),
    };

    nextState.customDocuments = [doc, ...nextState.customDocuments];

    return {
      nextState,
      trace: {
        id: makeTraceId(),
        toolName,
        method: 'POST',
        endpoint: `/api/resource/${encodeURIComponent(doctype)}`,
        arguments: {
          doctype,
          data: safeData,
        },
        statusCode: 200,
        isError: false,
        timestamp: nowIso(),
        response: {
          message: attemptedSubmit
            ? `Permintaan auto-submit (docstatus: 1) dicegah. Dokumen ${doctype} disimpan sebagai Draft (docstatus: 0).`
            : `Draf ${doctype} berhasil dibuat dengan docstatus: 0.`,
          safety_override_triggered: attemptedSubmit,
          data: doc,
        },
      },
    };
  }

  return {
    nextState,
    trace: {
      id: makeTraceId(),
      toolName,
      method: 'GET',
      endpoint: `/api/method/custom.${toolName}`,
      arguments: args,
      statusCode: 200,
      isError: false,
      timestamp: nowIso(),
      response: {
        simulated: true,
        message: `Tool kustom '${toolName}' berhasil disimulasikan di sandbox lokal dengan argumen yang diterima.`,
        received_arguments: args,
        note: 'Pada server ERPNext produksi, tool ini memanggil endpoint yang sudah dihasilkan di file kode sebelah kanan.',
      },
    },
  };
}
