import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Cle de la chasse, a sa couleur ; pas encore trouvee : grisee. */
@Component({
  selector: 'raf-key-medal',
  template: `
    <svg viewBox="0 0 48 48" [attr.width]="size()" [attr.height]="size()" role="img" [attr.aria-label]="label()"
         [class.missing]="!owned()">
      <g fill="none" stroke="#4a2f12" stroke-linecap="round" stroke-linejoin="round">
        <path d="M25 24h18M37 24v8M42 24v6" stroke-width="9" />
        <circle cx="16" cy="24" r="9" stroke-width="10" />
        <path d="M25 24h18M37 24v8M42 24v6" [attr.stroke]="color()" stroke-width="4.5" />
        <circle cx="16" cy="24" r="9" [attr.stroke]="color()" stroke-width="5.5" />
      </g>
    </svg>
  `,
  styles: `
    :host { display: inline-flex; line-height: 0; flex: none; }
    .missing { opacity: 0.3; filter: grayscale(1); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KeyMedalComponent {
  readonly color = input.required<string>();
  readonly owned = input(true);
  readonly label = input('');
  readonly size = input(38);
}
