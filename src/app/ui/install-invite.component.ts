import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { IonModal, NavController } from '@ionic/angular/standalone';
import { filter, firstValueFrom, map } from 'rxjs';

import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { FeedbackService } from '../core/feedback.service';
import { GuideService } from '../core/guides/guide.service';
import { TPipe, t } from '../core/i18n';
import { InstallService } from '../core/install.service';
import { InvitesService } from '../core/invites.service';
import { InviteChannel } from '../core/models';
import { PopupGateService } from '../core/popup-gate.service';
import { IconComponent } from './icon.component';
import { closeModal } from './modal';

/** Textes par defaut : les memes que ceux du backend (InstallInviteService), traduits par t(). */
export const DEFAULT_TITLE = 'Installe RAF sur ton téléphone';
export const DEFAULT_BODY = 'Ouvre RAF en un geste, en plein écran, et reçois les alertes des nouveaux quiz.';
export const DEFAULT_BUTTON = 'Installer';

/** Ecrans ou la fenetre attend : partie en cours, fiche d'un quiz, page d'installation, ecrans sans compte. */
const QUIET_ROUTES = [
  /^\/quiz\//,
  /^\/entrainement\//,
  /^\/installer/,
  /^\/verification-email/,
  /^\/profil\/supprimer/,
  /^\/(bienvenue|connexion|inscription)/,
];

/** Lien de l'email ou du push : /installer?installation=email. */
const CLICK_PARAM = /[?&]installation=(email|push)\b/;

/*
 * Invitation a installer l'app, reglee au back-office (ecran « Invitations »).
 *
 * Proposee a un joueur dont l'email est verifie, qui a termine au moins une partie et dont
 * l'app n'a jamais ete ouverte installee. « Installer » ouvre la fenetre d'installation de
 * Chrome quand il la propose (Android, ordinateur) ; sinon (iPhone, autres navigateurs) la
 * page des etapes. Fermee, elle revient apres le delai du back-office, jusqu'au nombre
 * maximum d'affichages. Une fenetre a la fois, a son tour parmi les invitations.
 */
@Component({
  selector: 'raf-install-invite',
  imports: [TPipe, IonModal, IconComponent],
  template: `
    <ion-modal class="raf-popup" [isOpen]="open()" [backdropDismiss]="false" (didDismiss)="dismissed()">
      <ng-template>
        <div class="panel popup">
          <button class="popup-close" type="button" [attr.aria-label]="'Plus tard' | t" (click)="later()">
            <raf-icon name="close" [size]="22" />
          </button>
          <div class="ribbon green">{{ 'Installe RAF' | t }}</div>
          <div class="popup-art">
            <raf-icon class="float" name="device" [size]="88" />
          </div>
          <h2 class="title">{{ title() }}</h2>
          <p class="body">{{ body() }}</p>
          <button class="btn3d green block" type="button" [disabled]="busy()" (click)="installNow()">
            <raf-icon name="device" [size]="22" /> {{ button() }}
          </button>
          <button class="link-btn ink later" type="button" [disabled]="busy()" (click)="later()">{{ 'Plus tard' | t }}</button>
        </div>
      </ng-template>
    </ion-modal>
  `,
  styles: `
    .popup { margin-top: 30px; padding-top: 26px; }
    .popup-art { display: grid; place-items: center; margin: 4px 0 10px; }
    .title { text-align: center; font-weight: 900; font-size: 20px; line-height: 1.2; margin: 0 0 8px; }
    .body {
      text-align: center;
      font-weight: 700;
      font-size: 15px;
      line-height: 1.4;
      margin: 0 0 16px;
      overflow-wrap: anywhere;
    }
    .later { display: block; margin: 12px auto 0; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstallInviteComponent {
  private readonly auth = inject(AuthService);
  private readonly apiService = inject(ApiService);
  private readonly invites = inject(InvitesService);
  private readonly install = inject(InstallService);
  private readonly feedback = inject(FeedbackService);
  private readonly nav = inject(NavController);
  private readonly router = inject(Router);
  private readonly guides = inject(GuideService);
  private readonly gate = inject(PopupGateService);
  private readonly modal = viewChild(IonModal);

  protected readonly invite = this.invites.install;
  protected readonly open = signal(false);
  protected readonly busy = signal(false);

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
    effect(() => {
      if (this.invites.turn() === 'INSTALL' && this.invite() && !this.open() && !this.quiet()
          && !this.guides.holdsReminders() && !this.gate.announcement()) {
        void this.show();
      }
    });

    // Deconnexion, ou app installee entre-temps : la fenetre se ferme.
    effect(() => {
      if ((!this.verified() || this.install.mode() === 'installed') && this.open()) {
        void closeModal(this.open, this.modal());
      }
    });

    // Lien de l'email ou du push ouvert : le clic est compte.
    effect(() => {
      const match = CLICK_PARAM.exec(this.url());
      if (match && this.verified()) {
        this.track(match[1].toUpperCase() as InviteChannel);
      }
    });
  }

  protected async installNow(): Promise<void> {
    this.track('POPUP');
    if (this.install.mode() === 'prompt') {
      // La fenetre de Chrome doit s'ouvrir dans le geste du joueur : appelee avant toute attente.
      const choice = this.install.prompt();
      await closeModal(this.open, this.modal());
      if (await choice) {
        await this.feedback.success(t('RAF est installée ! Retrouve-la sur ton écran d’accueil.'));
      }
      return;
    }
    // Pas de fenetre d'installation (iPhone, autre navigateur) : les etapes.
    this.busy.set(true);
    try {
      await closeModal(this.open, this.modal());
      await this.nav.navigateForward('/installer');
    } finally {
      this.busy.set(false);
    }
  }

  protected later(): void {
    void closeModal(this.open, this.modal());
  }

  /** Fenetre fermee : le delai de reapparition commence (elle ne revient pas si l'app est installee). */
  protected async dismissed(): Promise<void> {
    this.open.set(false);
    if (this.verified()) {
      try {
        await firstValueFrom(this.apiService.installInviteDismissed());
      } catch {
        // Hors ligne : le delai partira du dernier affichage.
      }
    }
    this.invites.markClosed('INSTALL');
  }

  private async show(): Promise<void> {
    this.invites.markOpened('INSTALL');
    this.open.set(true);
    try {
      await firstValueFrom(this.apiService.installInviteShown());
    } catch {
      // Hors ligne : l'affichage n'est pas compte, la fenetre reviendra.
    }
  }

  private track(channel: InviteChannel): void {
    this.apiService.installInviteClicked(channel).subscribe({ error: () => undefined });
  }

  /** Remplace {prenom} ; une variable vide ne laisse pas d'espace double. */
  private render(template: string): string {
    const values: Record<string, string> = { prenom: this.invite()?.firstName ?? '' };
    return template
      .replace(/\{([^{}]*)\}/g, (match, name: string) => values[name.trim().toLowerCase()] ?? match)
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/^[\s,]+/, '')
      .trim();
  }
}
