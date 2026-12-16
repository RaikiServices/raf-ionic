import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { IonModal, NavController } from '@ionic/angular/standalone';
import { filter, firstValueFrom, map } from 'rxjs';

import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { GuideService } from '../core/guides/guide.service';
import { TPipe, t } from '../core/i18n';
import { InvitesService } from '../core/invites.service';
import { FirstSoloInviteChannel } from '../core/models';
import { PopupGateService } from '../core/popup-gate.service';
import { IconComponent } from './icon.component';
import { closeModal } from './modal';

/** Textes par defaut : les memes que ceux du backend (FirstSoloInviteService), traduits par t(). */
export const DEFAULT_TITLE = "Ton premier quiz solo t'attend";
export const DEFAULT_BODY = 'Lance ta première partie sur « {titre} » et teste tes connaissances. {offert}';
export const DEFAULT_BUTTON = 'Jouer maintenant';

/**
 * Ecrans ou la fenetre attend : partie en cours, fiche d'un quiz, confirmation de l'email,
 * suppression du compte, ecrans d'accueil sans compte.
 */
const QUIET_ROUTES = [
  /^\/quiz\//,
  /^\/verification-email/,
  /^\/profil\/supprimer/,
  /^\/(bienvenue|connexion|inscription)/,
];

/** Lien de l'email ou du push : /quiz/12?invitation=email. */
const CLICK_PARAM = /[?&]invitation=(email|push)\b/;

/*
 * Invitation au premier quiz solo.
 *
 * Un joueur dont l'email est verifie et qui n'a jamais joue en solo voit une fenetre qui
 * lui propose un quiz (choisi au back-office ou tire au sort), des la verification de son
 * email. Fermee, elle revient apres le delai du back-office, jusqu'au nombre maximum
 * d'affichages : c'est le serveur qui decide (waitSeconds), l'app ne fait qu'attendre.
 *
 * Une fenetre a la fois : elle attend son tour parmi les invitations (InvitesService, ordre
 * du back-office), la fin du guide de demarrage et des messages de l'equipe (le rappel de
 * l'email ne concerne que les emails non verifies).
 */
