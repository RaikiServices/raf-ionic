import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NavController } from '@ionic/angular/standalone';

import { TPipe } from '../core/i18n';
import { SubscriptionStateService } from '../core/subscription-state.service';
import { IconComponent } from './icon.component';
import { DatePipe } from './pipes';

/**
 * Raccourci vers « Mon abonnement » (mode abonnement seulement), sur l'Actualite et la Chasse
 * aux Cles. Plan Gratuit : invitation a s'abonner ; abonne : son plan et son echeance.
 * {@code context} « hunt » : texte centre sur les cles (bandeau de la Chasse).
 */
@Component({
  selector: 'raf-subscription-card',
  imports: [TPipe, IconComponent, DatePipe],
  template: `
    @if (subscription.enabled() && subscription.status(); as s) {
      @if (subscription.paidPlan(); as plan) {
        @if (context() !== 'hunt' || !plan.bounty) {
          <button class="sub-card mine pop-in" type="button" data-guide="subscription-card" (click)="open()">
            <raf-icon name="crown" [size]="40" />
            <span class="body">
              <strong>{{ 'Plan {plan}' | t: { plan: plan.name } }}</strong>
              @if (s.current.periodEnd) {
                <span>{{ (s.current.autoRenew ? 'Renouvelé le {date}' : 'Jusqu’au {date}') | t: { date: s.current.periodEnd | date } }}</span>
              }
            </span>
            <raf-icon name="chevron" [size]="22" />
          </button>
        }
      } @else {
        <button class="sub-card offer pop-in" type="button" data-guide="subscription-card" (click)="open()">
          <raf-icon class="float" [name]="context() === 'hunt' ? 'key' : 'crown'" [size]="44" />
          <span class="body">
            @if (context() === 'hunt') {
              <strong>{{ 'La chasse aux clés est réservée aux abonnés' | t }}</strong>
              <span>{{ 'Abonne-toi : tes sans-faute en solo récoltent les clés de la prime.' | t }}</span>
            } @else {
              <strong>{{ 'Passe à la vitesse supérieure' | t }}</strong>
              <span>{{ 'Plus de parties solo par jour, la chasse aux clés et des indices en plus.' | t }}</span>
            }
          </span>
          <span class="btn3d gold block">{{ 'Voir' | t }}</span>
        </button>
      }
    }
  `,
  styles: `
    :host { display: block; }
    /* Offre : icone, texte, puis bouton sur toute la largeur (lisible sur petit ecran). */
    .sub-card.offer { flex-wrap: wrap; }
    .sub-card.offer .body { flex: 1 1 0; min-width: 0; }
    .sub-card.offer .btn3d { flex: 1 0 100%; }
    .sub-card {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0 0 16px;
      padding: 14px;
      border-radius: 22px;
      border: 3px solid #fff;
      background: linear-gradient(180deg, #fff4cf, #ffd978);
      box-shadow: 0 5px 0 #d4a017, 0 12px 24px rgba(184, 120, 0, 0.18);
      color: var(--raf-ink);
      text-align: left;
      cursor: pointer;
    }
    .sub-card.mine { background: linear-gradient(180deg, #fffaf0, #ffe9b8); }
    .body { flex: 1; min-width: 0; display: grid; gap: 2px; }
    strong { font-size: 16px; font-weight: 900; }
    .body span { font-size: 13px; font-weight: 700; color: var(--raf-ink-soft); line-height: 1.35; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionCardComponent {
  protected readonly subscription = inject(SubscriptionStateService);
  private readonly nav = inject(NavController);

  readonly context = input<'news' | 'hunt'>('news');

  protected open(): void {
    void this.nav.navigateForward('/abonnement');
  }
}
