export interface GenericResponse<T> {
  code: number;
  message: string;
  data: T;
  warnings?: Array<{ type?: string; message?: string }>;
}

export interface MergedLinkItem {
  url: string;
  password?: string;
  note?: string;
  datetime?: string;
  source?: string;
  images?: string[];
}

export type MergedLinks = Record<string, MergedLinkItem[]>;

export interface SearchResponse {
  total: number;
  merged_by_type?: MergedLinks;
  results?: any[];
}
