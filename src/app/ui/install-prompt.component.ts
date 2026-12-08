import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { IonModal } from '@ionic/angular/standalone';
import { filter, map } from 'rxjs';

import { AuthService } from '../core/auth.service';
import { FeedbackService } from '../core/feedback.service';
import { InstallService } from '../core/install.service';
import { TPipe, t } from '../core/i18n';
import { IconComponent } from './icon.component';
import { closeModal } from './modal';

/** Attente sur l'accueil avant de proposer l'installation (laisse l'ecran s'afficher). */
const DELAY_MS = 2500;

/*
 * Popup « Installe RAF » (Android uniquement).
 *
 * Propose sur l'accueil, a un moment calme : joueur connecte, email confirme (sinon
 * c'est le rappel d'email qui s'affiche), au moins une partie terminee sur l'appareil,
 * aucune autre fenetre ouverte, et Chrome pret a ouvrir sa propre fenetre d'installation.
 * « Installer » ouvre cette fenetre de Chrome ; « Plus tard » ou un refus dans Chrome
 * repousse le popup de 7 jours. Une fois l'app installee, il ne revient plus.
 */
@Component({
  selector: 'raf-install-prompt',
  imports: [TPipe, IonModal, IconComponent],
  template: `
    <ion-modal class="raf-popup" [isOpen]="open()" [backdropDismiss]="false">
      <ng-template>
        <div class="panel popup">
          <button class="popup-close" type="button" [attr.aria-label]="'Plus tard' | t" (click)="later()">
            <raf-icon name="close" [size]="22" />
          </button>
          <div class="ribbon green">{{ 'Installe RAF' | t }}</div>
          <div class="popup-art">
            <raf-icon class="float" name="device" [size]="88" />
          </div>
          <p class="lead">{{ 'Garde RAF sur ton écran d’accueil' | t }}</p>
          <ul class="perks">
            <li><raf-icon name="play" [size]="20" /> {{ 'Ouvre RAF en un geste, en plein écran' | t }}</li>
            <li><raf-icon name="bell" [size]="20" /> {{ 'Reçois les alertes des nouveaux quiz' | t }}</li>
            <li><raf-icon name="check" [size]="20" /> {{ 'Gratuit, léger et sans passer par le Play Store' | t }}</li>
          </ul>
          <button class="btn3d green block" type="button" (click)="installNow()">{{ 'Installer' | t }}</button>
          <button class="link-btn ink later" type="button" (click)="later()">{{ 'Plus tard' | t }}</button>
        </div>
      </ng-template>
    </ion-modal>
  `,
  styles: `
    .popup { margin-top: 30px; padding-top: 26px; }
    .popup-art { display: grid; place-items: center; margin: 4px 0 10px; }
    .lead { text-align: center; font-weight: 900; font-size: 17px; margin: 0 0 12px; }
    .perks { list-style: none; padding: 0; margin: 0 0 16px; display: grid; gap: 8px; }
    .perks li { display: flex; gap: 10px; align-items: center; font-weight: 700; font-size: 14px; line-height: 1.35; }
    .perks raf-icon { flex: none; padding: 4px; border-radius: 50%; background: var(--raf-primary); }
    .later { display: block; margin: 12px auto 0; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstallPromptComponent {
  private readonly auth = inject(AuthService);
  private readonly install = inject(InstallService);
  private readonly feedback = inject(FeedbackService);
  private readonly router = inject(Router);
  private readonly modal = viewChild(IonModal);

  protected readonly open = signal(false);
  /** Deja propose pendant cette visite : une seule fois par ouverture de l'app. */
  private shown = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  constructor() {
    // Relance a chaque arrivee sur l'accueil, et quand Chrome devient pret (son
    // evenement peut arriver apres le chargement).
    effect(() => {
      const onHome = this.url().startsWith('/accueil');
      const ready = this.install.mode() === 'prompt' && this.auth.isLoggedIn();
      clearTimeout(this.timer);
      if (onHome && ready && !this.shown) {
        this.timer = setTimeout(() => this.maybeOpen(), DELAY_MS);
      }
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  private maybeOpen(): void {
    const user = this.auth.user();
    const otherPopup = document.querySelector('ion-modal.show-modal, ion-alert, .driver-popover');
    if (this.shown || !user?.emailVerified || otherPopup || !this.router.url.startsWith('/accueil') || !this.install.canOfferAndroid()) {
      return;
    }
    this.shown = true;
    this.open.set(true);
  }

  protected async installNow(): Promise<void> {
    // La fenetre de Chrome doit s'ouvrir dans le geste du joueur : appelee avant toute attente.
    const choice = this.install.prompt();
    await closeModal(this.open, this.modal());
    if (await choice) {
      await this.feedback.success(t('RAF est installée ! Retrouve-la sur ton écran d’accueil.'));
    } else {
      this.install.later();
    }
  }

  protected async later(): Promise<void> {
    this.install.later();
    await closeModal(this.open, this.modal());
  }
}
