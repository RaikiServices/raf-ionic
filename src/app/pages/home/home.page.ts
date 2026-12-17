import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonModal,
  IonRefresher,
  IonRefresherContent,
  IonToolbar,
  RefresherCustomEvent,
} from '@ionic/angular/standalone';

import { AuthService } from '../../core/auth.service';
import { FeedbackService } from '../../core/feedback.service';
import { GuideService } from '../../core/guides/guide.service';
import { HomeTabsService } from '../../core/home-tabs.service';
import { PlayerStateService } from '../../core/player-state.service';
import { SubscriptionStateService } from '../../core/subscription-state.service';
import { IconComponent } from '../../ui/icon.component';
import { TopBarComponent } from '../../ui/top-bar.component';
import { GroupTabComponent } from './group-tab.component';
import { NewsTabComponent } from './news-tab.component';
import { PracticeTabComponent } from './practice-tab.component';
import { SoloTabComponent } from './solo-tab.component';
import { TPipe, t } from '../../core/i18n';

/**
 * Onglets de l'accueil, dans l'ordre par defaut. Noms, icones, ordre, onglets caches et
 * onglet d'arrivee se reglent au back-office (HomeTabsService) ; ces valeurs servent tant
 * que le reglage n'est pas connu. La cle est celle du parametre
 * ?onglet= de l'URL (ex. /accueil?onglet=solo) : ne pas la renommer sans les liens
 * qui y menent. Pour ajouter un onglet : une entree ici et un cas dans le @switch.
 */
export const HOME_TABS = [
  { key: 'actualite', label: 'Actualité', icon: 'bell' },
  { key: 'entrainement', label: 'Entraînement', icon: 'star' },
  { key: 'groupe', label: 'En groupe', icon: 'users' },
  { key: 'solo', label: 'Solo', icon: 'flame' },
] as const;

export type HomeTabKey = (typeof HOME_TABS)[number]['key'];

const DEFAULT_TAB: HomeTabKey = 'actualite';

interface Tab {
  key: HomeTabKey;
  label: string;
  icon: string;
}

function isTab(value: string | null): value is HomeTabKey {
  return HOME_TABS.some((tab) => tab.key === value);
}

