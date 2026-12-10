import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonHeader, IonRefresher, IonRefresherContent, IonToggle, IonToolbar, NavController,
  RefresherCustomEvent } from '@ionic/angular/standalone';
import { firstValueFrom } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { FeedbackService } from '../../core/feedback.service';
import { FxService } from '../../core/fx.service';
import { TPipe, t } from '../../core/i18n';
import { SubscriptionPlan, SubscriptionQuote, SubscriptionStatus } from '../../core/models';
import { PlayerStateService } from '../../core/player-state.service';
import { SubscriptionStateService } from '../../core/subscription-state.service';
import { IconComponent } from '../../ui/icon.component';
import { DatePipe, NumPipe } from '../../ui/pipes';
import { PlanBadgeComponent } from '../../ui/plan-badge.component';
import { TopBarComponent } from '../../ui/top-bar.component';

/**
 * Mon abonnement : plan en cours, renouvellement automatique, changement de plan (montee
 * immediate au prorata, descente a l'echeance), code promo. Paye en credits, par 30 jours.
 */
@Component({
  selector: 'raf-subscription',
  imports: [TPipe, FormsModule, IonHeader, IonToolbar, IonContent, IonRefresher, IonRefresherContent, IonToggle,
    TopBarComponent, IconComponent, NumPipe, DatePipe, PlanBadgeComponent],
  template: `
    <ion-header class="raf-header">
      <ion-toolbar><raf-top-bar back="/profil" [title]="'Mon abonnement' | t" /></ion-toolbar>
    </ion-header>

    <ion-content class="raf-sky" [fullscreen]="true">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>

      <div class="page-pad">
        @if (status(); as s) {
          @if (!s.enabled) {
            <div class="panel">
              <div class="alert-box info">{{ 'Les abonnements ne sont pas encore proposés. Le solo fonctionne comme d’habitude.' | t }}</div>
            </div>
          } @else {
            <!-- Plan en cours -->
            <section class="current glass pop-in" data-guide="sub-current">
              <raf-icon [name]="icon(s.current.plan)" [size]="56" />
              <div class="grow">
                <div class="label">{{ 'Ton plan' | t }}</div>
                <div class="name">{{ s.current.plan.name }} <raf-plan-badge [code]="s.current.plan.code" /></div>
                @if (s.current.periodEnd) {
                  <div class="muted">
                    {{ (s.current.autoRenew ? 'Renouvelé le {date}' : 'Jusqu’au {date}') | t: { date: s.current.periodEnd | date } }}
                    @if (s.current.source === 'GIFT') { · {{ 'offert' | t }} }
                    @if (s.current.source === 'PROMO') { · {{ 'code promo' | t }} }
                  </div>
                } @else {
                  <div class="muted">{{ 'Le solo gratuit, pour tester tes connaissances.' | t }}</div>
                }
              </div>
            </section>

            @if (s.current.periodEnd) {
              <section class="panel renew">
                <div class="list-row">
                  <raf-icon name="clock" [size]="32" />
                  <div class="grow">
                    <div class="row-title">{{ 'Renouvellement automatique' | t }}</div>
                    <div class="muted small">
                      {{ 'Tous les {n} jours avec tes crédits, avec un rappel avant.' | t: { n: s.periodDays } }}
                    </div>
                  </div>
                  <ion-toggle [checked]="s.current.autoRenew" [disabled]="busy()"
                              (ionChange)="setAutoRenew($event.detail.checked)" [attr.aria-label]="'Renouvellement automatique' | t" />
                </div>
                @if (s.current.nextPlan; as next) {
                  <div class="alert-box info">
                    {{ 'À l’échéance, tu passeras au plan {plan}.' | t: { plan: next.name } }}
                    <button class="link-btn" type="button" [disabled]="busy()" (click)="cancelDowngrade()">{{ 'Annuler' | t }}</button>
                  </div>
                }
              </section>
            }

            <!-- Plans -->
            <h2 class="section-title">{{ 'Les plans' | t }}</h2>
            <div class="plans stagger" data-guide="sub-plans">
              @for (q of s.plans; track q.plan.code) {
                <article class="plan panel" [class.mine]="q.action === 'CURRENT'" [class.top]="q.plan.rank === maxRank()">
                  <header>
                    <raf-icon [name]="icon(q.plan)" [size]="40" />
                    <div class="name">
                      <h3 class="title-stroke sm">{{ q.plan.name }}</h3>
                    </div>
                    <div class="price">
                      @if (q.plan.priceHtg === 0) {
                        {{ 'Gratuit' | t }}
                      } @else {
                        <span class="price-amount"><raf-icon name="coin" [size]="22" />{{ q.priceCredits | num }} cr.</span><small>{{ '/ {n} jours' | t: { n: s.periodDays } }}</small>
                      }
                    </div>
                  </header>
                  <ul>
                    <li>
                      <raf-icon name="flame" [size]="22" />
                      @if (q.plan.dailyPlays === 0) {
                        {{ 'Parties solo illimitées' | t }}
                      } @else if (q.plan.dailyPlays === 1) {
                        {{ '1 partie solo par sujet et par jour' | t }}
                      } @else {
                        {{ '{n} parties solo par sujet et par jour' | t: { n: q.plan.dailyPlays } }}
                      }
                    </li>
                    <li [class.off]="!q.plan.bounty">
                      <raf-icon [name]="q.plan.bounty ? 'key' : 'lock'" [size]="22" />
                      {{ (q.plan.bounty ? 'Chasse aux clés et prime' : 'Pas de chasse aux clés') | t }}
                    </li>
                    <li>
                      <raf-icon name="info" [size]="22" />
                      {{ hints(q.plan) | t }}
                    </li>
                    @if (q.plan.priceHtg > 0) {
                      <li><raf-icon name="star" [size]="22" /> {{ 'Badge sur ton profil, les classements et les commentaires' | t }}</li>
                    }
                  </ul>

                  @switch (q.action) {
                    @case ('CURRENT') {
                      <div class="state current">
                        <span class="check-circle pop-in" aria-hidden="true"><raf-icon name="check" [size]="18" /></span>
                        {{ 'Ton plan actuel' | t }}
                      </div>
                    }
                    @case ('SCHEDULED') {
                      <div class="state">{{ 'Prévu à l’échéance' | t }}</div>
                    }
                    @default {
                      <button class="btn3d block" type="button" [class.orange]="q.action !== 'DOWNGRADE'" [class.cream]="q.action === 'DOWNGRADE'"
                              [disabled]="busy()" (click)="choose(q)">
                        {{ actionLabel(q) | t: { plan: q.plan.name, n: q.costCredits } }}
                      </button>
                    }
                  }
                </article>
              }
            </div>

            <!-- Confirmation -->
            @if (selected(); as q) {
              <section class="panel panel-with-ribbon confirm slide-up" id="confirm">
                <div class="ribbon gold">{{ 'Confirmation' | t }}</div>
                @if (q.action === 'DOWNGRADE') {
                  <p>
                    @if (q.plan.code === 'FREE') {
                      {{ 'Ton abonnement ne sera pas renouvelé : tu repasseras au plan Gratuit le {date}. Rien n’est remboursé.' | t: { date: q.periodEnd | date } }}
                    } @else {
                      {{ 'Tu passeras au plan {plan} le {date}, à ton prochain renouvellement. Rien n’est remboursé.' | t: { plan: q.plan.name, date: q.periodEnd | date } }}
                    }
                  </p>
                } @else {
                  <div class="recap">
                    <div><span>{{ 'Plan' | t }}</span><strong>{{ q.plan.name }}</strong></div>
                    @if (q.action === 'UPGRADE') {
                      <div><span>{{ 'Différence jusqu’au {date}' | t: { date: q.periodEnd | date } }}</span><strong>{{ q.costCredits | num }} cr.</strong></div>
                      <div class="hint-row">{{ 'Tu passes au plan {plan} tout de suite, sans changer ta date de renouvellement.' | t: { plan: q.plan.name } }}</div>
                    } @else {
                      @if (q.discountPercent) {
                        <div><span>{{ 'Prix' | t }}</span><strong class="striked">{{ q.priceCredits | num }} cr.</strong></div>
                        <div><span>{{ 'Code {code}' | t: { code: q.promoCode ?? '' } }}</span><strong>-{{ q.discountPercent }} %</strong></div>
                      }
                      <div class="net"><span>{{ 'À payer' | t }}</span><strong>{{ q.costCredits | num }} cr.</strong></div>
                      <div><span>{{ 'Valable jusqu’au' | t }}</span><strong>{{ q.periodEnd | date }}</strong></div>
                    }
                    <div><span>{{ 'Tes crédits après' | t }}</span><strong>{{ s.creditBalance - q.costCredits | num }} cr.</strong></div>
                  </div>
                  @if (q.action === 'SUBSCRIBE') {
                    <div class="promo stacked">
                      <span class="input-box">
                        <input type="text" name="promo" [(ngModel)]="promoCode" autocapitalize="characters" maxlength="30"
                               [placeholder]="'Code promo (facultatif)' | t" />
                      </span>
                      <button class="btn3d cream block" type="button" [disabled]="busy() || !promoCode.trim()" (click)="applyPromo(q)">{{ 'Appliquer' | t }}</button>
                    </div>
                  }
                  @if (s.creditBalance < q.costCredits) {
                    <div class="alert-box">{{ 'Il te manque {n} crédits.' | t: { n: q.costCredits - s.creditBalance } }}</div>
                    <button class="btn3d green block" type="button" (click)="nav.navigateForward('/portefeuille/recharger')">
                      <raf-icon name="coin" [size]="24" /> {{ 'Recharger' | t }}
                    </button>
                  }
                }
                @if (error(); as message) {
                  <div class="alert-box">{{ message }}</div>
                }
                @if (q.action === 'DOWNGRADE' || s.creditBalance >= q.costCredits) {
                  <button class="btn3d orange block" type="button" [disabled]="busy()" (click)="confirm(q)">
                    {{ (busy() ? 'Un instant…' : 'Confirmer') | t }}
                  </button>
                }
                <div class="links">
                  <button class="link-btn ink" type="button" [disabled]="busy()" (click)="selected.set(null)">{{ 'Annuler' | t }}</button>
                </div>
              </section>
            }

            <!-- Code de jours offerts -->
            <section class="panel panel-with-ribbon code">
              <div class="ribbon green">{{ 'J’ai un code' | t }}</div>
              <p class="muted small">{{ 'Un code de jours offerts s’utilise ici. Un code de réduction se saisit au moment de payer un plan.' | t }}</p>
              <div class="promo stacked">
                <span class="input-box">
                  <input type="text" name="days-code" [(ngModel)]="daysCode" autocapitalize="characters" maxlength="30"
                         [placeholder]="'Ton code' | t" />
                </span>
                <button class="btn3d green block" type="button" [disabled]="busy() || !daysCode.trim()" (click)="redeem()">{{ 'Utiliser' | t }}</button>
              </div>
            </section>

            <ul class="fine muted small">
              <li>{{ 'Payé avec tes crédits, pour {n} jours.' | t: { n: s.periodDays } }}</li>
              <li>{{ 'Monter de plan est immédiat ; descendre se fait à l’échéance. Rien n’est jamais remboursé.' | t }}</li>
              <li>{{ 'Seules les parties commencées pendant l’abonnement comptent pour la chasse aux clés.' | t }}</li>
              <li>{{ 'Si l’abonnement s’arrête, tes clés sont gardées mais en pause jusqu’à ton retour.' | t }}</li>
              <li>{{ 'Les quiz de groupe ne changent pas.' | t }}</li>
            </ul>
          }
        } @else {
          <div class="skeleton" style="height: 320px"></div>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .current {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 16px;
      margin-bottom: 14px;
      .label { font-size: 13px; font-weight: 800; color: var(--raf-ink-soft); }
      .name { font-family: var(--raf-font-display); font-size: 26px; display: flex; align-items: center; gap: 8px; }
    }
    .grow { flex: 1; min-width: 0; }
    .small { font-size: 13px; }
    .renew { margin-bottom: 18px; display: grid; gap: 10px; }
    .renew .alert-box { align-items: center; justify-content: space-between; }
    .plans { display: grid; gap: 14px; margin-bottom: 18px; }
    .plan {
      display: grid;
      gap: 12px;
      header { display: flex; align-items: center; gap: 10px; }
      .name { flex: 1; min-width: 0; display: grid; justify-items: start; gap: 4px; }
      h3 { margin: 0; font-size: 22px; }
      .price { font-family: var(--raf-font-display); font-size: 20px; text-align: right; }
      .price-amount { display: inline-flex; align-items: center; gap: 4px; }
      .price small { display: block; font-family: var(--raf-font); font-size: 12px; font-weight: 800; color: var(--raf-ink-soft); }
      ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
      li { display: flex; align-items: flex-start; gap: 8px; font-weight: 700; line-height: 1.4; }
      li.off { color: var(--raf-ink-soft); }
      .state { text-align: center; font-weight: 800; color: var(--raf-ink-soft); padding: 8px; }
      /* Plan en cours : coche verte dans un cercle, a cote de « Ton plan actuel ». */
      .state.current { display: flex; align-items: center; justify-content: center; gap: 8px; color: #1f8a43; }
      .check-circle {
        display: inline-grid;
        place-items: center;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: linear-gradient(180deg, #5fdc85, #2fb45a);
        border: 2px solid #fff;
        box-shadow: 0 2px 0 #1f8a43;
      }
    }
    .plan.top { box-shadow: 0 0 0 3px #ffc845, 0 6px 0 #d4a017; }
    .confirm { display: grid; gap: 12px; margin-bottom: 18px; }
    .recap {
      display: grid;
      gap: 6px;
      div { display: flex; justify-content: space-between; gap: 10px; font-weight: 700; }
      .net { font-size: 18px; }
      .hint-row { font-size: 13px; color: var(--raf-ink-soft); }
      .striked { text-decoration: line-through; color: var(--raf-ink-soft); }
    }
    .promo { display: flex; gap: 8px; align-items: center; .input-box { flex: 1; } }
    /* « J'ai un code » : champ puis bouton dessous, tous deux sur toute la largeur. */
    .promo.stacked { flex-direction: column; align-items: stretch; gap: 10px; .input-box { flex: none; } }
    .links { text-align: center; }
    .code { display: grid; gap: 10px; margin-bottom: 18px; }
    .fine { display: grid; gap: 6px; padding-left: 18px; margin: 0 0 24px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionPage {
  private readonly apiService = inject(ApiService);
  private readonly feedback = inject(FeedbackService);
  private readonly playerState = inject(PlayerStateService);
  private readonly fx = inject(FxService);
  private readonly subscription = inject(SubscriptionStateService);
  protected readonly nav = inject(NavController);

  protected readonly status = this.subscription.status;
  protected readonly selected = signal<SubscriptionQuote | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly maxRank = computed(() => Math.max(0, ...(this.status()?.plans ?? []).map((q) => q.plan.rank)));
  protected promoCode = '';
  protected daysCode = '';

  constructor() {
    void this.subscription.refresh();
  }

  async refresh(event: RefresherCustomEvent): Promise<void> {
    await Promise.all([this.subscription.refresh(), this.playerState.refreshWallet()]);
    await event.target.complete();
  }

  protected icon(plan: SubscriptionPlan): string {
    return plan.rank === 0 ? 'user' : plan.rank === this.maxRank() ? 'crown' : 'key';
  }

  protected hints(plan: SubscriptionPlan): string {
    return plan.hintLevel >= 3 ? 'Les 3 indices de chaque clé'
      : plan.hintLevel === 2 ? '2 indices par clé'
      : 'L’indice public de chaque clé';
  }

  protected actionLabel(q: SubscriptionQuote): string {
    switch (q.action) {
      case 'SUBSCRIBE':
        return 'Choisir · {n} cr.';
      case 'UPGRADE':
        return 'Passer au plan {plan} · {n} cr.';
      default:
        return q.plan.code === 'FREE' ? 'Revenir au Gratuit à l’échéance' : 'Passer au plan {plan} à l’échéance';
    }
  }

  protected choose(q: SubscriptionQuote): void {
    this.feedback.tap();
    this.error.set(null);
    this.promoCode = '';
    this.selected.set(q);
    setTimeout(() => document.getElementById('confirm')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  }

  protected async applyPromo(q: SubscriptionQuote): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.selected.set(await firstValueFrom(this.apiService.subscriptionQuote(q.plan.code, this.promoCode.trim())));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async confirm(q: SubscriptionQuote): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const status = await firstValueFrom(this.apiService.subscribe(q.plan.code, q.promoCode));
      const downgrade = q.action === 'DOWNGRADE';
      this.done(status, downgrade
        ? t('C’est noté : le changement se fera à l’échéance.')
        : t('Bienvenue au plan {plan} !', { plan: q.plan.name }));
      if (!downgrade) {
        // Nouveau plan : fanfare, confettis et vibration forte.
        this.feedback.celebrate('levelup', 'heavy');
        void this.fx.confetti(null, 150);
      }
    } catch (e) {
      this.error.set(errorMessage(e));
      this.busy.set(false);
    }
  }

  protected async setAutoRenew(on: boolean): Promise<void> {
    await this.run(this.apiService.setAutoRenew(on),
      on ? t('Renouvellement automatique allumé.') : t('Renouvellement automatique coupé.'));
  }

  protected async cancelDowngrade(): Promise<void> {
    await this.run(this.apiService.cancelDowngrade(), t('Tu gardes ton plan actuel.'));
  }

  protected async redeem(): Promise<void> {
    if (await this.run(this.apiService.redeemPromo(this.daysCode.trim()), t('Code utilisé : jours offerts ajoutés !'))) {
      this.daysCode = '';
    }
  }

  private async run(request: ReturnType<ApiService['subscription']>, message: string): Promise<boolean> {
    this.busy.set(true);
    try {
      this.done(await firstValueFrom(request), message);
      return true;
    } catch (e) {
      this.busy.set(false);
      await this.feedback.error(e);
      void this.subscription.refresh();
      return false;
    }
  }

  private done(status: SubscriptionStatus, message: string): void {
    this.subscription.set(status);
    this.selected.set(null);
    this.busy.set(false);
    void this.playerState.refreshWallet();
    void this.feedback.success(message);
  }
}
