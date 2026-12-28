import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { adminGuard } from './core/role.guard';
import { LoginComponent } from './features/login/login.component';
import { ReportsComponent } from './features/reports/reports.component';
import { AuditComponent } from './features/audit/audit.component';
import { StatisticsComponent } from './features/statistics/statistics.component';

export const routes: Routes = [
  { path: '', redirectTo: 'reports', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'reports', component: ReportsComponent, canActivate: [authGuard] },
  { path: 'audit', component: AuditComponent, canActivate: [authGuard, adminGuard] },
  { path: 'statistics', component: StatisticsComponent, canActivate: [authGuard] },
  { path: '**', redirectTo: 'reports' }
];
