import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { apiErrorMessage } from '../../core/auth.service';
import { City, Decision, ReportDetail, ReportItem, ReportReason } from '../../core/models';

const DECISIONS: { value: Decision; label: string }[] = [
  { value: 'dismiss', label: 'Dismiss' },
  { value: 'remove_post', label: 'Remove post' },
  { value: 'warn_author', label: 'Warn author' },
  { value: 'suspend_author', label: 'Suspend author (admin only)' }
];

const REASONS: ReportReason[] = ['spam', 'scam', 'hateful content', 'other'];

@Component({
  selector: 'app-reports',
  imports: [FormsModule, DatePipe],
  templateUrl: './reports.component.html'
})
export class ReportsComponent {
  private readonly api = inject(ApiService);

  readonly decisions = DECISIONS;
  readonly reasons = REASONS;

  readonly status = signal('open');
  readonly reason = signal('');
  readonly city = signal('');
  readonly page = signal(1);
  readonly limit = 20;

  readonly cities = signal<City[]>([]);
  readonly items = signal<ReportItem[]>([]);
  readonly total = signal(0);
  readonly totalPages = signal(0);

  readonly selectedId = signal<string | null>(null);
  readonly detail = signal<ReportDetail | null>(null);
  readonly decision = signal<Decision>('dismiss');
  readonly decisionReason = signal('');

  readonly listLoading = signal(false);
  readonly listError = signal('');
  readonly detailLoading = signal(false);
  readonly detailError = signal('');
  readonly saving = signal(false);
  readonly actionError = signal('');
  readonly success = signal('');

  constructor() {
    this.api.getCities().subscribe({
      next: (res) => this.cities.set(res.items),
      error: (err) => this.listError.set(apiErrorMessage(err))
    });
    this.loadReports();
  }

  loadReports(): void {
    this.listLoading.set(true);
    this.listError.set('');
    this.api
      .getReports({
        status: this.status(),
        reason: this.reason(),
        city: this.city(),
        page: this.page(),
        limit: this.limit
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.total.set(res.total);
          this.totalPages.set(res.totalPages);
          this.listLoading.set(false);
          const current = this.selectedId();
          if (!current || !res.items.some((r) => r._id === current)) {
            if (res.items.length) this.selectReport(res.items[0]._id);
            else {
              this.selectedId.set(null);
              this.detail.set(null);
            }
          }
        },
        error: (err) => {
          this.listLoading.set(false);
          this.listError.set(apiErrorMessage(err));
        }
      });
  }

  selectReport(id: string): void {
    this.selectedId.set(id);
    this.detailLoading.set(true);
    this.detailError.set('');
    this.actionError.set('');
    this.success.set('');
    this.decision.set('dismiss');
    this.decisionReason.set('');
    this.api.getReport(id).subscribe({
      next: (res) => {
        this.detail.set(res);
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.detailLoading.set(false);
        this.detailError.set(apiErrorMessage(err));
      }
    });
  }

  applyDecision(): void {
    const id = this.selectedId();
    if (!id) return;
    if (!this.decisionReason().trim()) {
      this.actionError.set('A written reason is required.');
      return;
    }
    this.saving.set(true);
    this.actionError.set('');
    this.success.set('');
    this.api.decide(id, this.decision(), this.decisionReason().trim()).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.success.set(`Decision saved. ${res.closedReports} report(s) closed.`);
        this.selectedId.set(null);
        this.detail.set(null);
        this.loadReports();
      },
      error: (err) => {
        this.saving.set(false);
        this.actionError.set(apiErrorMessage(err));
      }
    });
  }

  setStatus(value: string): void {
    this.status.set(value);
    this.page.set(1);
    this.loadReports();
  }

  setReason(value: string): void {
    this.reason.set(value);
    this.page.set(1);
    this.loadReports();
  }

  setCity(value: string): void {
    this.city.set(value);
    this.page.set(1);
    this.loadReports();
  }

  prevPage(): void {
    if (this.page() > 1) {
      this.page.update((p) => p - 1);
      this.loadReports();
    }
  }

  nextPage(): void {
    if (this.page() < this.totalPages()) {
      this.page.update((p) => p + 1);
      this.loadReports();
    }
  }
}
