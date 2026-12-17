import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ApiService } from './api.service';
import { lang, t } from './i18n';
import { HomeTabsConfig } from './models';
import { storage } from './storage';

const KEY = 'raf.home-tabs';

/** Onglet de l'accueil tel qu'affiche : nom dans la langue du joueur, icone. */
export interface ShownHomeTab {
  key: string;
  label: string;
  icon: string;
}

/**
 * Onglets de l'accueil reglables au back-office (App joueur) : nom FR / kreyol, icone,
 * ordre, affiches ou caches, onglet ouvert a l'arrivee. Le dernier reglage connu est
 * garde sur l'appareil : l'accueil s'affiche tout de suite avec les bons onglets.
 */
@Injectable({ providedIn: 'root' })
export class HomeTabsService {
  private readonly api = inject(ApiService);
  private readonly config = signal<HomeTabsConfig | null>(null);
  private loading: Promise<void> | null = null;

  /** Onglets affiches, dans l'ordre ; null tant que rien n'est connu (valeurs par defaut). */
  readonly tabs = computed<ShownHomeTab[] | null>(() => {
    const config = this.config();
    const french = lang() !== 'ht';
    return config
      ? config.tabs.filter((tab) => tab.visible).map((tab) => ({
          key: tab.key,
          icon: tab.icon,
          label: french ? tab.labelFr ?? tab.defaultLabel : tab.labelHt ?? t(tab.defaultLabel),
        }))
      : null;
  });

  readonly defaultTab = computed(() => this.config()?.defaultTab ?? null);

  constructor() {
    void storage.getJson<HomeTabsConfig>(KEY).then((saved) => {
      if (saved && !this.config()) {
        this.config.set(saved);
      }
    });
  }

  /** Recharge le reglage (ouverture de l'accueil, tirer pour rafraichir). */
  refresh(): Promise<void> {
    this.loading ??= firstValueFrom(this.api.homeTabs())
      .then((config) => {
        this.config.set(config);
        void storage.setJson(KEY, config);
      })
      .catch(() => undefined)
      .finally(() => (this.loading = null));
    return this.loading;
  }
}
