import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { App } from '@capacitor/app';
import { IonModal, NavController } from '@ionic/angular/standalone';
import { filter, firstValueFrom, map } from 'rxjs';

import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { GuideService } from '../core/guides/guide.service';
import { TPipe, t } from '../core/i18n';
import { FirstSoloInvite, FirstSoloInviteChannel } from '../core/models';
import { PopupGateService } from '../core/popup-gate.service';
import { IconComponent } from './icon.component';
import { closeModal } from './modal';

/** Textes par defaut : les memes que ceux du backend (FirstSoloInviteService), traduits par t(). */
export const DEFAULT_TITLE = "Ton premier quiz solo t'attend";
export const DEFAULT_BODY = 'Lance ta première partie sur « {titre} » et teste tes connaissances. {offert}';
export const DEFAULT_BUTTON = 'Jouer maintenant';

/** Nouvelle demande quand le joueur n'est pas (encore) concerne : invitation activee, quiz ouvert... */
const RECHECK_MS = 10 * 60_000;
/** Un delai long est decoupe : un reglage change au back-office s'applique en 10 minutes au plus. */
const MAX_TIMER_MS = RECHECK_MS;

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
 * Une fenetre a la fois : elle attend la fin du guide de demarrage et des messages de
 * l'equipe (le rappel de l'email ne concerne que les emails non verifies).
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
  private readonly nav = inject(NavController);
  private readonly router = inject(Router);
  private readonly guides = inject(GuideService);
  private readonly gate = inject(PopupGateService);
  private readonly modal = viewChild(IonModal);

  protected readonly invite = signal<FirstSoloInvite | null>(null);
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  /** L'invitation est due : la fenetre s'ouvre des que l'ecran et les autres fenetres le permettent. */
  private readonly due = signal(false);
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

  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Email verifie (a l'instant ou a la connexion) : l'invitation est demandee aussitot.
    effect(() => {
      if (this.verified()) {
        void this.check();
      } else {
        this.stop();
      }
    });

    // Une fenetre a la fois : apres le guide de demarrage et les messages de l'equipe.
    effect(() => {
      if (this.due() && this.invite() && !this.open() && !this.quiet() && !this.guides.holdsReminders()
          && !this.gate.announcement()) {
        void this.show();
      }
    });

    // Lien de l'email ou du push ouvert : le clic est compte.
    effect(() => {
      const match = CLICK_PARAM.exec(this.url());
      if (match && this.verified()) {
        this.track(match[1].toUpperCase() as FirstSoloInviteChannel);
      }
    });

    void App.addListener('appStateChange', ({ isActive }) => {
      if (isActive && this.verified() && !this.open()) {
        void this.check();
      }
    });

    inject(DestroyRef).onDestroy(() => this.cancel());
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
    this.due.set(false);
    if (this.playing) {
      this.playing = false;
      this.schedule(RECHECK_MS);
      return;
    }
    try {
      await firstValueFrom(this.apiService.firstSoloInviteDismissed());
    } catch {
      // Hors ligne : le delai partira du dernier affichage.
    }
    void this.check();
  }

  private async show(): Promise<void> {
    const invite = this.invite();
    if (!invite) {
      return;
    }
    this.due.set(false);
    this.open.set(true);
    try {
      await firstValueFrom(this.apiService.firstSoloInviteShown(invite.quizId));
    } catch {
      // Hors ligne : l'affichage n'est pas compte, la fenetre reviendra.
    }
  }

  /** Demande au serveur l'invitation et quand l'afficher. */
  private async check(): Promise<void> {
    this.cancel();
    if (!this.verified()) {
      return;
    }
    try {
      const invite = await firstValueFrom(this.apiService.firstSoloInvite());
      if (!this.verified() || this.open()) {
        return;
      }
      this.invite.set(invite);
      if (!invite) {
        this.due.set(false);
        this.schedule(RECHECK_MS);
      } else if (invite.waitSeconds <= 0) {
        this.due.set(true);
      } else {
        this.due.set(false);
        this.schedule(invite.waitSeconds * 1000);
      }
    } catch {
      this.schedule(RECHECK_MS);
    }
  }

  private schedule(ms: number): void {
    this.cancel();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.check();
    }, Math.min(MAX_TIMER_MS, Math.max(1000, ms)));
  }

  private cancel(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private stop(): void {
    this.cancel();
    this.due.set(false);
    this.invite.set(null);
    void closeModal(this.open, this.modal());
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
