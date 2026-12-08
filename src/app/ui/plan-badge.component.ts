import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { SubscriptionStateService } from '../core/subscription-state.service';

/**
 * Badge du plan payant d'un joueur (mode abonnement) : a cote de son nom dans les classements,
 * les commentaires, le profil et la barre du haut. Rien pour le plan Gratuit ou sans code.
 */
@Component({
  selector: 'raf-plan-badge',
  template: `
    @if (name(); as text) {
      <span class="plan-badge" [class.top]="rank() >= 2" [attr.title]="text">{{ compact() ? text.charAt(0) : text }}</span>
    }
  `,
  styles: `
    :host { display: inline-flex; vertical-align: middle; }
    .plan-badge {
      display: inline-flex;
      align-items: center;
      padding: 1px 8px;
      border-radius: 999px;
      border: 2px solid #fff;
      background: linear-gradient(180deg, #8fd3ff, #2f8fe0);
      box-shadow: 0 2px 0 #1d5f9e;
      color: #fff;
      font-family: var(--raf-font);
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.02em;
      line-height: 1.5;
      white-space: nowrap;
      text-transform: uppercase;
    }
    .plan-badge.top {
      background: linear-gradient(180deg, #ffe07a, #f0a500);
      box-shadow: 0 2px 0 #b47a00;
      color: #5a3500;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanBadgeComponent {
  private readonly subscription = inject(SubscriptionStateService);

  readonly code = input<string | null | undefined>(null);
  /** Initiale seulement (barre du haut). */
  readonly compact = input(false);

  protected readonly name = computed(() => {
    const code = this.code();
    return code && code !== 'FREE' ? this.subscription.planName(code) : null;
  });
  protected readonly rank = computed(() => this.subscription.planRank(this.code()));
}