/** Accueil : un systeme d'onglets (Actualite, Entrainement, En groupe, Solo). */
@Component({
  selector: 'raf-home',
  imports: [TPipe, 
    IonHeader,
    IonToolbar,
    IonContent,
    IonModal,
    IonRefresher,
    IonRefresherContent,
    TopBarComponent,
    IconComponent,
    GroupTabComponent,
    SoloTabComponent,
    PracticeTabComponent,
    NewsTabComponent,
  ],
  template: `
    <ion-header class="raf-header">
      <ion-toolbar><raf-top-bar /></ion-toolbar>
    </ion-header>

    <ion-content class="raf-sky" [fullscreen]="true">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>

      <div class="page-pad" (touchstart)="swipeStart($event)" (touchend)="swipeEnd($event)">
        <h1 class="hello title-stroke">{{ 'Salut {nom} !' | t: { nom: auth.user()?.firstName ?? '' } }}</h1>

        <!-- Un seul onglet affiche : pas de barre, son contenu directement. -->
        @if (tabs().length > 1) {
          <nav class="home-tabs" [class.three]="tabs().length === 3" [class.two]="tabs().length === 2"
               data-guide="home-tabs" role="tablist" [attr.aria-label]="'Accueil' | t">
            @for (tab of tabs(); track tab.key) {
              <button type="button" role="tab" class="home-tab" [class.active]="shown() === tab.key"
                      [attr.aria-selected]="shown() === tab.key" (click)="select(tab.key)">
                <raf-icon [name]="tab.icon" [size]="24" />
                <span>{{ tab.label }}</span>
              </button>
            }
          </nav>
        }

        <!-- Changement d'onglet : le contenu glisse depuis le cote de l'onglet choisi. -->
        @for (key of [shown()]; track key) {
          <div class="tab-pane" [class.from-left]="direction() < 0">
            @switch (key) {
              @case ('actualite') {
                <raf-news-tab />
              }
              @case ('groupe') {
                <raf-group-tab />
              }
              @case ('entrainement') {
                <raf-practice-tab />
              }
              @case ('solo') {
                <raf-solo-tab />
              }
            }
          </div>
        }
      </div>

      <!-- Guide de demarrage, propose une fois aux nouveaux comptes. -->
      <ion-modal class="raf-popup" [isOpen]="guides.offerOpen()" [backdropDismiss]="false">
        <ng-template>
          <div class="panel popup">
            <div class="ribbon gold">{{ 'Visite guidée' | t }}</div>
            <div class="popup-art"><raf-icon class="float" name="flame" [size]="88" /></div>
            <p class="offer">{{ 'Bienvenue {nom} ! Veux-tu une visite rapide de l’app ? Une minute, et tu sauras où tout se trouve.' | t: { nom: auth.user()?.firstName ?? '' } }}</p>
            <button class="btn3d lg block pulse" type="button" (click)="guides.answerOffer(true)">{{ 'Oui, c’est parti' | t }}</button>
            <button class="btn3d blue block" type="button" (click)="guides.answerOffer(false)">{{ 'Plus tard' | t }}</button>
            <p class="hint">{{ 'Tu la retrouveras dans Profil, « Aide et support ».' | t }}</p>
          </div>
        </ng-template>
      </ion-modal>
    </ion-content>
  `,
  styles: `
    // Fenetre de la visite guidee. Les boutons 3D ont un rebord de 6px sous eux, et le
    // premier pulse (agrandi de 4,5 %) : sans espace, il chevauchait le second.
    .popup {
      margin-top: 30px;
      padding-top: 26px;
      display: grid;
      gap: 16px;
    }
    .popup-art { display: grid; place-items: center; margin: 0; }
    .offer { margin: 0 0 4px; font-weight: 800; text-align: center; line-height: 1.45; }
    .hint { margin: 2px 0 0; font-size: 12.5px; font-weight: 700; text-align: center; color: var(--raf-ink-soft); }
    .hello {
      font-size: 28px;
      margin: 6px 4px 14px;
    }
    // Onglets facon jeu : pastilles creme, l'active orange et soulevee. Defilement
    // horizontal si d'autres onglets s'ajoutent.
    .home-tabs {
      display: flex;
      gap: 8px;
      margin: 0 -4px 18px;
      padding: 4px 4px 8px;
      overflow-x: auto;
      scrollbar-width: none;
      &::-webkit-scrollbar { display: none; }
    }
    .home-tab {
      flex: 1 0 auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 46px;
      padding: 6px 14px;
      border-radius: 16px;
      border: 3px solid var(--raf-p200);
      background: linear-gradient(180deg, #ffffff, var(--raf-p50));
      box-shadow: 0 4px 0 var(--raf-p300);
      font-family: var(--raf-font-display);
      font-size: 16px;
      color: var(--raf-ink-soft);
      white-space: nowrap;
      transition: transform 0.15s ease;
      &:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--raf-p300); }
      &.active {
        raf-icon { animation: raf-pop-in 0.4s cubic-bezier(0.2, 0.9, 0.3, 1.3); }
        color: #fff;
        border-color: #fff;
        background: linear-gradient(180deg, #ffc078 0%, #ff9a1a 100%);
        box-shadow: 0 4px 0 var(--raf-edge-dark), 0 0 16px rgba(255, 154, 26, 0.45);
        -webkit-text-stroke: 3px var(--raf-edge-dark);
        paint-order: stroke fill;
      }
    }
    // Contenu d'onglet qui glisse (propriete translate : aucune transformation
    // ne reste apres l'animation, les position: fixed du contenu restent justes).
    .tab-pane { animation: tab-in-right 0.28s ease-out backwards; }
    .tab-pane.from-left { animation-name: tab-in-left; }
    @keyframes tab-in-right { from { translate: 28px 0; opacity: 0; } }
    @keyframes tab-in-left { from { translate: -28px 0; opacity: 0; } }
    // Telephones : quatre onglets ne tiennent pas sur une ligne (« Entraînement »).
    // Grille 2 x 2 : tous visibles d'un coup, aucun cache hors de l'ecran.
    @media (max-width: 480px) {
      .home-tabs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        margin: 0 0 18px;
        padding: 4px 0 8px;
        overflow: visible;
      }
      .home-tab { min-width: 0; padding: 6px 8px; }
      /* Mode abonnement (sans Entrainement) : trois onglets courts tiennent sur une ligne. */
      .home-tabs.three { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
      .home-tabs.three .home-tab { flex-direction: column; gap: 2px; padding: 6px 4px; font-size: 13.5px; }
      .home-tabs.two .home-tab { padding: 6px 4px; }
    }
    @media (max-width: 360px) {
      .home-tab { font-size: 14.5px; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  protected readonly auth = inject(AuthService);
  protected readonly guides = inject(GuideService);
  private readonly state = inject(PlayerStateService);
  private readonly feedback = inject(FeedbackService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly subscription = inject(SubscriptionStateService);

  private readonly homeTabs = inject(HomeTabsService);

  /**
   * Onglets affiches : reglage du back-office (sinon valeurs par defaut). Mode abonnement :
   * l'onglet Entrainement est cache (le solo gratuit le remplace). Toujours au moins un.
   */
  protected readonly tabs = computed<Tab[]>(() => {
    const set = this.homeTabs.tabs()?.filter((tab): tab is Tab => isTab(tab.key))
      ?? HOME_TABS.map((tab) => ({ key: tab.key, label: t(tab.label), icon: tab.icon }));
    const kept = this.subscription.enabled() ? set.filter((tab) => tab.key !== 'entrainement') : set;
    return kept.length ? kept : set.length ? set : [{ key: DEFAULT_TAB, label: t('Actualité'), icon: 'bell' }];
  });
  /** Onglet ouvert a l'arrivee : celui du back-office s'il est affiche, sinon le premier. */
  private readonly home = computed<HomeTabKey>(() => {
    const wanted = this.homeTabs.defaultTab();
    const tabs = this.tabs();
    return tabs.find((tab) => tab.key === wanted)?.key ?? tabs.find((tab) => tab.key === DEFAULT_TAB)?.key ?? tabs[0].key;
  });
  /** Onglet choisi ; null = onglet d'arrivee. */
  protected readonly active = signal<HomeTabKey | null>(null);
  /** Onglet affiche : un onglet cache (lien ancien) renvoie vers l'onglet d'arrivee. */
  protected readonly shown = computed<HomeTabKey>(() => {
    const active = this.active();
    return active && this.tabs().some((tab) => tab.key === active) ? active : this.home();
  });

  private readonly newsTab = viewChild(NewsTabComponent);
  private readonly groupTab = viewChild(GroupTabComponent);
  private readonly soloTab = viewChild(SoloTabComponent);
  private readonly practiceTab = viewChild(PracticeTabComponent);
  /** Le premier affichage charge deja l'onglet (a sa creation) : pas de second appel. */
  private entered = false;

  constructor() {
    // /accueil?onglet=solo (retour d'une partie solo, lien) ouvre l'onglet demande.
    this.route.queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      const requested = params.get('onglet');
      if (isTab(requested)) {
        this.active.set(requested);
      }
    });
  }

  /** Retour sur l'accueil : l'onglet affiche se met a jour. */
  /** Nouveau compte : la visite guidee est proposee a l'arrivee sur l'accueil. */
  ionViewDidEnter(): void {
    this.guides.offerOnboarding();
  }

  ionViewWillEnter(): void {
    void this.homeTabs.refresh();
    if (this.entered) {
      void this.reloadActive();
    }
    this.entered = true;
  }

  /** -1 : l'onglet choisi est a gauche du precedent (le contenu arrive par la gauche). */
  protected readonly direction = signal(1);
  private swipe: { x: number; y: number; at: number } | null = null;

  /** Balayage horizontal sur l'accueil : onglet voisin, comme dans un jeu mobile. */
  protected swipeStart(event: TouchEvent): void {
    const touch = event.touches[0];
    this.swipe =
      event.touches.length === 1 && !blocksSwipe(event.target as Element | null)
        ? { x: touch.clientX, y: touch.clientY, at: Date.now() }
        : null;
  }

  protected swipeEnd(event: TouchEvent): void {
    const start = this.swipe;
    this.swipe = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) {
      return;
    }
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6 || Date.now() - start.at > 700) {
      return;
    }
    const keys = this.tabs().map((tab) => tab.key);
    const next = keys[keys.indexOf(this.shown()) + (dx < 0 ? 1 : -1)];
    if (next) {
      this.select(next);
    }
  }

  protected select(key: HomeTabKey): void {
    if (key === this.shown()) {
      return;
    }
    const keys = this.tabs().map((tab) => tab.key);
    this.direction.set(keys.indexOf(key) < keys.indexOf(this.shown()) ? -1 : 1);
    this.feedback.tap();
    this.active.set(key);
    // Garde l'onglet dans l'URL sans empiler l'historique.
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { onglet: key === this.home() ? null : key },
      replaceUrl: true,
    });
  }

  protected async refresh(event: RefresherCustomEvent): Promise<void> {
    await Promise.all([this.reloadActive(), this.state.refreshWallet(), this.subscription.refresh(),
      this.homeTabs.refresh()]);
    await event.target.complete();
  }

  private reloadActive(): Promise<void> {
    switch (this.shown()) {
      case 'actualite':
        return this.newsTab()?.load() ?? Promise.resolve();
      case 'groupe':
        return this.groupTab()?.load() ?? Promise.resolve();
      case 'solo':
        return this.soloTab()?.load() ?? Promise.resolve();
      case 'entrainement':
        return this.practiceTab()?.load() ?? Promise.resolve();
    }
  }
}

/** Pas de changement d'onglet depuis un champ, un curseur ou une zone qui defile a l'horizontale. */
function blocksSwipe(target: Element | null): boolean {
  for (let el = target; el && !el.classList.contains('page-pad'); el = el.parentElement) {
    if (el.matches('input, textarea, select, ion-range, [data-noswipe]')) {
      return true;
    }
    const style = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 2 && /(auto|scroll)/.test(style.overflowX)) {
      return true;
    }
  }
  return false;
}
