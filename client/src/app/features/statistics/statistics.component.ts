import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { apiErrorMessage } from '../../core/auth.service';
import { StatsResponse } from '../../core/models';

@Component({
  selector: 'app-statistics',
  imports: [],
  templateUrl: './statistics.component.html'
})
export class StatisticsComponent {
  private readonly api = inject(ApiService);

  readonly days = signal(30);
  readonly stats = signal<StatsResponse | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');

  readonly maxDaily = computed(() => {
    const days = this.stats()?.days || [];
    return Math.max(1, ...days.map((d) => Math.max(d.received, d.handled)));
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.getStats(this.days()).subscribe({
      next: (res) => {
        this.stats.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err));
      }
    });
  }

  setDays(value: number): void {
    this.days.set(value);
    this.load();
  }
}
