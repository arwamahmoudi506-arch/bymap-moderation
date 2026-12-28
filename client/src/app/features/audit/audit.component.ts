import { Component, inject, signal } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { apiErrorMessage } from '../../core/auth.service';
import { AuditEntry } from '../../core/models';

const ACTIONS = ['LOGIN', 'DISMISS', 'REMOVE_POST', 'WARN_AUTHOR', 'SUSPEND_AUTHOR'];

@Component({
  selector: 'app-audit',
  imports: [DatePipe, JsonPipe, FormsModule],
  templateUrl: './audit.component.html'
})
export class AuditComponent {
  private readonly api = inject(ApiService);
  readonly actions = ACTIONS;
  readonly limit = 20;

  readonly action = signal('');
  readonly page = signal(1);
  readonly items = signal<AuditEntry[]>([]);
  readonly total = signal(0);
  readonly totalPages = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.getAudit({ action: this.action(), page: this.page(), limit: this.limit }).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.total.set(res.total);
        this.totalPages.set(res.totalPages);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err));
      }
    });
  }

  setAction(value: string): void {
    this.action.set(value);
    this.page.set(1);
    this.load();
  }

  prevPage(): void {
    if (this.page() > 1) {
      this.page.update((p) => p - 1);
      this.load();
    }
  }

  nextPage(): void {
    if (this.page() < this.totalPages()) {
      this.page.update((p) => p + 1);
      this.load();
    }
  }
}
