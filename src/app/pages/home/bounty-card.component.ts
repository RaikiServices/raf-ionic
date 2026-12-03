import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TPipe } from '../../core/i18n';
import { Hunt } from '../../core/models';
import { IconComponent } from '../../ui/icon.component';
import { NumPipe } from '../../ui/pipes';
import { KeyMedalComponent } from '../../ui/key-medal.component';

/** La chasse aux cles dans l'Actualite : prime, cles du joueur, acces a l'ecran complet. */
@Component({
  selector: 'raf-bounty-card',
  imports: [TPipe, RouterLink, IconComponent, NumPipe, KeyMedalComponent],
  template: `
    @if (hunt(); as h) {
      @if (h.bounty; as b) {
        <section class="panel panel-with-ribbon card" data-guide="bounty-card">
          <div class="ribbon gold">{{ h.name | t }}</div>
          @if (b.status === 'RUNNING') {
            <p class="sub">{{ h.subtitle | t }}</p>
            <div class="amount"><raf-icon name="chest" [size]="44" /> {{ b.amountHtg | num }} HTG</div>
            <div class="keys">
              @for (k of b.keys; track k.position) {
                <raf-key-medal [color]="k.color" [owned]="k.foundByMe" [label]="k.name" />
              }
            </div>
            <div class="mine">{{ 'Tes clés : {n}/{total}' | t: { n: b.myKeys, total: b.keys.length } }}</div>
          } @else {
            <p class="sub">{{ 'Chasse terminée ! Gagnant : {nom}' | t: { nom: b.winnerName ?? '' } }}</p>
            <div class="amount"><raf-icon name="crown" [size]="44" /> {{ b.amountHtg | num }} HTG</div>
          }
          <a class="btn3d block" routerLink="/chasse">{{ 'Voir la chasse' | t }}</a>
        </section>
      }
    }
  `,
  styles: `
    :host { display: block; }
    .card { margin-top: 30px; margin-bottom: 8px; text-align: center; }
    .sub { margin: 4px 0 8px; font-weight: 800; color: var(--raf-ink-soft); overflow-wrap: anywhere; }
    .amount { display: flex; align-items: center; justify-content: center; gap: 8px; font-family: var(--raf-font-display); font-size: clamp(26px, 7vw, 34px); }
    .keys { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 12px 0 6px; }
    .mine { margin-bottom: 12px; font-weight: 900; }
    a { text-decoration: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BountyCardComponent {
  readonly hunt = input.required<Hunt>();
}
