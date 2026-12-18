// Worker Message Types

export type DbRequestMessage = 
  | { type: 'INIT'; payload: Uint8Array }
  | { type: 'QUERY'; queryId: number; sql: string; params?: any[] };

export type DbResponseMessage = 
  | { type: 'INIT_DONE'; error?: string }
  | { type: 'QUERY_RESULT'; queryId: number; rows?: any[]; columns?: string[]; error?: string };

export interface DBRow {
  [key: string]: any;
}
