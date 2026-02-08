// ── Status lifecycle ──────────────────────────────────────────────
export type RequestStatus = 'queued' | 'assigned' | 'completed' | 'failed' | 'timeout' | 'cancelled';

export type RequestPriority = 'low' | 'normal' | 'high' | 'urgent';

export type RequestType =
  | 'captcha'
  | 'signup'
  | 'verification'
  | 'login'
  | 'form_fill'
  | 'custom';

// ── Database row types ───────────────────────────────────────────
export interface RequestRow {
  id: string;
  type: RequestType;
  url: string;
  instructions: string;
  screenshot: string | null;
  status: RequestStatus;
  priority: RequestPriority;
  timeout: number; // seconds until auto-fail
  api_key_id: string;
  operator_id: string | null;
  created_at: string;
  assigned_at: string | null;
  completed_at: string | null;
  result: string | null;       // JSON string
  error: string | null;
  webhook_url: string | null;
  metadata: string | null;     // JSON string
}

export interface ApiKeyRow {
  id: string;
  key: string;
  name: string;
  created_at: string;
  active: number; // SQLite boolean
}

export interface OperatorRow {
  id: string;
  key: string;
  name: string;
  created_at: string;
  active: number;
  tasks_completed: number;
  earnings: number;
}

// ── Express extensions ───────────────────────────────────────────
declare global {
  namespace Express {
    interface Request {
      apiKey?: ApiKeyRow;
      operator?: OperatorRow;
    }
  }
}
