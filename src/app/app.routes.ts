import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: "Texas Hold'em — Home",
    loadComponent: () => import('./pages/home-page/home-page').then((m) => m.HomePage),
  },
  {
    path: 'setup',
    title: "Texas Hold'em — New game",
    loadComponent: () => import('./pages/setup-page/setup-page').then((m) => m.SetupPage),
  },
  {
    path: 'table',
    title: "Texas Hold'em — Table",
    loadComponent: () => import('./pages/table-page/table-page').then((m) => m.TablePage),
  },
  {
    path: 'rules',
    title: "Texas Hold'em — Rules",
    loadComponent: () => import('./pages/rules-page/rules-page').then((m) => m.RulesPage),
  },
  { path: '**', redirectTo: '' },
];
