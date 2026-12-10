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

export interface DoubanHotItem {
  id?: number;
  /** 带评分前缀的标题，如「【8.7】沙丘」 */
  title: string;
  url?: string;
  cover?: string;
  desc?: string;
  hot?: number;
}

export interface DoubanHotData {
  category: string;
  items: DoubanHotItem[];
  hasMore: boolean;
  page: number;
  limit: number;
}
