export type Role = 'user' | 'moderator' | 'admin';
export type Decision = 'dismiss' | 'remove_post' | 'warn_author' | 'suspend_author';
export type ReportReason = 'spam' | 'scam' | 'hateful content' | 'other';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  city: string;
  status: string;
}

export interface City {
  _id: string;
  name: string;
}

export interface ReportItem {
  _id: string;
  reason: ReportReason;
  description: string;
  status: 'open' | 'handled';
  decision: Decision | null;
  decisionReason: string | null;
  createdAt: string;
  handledAt: string | null;
  city: City | null;
  post: { _id: string; title: string; status: string } | null;
  reporter: { _id: string; name: string } | null;
}

export interface PostDetail {
  _id: string;
  title: string;
  text: string;
  placeName: string;
  status: string;
  createdAt: string;
  city: City | null;
  zone: { _id: string; name: string } | null;
  author: {
    _id: string;
    name: string;
    email: string;
    status: string;
  } | null;
}

export interface ReportDetail {
  report: ReportItem & {
    handledBy?: { name: string; email: string } | null;
  };
  post: PostDetail;
}

export interface DecisionResponse {
  report: ReportItem;
  closedReports: number;
  post: { id: string; status: string };
  author: { id: string; status: string };
}

export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AuditEntry {
  _id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  before: unknown;
  after: unknown;
  createdAt: string;
}

export interface StatsResponse {
  timezone: string;
  generatedAt: string;
  days: { date: string; received: number; handled: number }[];
  cities: { city: string; received: number; handled: number; open: number }[];
  totals: {
    received: number;
    handled: number;
    open: number;
    avgHandlingHours: number;
  };
}
