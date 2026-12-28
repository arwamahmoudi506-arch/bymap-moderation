import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AuditEntry,
  City,
  Decision,
  DecisionResponse,
  Page,
  ReportDetail,
  ReportItem,
  StatsResponse
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  getCities(): Observable<{ items: City[] }> {
    return this.http.get<{ items: City[] }>('/api/cities');
  }

  getReports(filters: {
    status?: string;
    reason?: string;
    city?: string;
    page: number;
    limit: number;
  }): Observable<Page<ReportItem>> {
    let params = new HttpParams()
      .set('page', filters.page)
      .set('limit', filters.limit);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.reason) params = params.set('reason', filters.reason);
    if (filters.city) params = params.set('city', filters.city);
    return this.http.get<Page<ReportItem>>('/api/reports', { params });
  }

  getReport(id: string): Observable<ReportDetail> {
    return this.http.get<ReportDetail>(`/api/reports/${id}`);
  }

  decide(id: string, decision: Decision, reason: string): Observable<DecisionResponse> {
    return this.http.post<DecisionResponse>(`/api/reports/${id}/decision`, {
      decision,
      reason
    });
  }

  getAudit(params: {
    action?: string;
    page: number;
    limit: number;
  }): Observable<Page<AuditEntry>> {
    let httpParams = new HttpParams()
      .set('page', params.page)
      .set('limit', params.limit);
    if (params.action) httpParams = httpParams.set('action', params.action);
    return this.http.get<Page<AuditEntry>>('/api/audit', { params: httpParams });
  }

  getStats(days = 30): Observable<StatsResponse> {
    return this.http.get<StatsResponse>('/api/stats', {
      params: { days }
    });
  }
}