@Component({
  selector: 'raf-first-solo-invite',
  imports: [TPipe, IonModal, IconComponent],
  template: `
    <ion-modal class="raf-popup" [isOpen]="open()" [backdropDismiss]="false" (didDismiss)="dismissed()">
      <ng-template>
        @if (invite(); as i) {
          <div class="panel popup">
            <button class="popup-close" type="button" [attr.aria-label]="'Plus tard' | t" (click)="later()">
              <raf-icon name="close" [size]="22" />
            </button>
            <div class="ribbon gold">{{ 'Premier quiz solo' | t }}</div>
            @if (i.bannerUrl) {
              <img class="banner" [src]="i.bannerUrl" alt="" />
            } @else {
              <div class="popup-art">
                <raf-icon class="float" name="trophy" [size]="84" />
              </div>
            }
            <h2 class="title">{{ title() }}</h2>
            <p class="body">{{ body() }}</p>

            <!-- Mode abonnement : ni prix ni prime, ces notions n'existent plus en solo. -->
            @if (!i.subscription) {
              <div class="facts">
                <span class="fact">
                  <raf-icon name="ticket" [size]="18" />
                  @if (i.firstFree) {
                    {{ '1re partie offerte' | t }}
                  } @else if (i.free) {
                    {{ 'Partie gratuite' | t }}
                  } @else {
                    {{ (i.priceCredits > 1 ? '{n} crédits' : '{n} crédit') | t: { n: i.priceCredits } }}
                  }
                </span>
                @if (i.prizeHtg) {
                  <span class="fact">
                    <raf-icon name="trophy" [size]="18" /> {{ 'Sans-faute : {n} HTG' | t: { n: i.prizeHtg } }}
                  </span>
                }
              </div>
            }

            <button class="btn3d green block" type="button" [disabled]="busy()" (click)="play()">
              <raf-icon name="play" [size]="24" /> {{ button() }}
            </button>
            <button class="link-btn ink later" type="button" [disabled]="busy()" (click)="later()">{{ 'Plus tard' | t }}</button>
          </div>
        }
      </ng-template>
    </ion-modal>
  `,
  styles: `
    .popup { margin-top: 30px; padding-top: 26px; }
    .popup-art { display: grid; place-items: center; margin: 4px 0 10px; }
    .banner {
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      border-radius: 16px;
      margin: 4px 0 12px;
    }
    .title { text-align: center; font-weight: 900; font-size: 20px; line-height: 1.2; margin: 0 0 8px; }
    .body {
      text-align: center;
      font-weight: 700;
      font-size: 15px;
      line-height: 1.4;
      margin: 0 0 12px;
      overflow-wrap: anywhere;
    }
    .facts { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 0 0 16px; }
    .fact {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--raf-p100, #fff3dc);
      font-weight: 800;
      font-size: 13px;
    }
    .later { display: block; margin: 12px auto 0; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FirstSoloInviteComponent {
  private readonly auth = inject(AuthService);
  private readonly apiService = inject(ApiService);
  private readonly invites = inject(InvitesService);
  private readonly nav = inject(NavController);
  private readonly router = inject(Router);
  private readonly guides = inject(GuideService);
  private readonly gate = inject(PopupGateService);
  private readonly modal = viewChild(IonModal);

  protected readonly invite = this.invites.firstSolo;
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  /** Le joueur a choisi de jouer : la fermeture n'est pas un refus. */
  private playing = false;

  protected readonly title = computed(() => this.render(this.invite()?.title ?? t(DEFAULT_TITLE)));
  protected readonly body = computed(() => this.render(this.invite()?.body ?? t(DEFAULT_BODY)));
  protected readonly button = computed(() => this.render(this.invite()?.button ?? t(DEFAULT_BUTTON)));

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  private readonly quiet = computed(() => QUIET_ROUTES.some((r) => r.test(this.url())));
  private readonly verified = computed(() => {
    const user = this.auth.user();
    return user !== null && user.emailVerified;
  });

  constructor() {
    // Son tour (ordre des invitations), apres le guide de demarrage et les messages de l'equipe.
    effect(() => {
      if (this.invites.turn() === 'FIRST_SOLO' && this.invite() && !this.open() && !this.quiet()
          && !this.guides.holdsReminders() && !this.gate.announcement()) {
        void this.show();
      }
    });

    // Deconnexion ou email plus verifie : la fenetre se ferme.
    effect(() => {
      if (!this.verified() && this.open()) {
        void closeModal(this.open, this.modal());
      }
    });

    // Lien de l'email ou du push ouvert : le clic est compte.
    effect(() => {
      const match = CLICK_PARAM.exec(this.url());
      if (match && this.verified()) {
        this.track(match[1].toUpperCase() as FirstSoloInviteChannel);
      }
    });
  }

  protected async play(): Promise<void> {
    const invite = this.invite();
    if (!invite) {
      return;
    }
    this.busy.set(true);
    this.playing = true;
    try {
      this.track('POPUP');
      await closeModal(this.open, this.modal());
      await this.nav.navigateForward(`/quiz/${invite.quizId}`);
    } finally {
      this.busy.set(false);
    }
  }

  protected later(): void {
    void closeModal(this.open, this.modal());
  }

  /** Fenetre fermee : refus (le delai de reapparition commence) sauf si le joueur va jouer. */
  protected async dismissed(): Promise<void> {
    this.open.set(false);
    if (this.playing) {
      this.playing = false;
    } else if (this.verified()) {
      try {
        await firstValueFrom(this.apiService.firstSoloInviteDismissed());
      } catch {
        // Hors ligne : le delai partira du dernier affichage.
      }
    }
    this.invites.markClosed('FIRST_SOLO');
  }

  private async show(): Promise<void> {
    const invite = this.invite();
    if (!invite) {
      return;
    }
    this.invites.markOpened('FIRST_SOLO');
    this.open.set(true);
    try {
      await firstValueFrom(this.apiService.firstSoloInviteShown(invite.quizId));
    } catch {
      // Hors ligne : l'affichage n'est pas compte, la fenetre reviendra.
    }
  }

  private track(channel: FirstSoloInviteChannel): void {
    this.apiService.firstSoloInviteClicked(channel).subscribe({ error: () => undefined });
  }

  /** Remplace les variables, dans la langue de l'app ; une variable vide ne laisse pas d'espace double. */
  private render(template: string): string {
    const i = this.invite();
    if (!i) {
      return template;
    }
    const values: Record<string, string> = {
      titre: i.quizTitle,
      prenom: i.firstName ?? '',
      // Mode abonnement : {prix} et {prime} restent vides.
      prix: i.subscription ? '' : i.free ? t('gratuit') : t(i.priceCredits > 1 ? '{n} crédits' : '{n} crédit', { n: i.priceCredits }),
      prime: !i.subscription && i.prizeHtg ? `${i.prizeHtg} HTG` : '',
      offert: i.firstFree ? t('Ta première partie est offerte !') : '',
    };
    return template
      .replace(/\{([^{}]*)\}/g, (match, name: string) => values[name.trim().toLowerCase()] ?? match)
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }
}
