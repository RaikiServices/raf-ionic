import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { IconComponent } from './icon.component';
import { TPipe } from '../core/i18n';

/**
 * « Tu voulais dire jean@gmail.com ? », sous un champ email (voir core/email-typo.ts).
 * La page decide quand l'afficher : en quittant le champ et a l'envoi du formulaire,
 * pas pendant la saisie (« jean@gmail » serait signale avant d'avoir tape « .com »).
 */
@Component({
  selector: 'raf-email-suggestion',
  imports: [TPipe, IconComponent],
  template: `
    <div class="alert-box warn suggestion pop-in" role="alert">
      <raf-icon name="warning" [size]="26" />
      <div class="grow">
        <div>{{ 'Tu voulais dire' | t }}</div>
        <strong>{{ suggestion() }}</strong> ?
        <div class="actions">
          <button class="btn3d green" type="button" (click)="accept.emit(suggestion())">{{ 'Oui, corriger' | t }}</button>
          <button class="btn3d blue" type="button" (click)="keep.emit()">{{ "Non, c'est bon" | t }}</button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .suggestion { margin: 8px 0 0; }
    .grow { flex: 1; min-width: 0; }
    strong { overflow-wrap: anywhere; font-size: 16px; }
    .actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-top: 10px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmailSuggestionComponent {
  readonly suggestion = input.required<string>();
  readonly accept = output<string>();
  readonly keep = output<void>();
}
