import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { NavController } from '@ionic/angular/standalone';

import { TPipe } from '../core/i18n';
import { PracticeOffer } from '../core/models';
import { IconComponent } from './icon.component';

/**
 * Freemium : le quiz solo payant relie a un sujet d'entrainement, propose quand les
 * entrainements du jour sont epuises. Met en avant ce que le gratuit ne donne pas : un vrai
 * gain, le classement et les cles, et le cashback a une erreur.
 */
@Component({
  selector: 'raf-practice-offer',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let o = offer();
    <section class="offer slide-up">
      <div class="head">
        <raf-icon name="flame" [size]="30" />
        <div>
          <div class="kicker">{{ 'Prêt pour le vrai défi ?' | t }}</div>
          <div class="title">{{ o.title }}</div>
        </div>
      </div>
      <ul>
        <li>
          <raf-icon name="cash" [size]="22" />
          @if (o.soloPrizeHtg) {
            {{ 'Un sans-faute rapporte {n} HTG' | t: { n: o.soloPrizeHtg } }}
          } @else {
            {{ 'Un sans-faute rapporte de vraies gourdes' | t }}
          }
        </li>
        <li><raf-icon name="trophy" [size]="22" /> {{ 'Classement solo et clés de la chasse' | t }}</li>
        @if (o.cashbackPercent) {
          <li><raf-icon name="coin" [size]="22" /> {{ 'Une seule erreur : {n} % de ta partie rendus' | t: { n: o.cashbackPercent } }}</li>
        }
      </ul>
      <button class="btn3d block" type="button" (click)="play()">
        <raf-icon name="play" [size]="22" />
        {{ (o.ticketPriceCredits > 1 ? 'Jouer pour {n} crédits' : 'Jouer pour {n} crédit') | t: { n: o.ticketPriceCredits } }}
      </button>
    </section>
  `,
  styles: `
    :host { display: block; }
    .offer {
      padding: 14px;
      border-radius: 22px;
      background: linear-gradient(180deg, #fff7e0, #ffe2a8);
      border: 3px solid #ffb627;
      box-shadow: inset 0 0 0 2px #fff, 0 5px 0 #d98a00;
      color: var(--raf-ink);
      text-align: left;
    }
    .head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
    .kicker { font-weight: 900; font-size: 13px; color: #b35c00; }
    .title { font-family: var(--raf-font-display); font-size: 19px; line-height: 1.1; overflow-wrap: anywhere; }
    ul { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; }
    li { display: flex; align-items: center; gap: 8px; font-weight: 800; font-size: 14px; }
  `,
})
export class PracticeOfferComponent {
  private readonly nav = inject(NavController);

  readonly offer = input.required<PracticeOffer>();

  protected play(): void {
    void this.nav.navigateForward(['/quiz', this.offer().quizId]);
  }
}
