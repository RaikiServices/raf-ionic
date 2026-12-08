import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  IonContent,
  NavController,
  IonFooter,
  IonHeader,
  IonRefresher,
  IonRefresherContent,
  IonToolbar,
  RefresherCustomEvent,
} from '@ionic/angular/standalone';
import { firstValueFrom } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { TPipe } from '../../core/i18n';
import { Hunt, HuntRank } from '../../core/models';
import { IconComponent } from '../../ui/icon.component';
import { KeyMedalComponent } from '../../ui/key-medal.component';
import { CountUpComponent } from '../../ui/count-up.component';
import { DatePipe, NumPipe } from '../../ui/pipes';
import { SubscriptionStateService } from '../../core/subscription-state.service';
import { PlanBadgeComponent } from '../../ui/plan-badge.component';
import { SubscriptionCardComponent } from '../../ui/subscription-card.component';
import { TopBarComponent } from '../../ui/top-bar.component';

/**
 * La Chasse aux Cles : la prime, les cles et leurs indices, le classement (noms masques
 * par le serveur) et le tableau d'honneur. Le serveur ne dit jamais ou se cache une cle.
 * Chemin /chasse : lien des notifications du backend, ne pas le renommer sans lui.
 */
@Component({
  selector: 'raf-bounty',
  imports: [TPipe, IonHeader, IonToolbar, IonContent, IonFooter, IonRefresher, IonRefresherContent, TopBarComponent, IconComponent, KeyMedalComponent, NumPipe, DatePipe,
    PlanBadgeComponent, SubscriptionCardComponent, CountUpComponent],
  template: `
    <ion-header class="raf-header">
      <ion-toolbar><raf-top-bar back="/accueil?onglet=actualite" [title]="(hunt()?.name ?? 'La Chasse aux Clés') | t" [showWallet]="false" /></ion-toolbar>
    </ion-header>

    <ion-content class="raf-sky" [fullscreen]="true">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>

      <div class="wrap">
        @if (error(); as message) {
          <div class="panel"><div class="alert-box">{{ message }}</div></div>
        } @else if (hunt(); as h) {
          <span data-guide-ready="bounty" hidden></span>
          @if (h.bounty; as b) {
            @if (b.status === 'RUNNING') {
              <raf-subscription-card context="hunt" />
            }
            <section class="panel hero">
              <p class="sub">{{ (b.status === 'RUNNING' ? h.subtitle : 'Cette chasse est terminée.') | t }}</p>
              <div class="amount"><raf-icon class="float" name="cash" [size]="56" /> <raf-count-up [value]="b.amountHtg" [durationMs]="1400" /> HTG</div>
              @if (b.status === 'RUNNING') {
                <div class="mine">{{ 'Tes clés : {n}/{total}' | t: { n: b.myKeys, total: b.keys.length } }}</div>
              } @else {
                <div class="mine"><raf-icon name="crown" [size]="26" /> {{ 'Gagnant : {nom}' | t: { nom: b.winnerName ?? '' } }}</div>
              }
            </section>

            <section class="panel" data-guide="bounty-keys">
              <h2>{{ 'Les clés' | t }}</h2>
              <p class="rule">{{ (b.inOrder ? 'À trouver dans l’ordre, de la première à la dernière.' : 'À trouver dans l’ordre que tu veux.') | t }}
                {{ (subscription.enabled()
                  ? 'Une clé se gagne avec un sans-faute en solo, pendant un abonnement.'
                  : 'Une clé se gagne avec un sans-faute dans une partie solo payante.') | t }}</p>
              @for (k of b.keys; track k.position) {
                <div class="key" [class.owned]="k.foundByMe">
                  <raf-key-medal [color]="k.color" [owned]="k.foundByMe" [label]="k.name" [size]="46" />
                  <div class="grow">
                    <strong>{{ k.position }}. {{ k.name }}</strong>
                    @if (k.hint) { <p class="hint">« {{ k.hint }} »</p> }
                    @if (k.hint2) { <p class="hint extra">« {{ k.hint2 }} »</p> }
                    @if (k.hint3) { <p class="hint extra top">« {{ k.hint3 }} »</p> }
                    @if (k.lockedHints) {
                      <button class="locked" type="button" (click)="openSubscription()">
                        <raf-icon name="lock" [size]="18" />
                        {{ (k.lockedHints === 1 ? '1 indice de plus avec un meilleur abonnement' : '{n} indices de plus avec un abonnement') | t: { n: k.lockedHints } }}
                      </button>
                    }
                    <span class="found">
                      @if (k.foundByMe) { <b>{{ 'Trouvée par toi' | t }}</b> · }
                      {{ (k.foundCount === 0 ? 'Personne ne l’a encore trouvée' : k.foundCount === 1 ? '{n} joueur l’a trouvée' : '{n} joueurs l’ont trouvée') | t: { n: k.foundCount } }}
                    </span>
                  </div>
                </div>
              }
            </section>

            <section class="panel" data-guide="bounty-board">
              <h2>{{ 'Classement' | t }}</h2>
              @for (e of h.leaderboard; track e.rank) {
                <div class="row" [class.me]="e.me">
                  <span class="rank">
                    @if (e.rank <= 3) { <raf-icon [name]="'medal' + e.rank" [size]="30" /> } @else { {{ e.rank }} }
                  </span>
                  <span class="who">{{ e.me ? ('Toi' | t) : e.displayName }} <raf-plan-badge [code]="e.plan" /></span>
                  <span class="owned">
                    @for (color of colors(e); track $index) { <raf-key-medal [color]="color" [size]="24" /> }
                  </span>
                  <span class="nb">{{ e.keys }}<small>/{{ b.keys.length }}</small></span>
                </div>
              } @empty {
                <p class="rule">{{ 'Aucune clé trouvée pour l’instant. Sois le premier !' | t }}</p>
              }
              @if (h.leaderboard.length) {
                <p class="rule note">{{ 'À égalité, celui qui a trouvé sa dernière clé le plus tôt passe devant.' | t }}</p>
              }
            </section>
          } @else {
            <div class="empty-state">
              <raf-icon class="float" name="key" [size]="88" />
              <div class="empty-title">{{ 'Pas de chasse en cours' | t }}</div>
              <div class="empty-text">{{ 'La prochaine sera annoncée dans l’Actualité.' | t }}</div>
            </div>
          }

          @if (h.hallOfFame.length) {
            <section class="panel">
              <h2>{{ 'Tableau d’honneur' | t }}</h2>
              @for (w of h.hallOfFame; track w.id) {
                <div class="row fame">
                  <span class="rank"><raf-icon name="crown" [size]="28" /></span>
                  <span class="who">{{ w.winnerName }}<small>{{ w.wonAt | date }}</small></span>
                  <span class="nb money">{{ w.amountHtg | num }} <small>HTG</small></span>
                </div>
              }
            </section>
          }
        } @else {
          <div class="skeleton" style="height: 160px; margin-bottom: 14px"></div>
          <div class="skeleton" style="height: 320px"></div>
        }
      </div>
    </ion-content>

    @if (outsideTop(); as me) {
      <ion-footer>
        <div class="me-bar">
          <strong>{{ 'Ta place' | t }} : {{ me.rank }}</strong>
          <span>{{ 'Tes clés : {n}/{total}' | t: { n: me.keys, total: hunt()?.bounty?.keys?.length ?? 0 } }}</span>
        </div>
      </ion-footer>
    }
  `,
  styles: `
    .wrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; width: 100%; max-width: 720px; margin: 0 auto; padding: 14px 16px calc(28px + var(--raf-safe-bottom)); }
    h2 { margin: 0 0 6px; font-family: var(--raf-font-display); font-weight: 400; font-size: 23px; }
    .hero { text-align: center; }
    .sub { margin: 0 0 6px; font-weight: 800; color: var(--raf-ink-soft); overflow-wrap: anywhere; }
    .amount { display: flex; align-items: center; justify-content: center; gap: 10px; font-family: var(--raf-font-display); font-size: clamp(30px, 9vw, 44px); }
    .mine { display: flex; justify-content: center; align-items: center; gap: 6px; margin-top: 6px; font-weight: 900; font-size: 16px; }
    .rule { margin: 0 0 8px; font-weight: 700; font-size: 13.5px; color: var(--raf-ink-soft); }
    .note { margin: 10px 0 0; text-align: center; }
    .key { display: flex; align-items: flex-start; gap: 12px; padding: 10px 0; border-top: 2px dashed var(--raf-p100); }
    /* Cle trouvee : elle flotte et brille. */
    .key.owned raf-key-medal { animation: raf-float 3.2s ease-in-out infinite, key-glow 2.4s ease-in-out infinite; }
    @keyframes key-glow {
      0%, 100% { filter: drop-shadow(0 0 0 rgba(255, 210, 60, 0)); }
      50% { filter: drop-shadow(0 0 10px rgba(255, 210, 60, 0.95)); }
    }
    .grow { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .hint { margin: 2px 0; font-weight: 700; font-style: italic; white-space: pre-line; }
    .hint.extra { color: #1d5f9e; }
    .hint.extra.top { color: #8a5a00; }
    .locked {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin: 4px 0;
      padding: 3px 10px;
      border: 0;
      border-radius: 999px;
      background: #fff1c4;
      color: #8a5a00;
      font-size: 12.5px;
      font-weight: 800;
      cursor: pointer;
    }
    .found { display: block; font-weight: 700; font-size: 12.5px; color: var(--raf-ink-soft); }
    .row { display: grid; grid-template-columns: 38px minmax(0, 1fr) minmax(0, auto) auto; align-items: center; gap: 10px; padding: 9px 8px; border-radius: 14px; }
    .row.me { background: var(--raf-p100); }
    .row.fame { grid-template-columns: 38px minmax(0, 1fr) auto; }
    .rank { display: flex; justify-content: center; font-family: var(--raf-font-display); font-size: 20px; }
    .who { font-weight: 900; font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; small { display: block; font-size: 12px; color: var(--raf-ink-soft); } }
    .owned { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px; }
    .nb { font-family: var(--raf-font-display); font-size: 20px; white-space: nowrap; small { font-size: 14px; color: var(--raf-ink-soft); } }
    .money { color: #1d8a0b; }
    .me-bar { display: flex; justify-content: space-between; gap: 12px; max-width: 720px; margin: 0 auto; padding: 12px 18px calc(12px + var(--raf-safe-bottom)); background: linear-gradient(180deg, #ffc078, var(--raf-primary)); color: #5c2e00; font-weight: 900; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BountyPage {
  private readonly apiService = inject(ApiService);
  protected readonly subscription = inject(SubscriptionStateService);
  private readonly navCtrl = inject(NavController);

  protected readonly hunt = signal<Hunt | null>(null);
  protected readonly error = signal<string | null>(null);

  /** La place du joueur, en bas seulement s'il est hors du classement affiche. */
  protected readonly outsideTop = computed(() => {
    const h = this.hunt();
    return h?.me && !h.leaderboard.some((e) => e.me) ? h.me : null;
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  protected async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.load();
    await event.target.complete();
  }

  protected colors(e: HuntRank): string[] {
    const keys = this.hunt()?.bounty?.keys ?? [];
    return e.positions.map((p) => keys.find((k) => k.position === p)?.color ?? '#D4AF37');
  }

  private async load(): Promise<void> {
    try {
      this.hunt.set(await firstValueFrom(this.apiService.hunt()));
      this.error.set(null);
    } catch (e) {
      if (!this.hunt()) {
        this.error.set(errorMessage(e));
      }
    }
  }

  protected openSubscription(): void {
    void this.navCtrl.navigateForward('/abonnement');
  }
}
