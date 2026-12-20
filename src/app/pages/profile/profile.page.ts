import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { IonContent, IonHeader, IonIcon, IonModal, IonToggle, IonToolbar, NavController } from '@ionic/angular/standalone';
import QRCode from 'qrcode';
import { firstValueFrom } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { FeedbackService } from '../../core/feedback.service';
import { initials } from '../../core/format';
import { InstallService } from '../../core/install.service';
import { Invite } from '../../core/models';
import { MotionService } from '../../core/motion.service';
import { SoundService } from '../../core/sound.service';
import { IconComponent } from '../../ui/icon.component';
import { closeModal } from '../../ui/modal';
import { DatePipe } from '../../ui/pipes';
import { LangSelectComponent } from '../../ui/lang-select.component';
import { TopBarComponent } from '../../ui/top-bar.component';
import { SubscriptionStateService } from '../../core/subscription-state.service';
import { PlanBadgeComponent } from '../../ui/plan-badge.component';
import { TPipe, t } from '../../core/i18n';

@Component({
  selector: 'raf-profile',
  imports: [TPipe, LangSelectComponent, IonHeader, IonToolbar, IonContent, IonIcon, IonModal, IonToggle, TopBarComponent, IconComponent, DatePipe, PlanBadgeComponent],
  template: `
    <ion-header class="raf-header">
      <ion-toolbar><raf-top-bar [title]="'Profil' | t" /></ion-toolbar>
    </ion-header>

    <ion-content class="raf-sky" [fullscreen]="true">
      <div class="page-pad">
        @if (auth.user(); as u) {
          <section class="card pop-in">
            <div class="avatar">{{ initialsText() }}</div>
            <h1 class="title-stroke sm">{{ u.firstName }} {{ u.lastName }}</h1>
            @if (subscription.paidPlan(); as plan) { <raf-plan-badge [code]="plan.code" /> }
            <div class="since">{{ 'Joueur depuis le {date}' | t: { date: u.createdAt | date } }}</div>
          </section>

          @if (subscription.enabled()) {
            <button class="btn3d gold block sub-btn" type="button" data-guide="profile-subscription" (click)="nav.navigateForward('/abonnement')">
              <raf-icon name="crown" [size]="28" /> {{ 'Mon abonnement' | t }}
              @if (subscription.plan(); as plan) { <span class="sub-plan">· {{ plan.name }}</span> }
            </button>
          }

          <button class="btn3d green block invite-btn" type="button" data-guide="profile-invite" [disabled]="inviteLoading()" (click)="openInvite()">
            <raf-icon name="users" [size]="28" /> {{ (inviteLoading() ? 'Chargement…' : 'Inviter un ami') | t }}
          </button>

          <section class="panel panel-with-ribbon" data-guide="profile-account">
            <div class="ribbon blue">{{ 'Mon compte' | t }}</div>
            <div class="list-row" [class.stack-actions]="!u.emailVerified">
              <raf-icon name="mail" [size]="32" />
              <div class="grow">
                <div class="row-title">{{ u.email }}</div>
                <div class="row-sub">{{ (u.emailVerified ? 'Email confirmé' : 'Email à confirmer') | t }}</div>
              </div>
              @if (u.emailVerified) {
                <raf-icon name="check" [size]="26" />
              } @else {
                <div class="actions-row one-per-line">
                  <button class="btn3d green" type="button" (click)="nav.navigateForward('/profil/email/code')">{{ 'Saisir le code' | t }}</button>
                  <button class="btn3d" type="button" [disabled]="resending()" (click)="resendEmail()">{{ 'Renvoyer' | t }}</button>
                  <button class="btn3d blue" type="button" (click)="nav.navigateForward('/profil/email')">{{ 'Corriger' | t }}</button>
                </div>
              }
            </div>
            <div class="list-row" [class.stack-actions]="!u.phoneVerified">
              <raf-icon name="phone" [size]="32" />
              <div class="grow">
                <div class="row-title">{{ u.phone }}</div>
                <div class="row-sub">
                  {{ (u.phoneVerified ? 'Téléphone vérifié' : u.emailVerified ? 'À vérifier pour retirer tes gains' : "Confirme d'abord ton email") | t }}
                </div>
              </div>
              @if (u.phoneVerified) {
                <raf-icon name="check" [size]="26" />
              } @else {
                <div class="actions-row">
                  @if (u.emailVerified) {
                    <button class="btn3d purple" type="button" (click)="nav.navigateForward('/profil/telephone')">{{ 'Vérifier' | t }}</button>
                  }
                  <button class="btn3d blue" type="button" (click)="nav.navigateForward('/profil/telephone/corriger')">{{ 'Corriger' | t }}</button>
                </div>
              }
            </div>
          </section>

          <section class="panel panel-with-ribbon">
            <div class="ribbon purple">{{ 'Réglages' | t }}</div>
            <div class="list-row" data-guide="profile-lang">
              <raf-icon name="question" [size]="32" />
              <span class="grow row-title">{{ 'Langue' | t }}</span>
              <raf-lang-select />
            </div>
            <div class="list-row">
              <raf-icon name="sound" [size]="32" />
              <span class="grow row-title">{{ 'Sons du jeu' | t }}</span>
              <ion-toggle [checked]="sound.enabled()" (ionChange)="sound.setEnabled($event.detail.checked)" [attr.aria-label]="'Sons du jeu' | t" />
            </div>
            <div class="list-row">
              <raf-icon name="phone" [size]="32" />
              <span class="grow row-title">{{ 'Vibrations' | t }}</span>
              <ion-toggle [checked]="feedback.hapticsEnabled()" (ionChange)="feedback.setHaptics($event.detail.checked)" [attr.aria-label]="'Vibrations' | t" />
            </div>
            <div class="list-row">
              <raf-icon name="star" [size]="32" />
              <span class="grow row-title">{{ 'Animations réduites' | t }}</span>
              <ion-toggle [checked]="motion.reduced()" (ionChange)="motion.setReduced($event.detail.checked)" [attr.aria-label]="'Animations réduites' | t" />
            </div>
            <button class="list-row clickable" type="button" data-guide="profile-notifications" (click)="nav.navigateForward('/alertes/reglages')">
              <raf-icon name="bell" [size]="32" />
              <span class="grow row-title">{{ 'Notifications' | t }}</span>
              <ion-icon name="chevron-forward" />
            </button>
            @if (!installed()) {
              <button class="list-row clickable" type="button" (click)="nav.navigateForward('/installer')">
                <raf-icon name="phone" [size]="32" />
                <span class="grow row-title">{{ "Installer l'application" | t }}</span>
                <ion-icon name="chevron-forward" />
              </button>
            }
            <button class="list-row clickable" type="button" (click)="nav.navigateForward('/profil/mot-de-passe')">
              <raf-icon name="key" [size]="32" />
              <span class="grow row-title">{{ 'Mot de passe' | t }}</span>
              <ion-icon name="chevron-forward" />
            </button>
            <button class="list-row clickable" type="button" data-guide="profile-devices" (click)="nav.navigateForward('/profil/appareils')">
              <raf-icon name="device" [size]="32" />
              <span class="grow row-title">{{ 'Appareils connectés' | t }}</span>
              <ion-icon name="chevron-forward" />
            </button>
          </section>

          <section class="panel panel-with-ribbon">
            <div class="ribbon green">{{ 'Aide' | t }}</div>
            <button class="list-row clickable" type="button" (click)="nav.navigateForward('/profil/guides')">
              <raf-icon name="question" [size]="32" />
              <div class="grow">
                <div class="row-title">{{ 'Aide et support' | t }}</div>
                <div class="row-sub">{{ 'Guides interactifs : recharger, retirer, jouer…' | t }}</div>
              </div>
              <ion-icon name="chevron-forward" />
            </button>
          </section>

          <section class="glass responsible">
            <raf-icon name="shield" [size]="36" />
            <p>{{ "RAF est réservé aux 18 ans et plus. Joue pour le plaisir, fixe-toi une limite et ne mise jamais l'argent dont tu as besoin." | t }}</p>
          </section>

          <button class="btn3d red block logout" type="button" (click)="logoutOpen.set(true)">
            <raf-icon name="logout" [size]="28" /> {{ 'Se déconnecter' | t }}
          </button>

          <button class="delete-link" type="button" (click)="nav.navigateForward('/profil/supprimer')">
            {{ 'Supprimer mon compte' | t }}
          </button>
        }
      </div>

      <ion-modal #inviteModal class="raf-popup" [isOpen]="inviteOpen()" (didDismiss)="inviteOpen.set(false)">
        <ng-template>
          <div class="panel popup">
            <div class="ribbon gold">{{ 'Inviter un ami' | t }}</div>
            @if (invite(); as i) {
              <p>{{ "Fais scanner ce code à ton ami, ou envoie-lui le lien pour qu'il s'inscrive." | t }}</p>
              @if (i.leader && i.signupBonusCredits > 0) {
                <p class="bonus">
                  <raf-icon name="gift" [size]="26" />
                  {{ "Il recevra {n} crédits offerts dès qu'il aura confirmé son email." | t: { n: i.signupBonusCredits } }}
                </p>
              }
              @if (qrCode(); as src) {
                <img class="qr" [src]="src" [alt]="'Code QR du lien d’invitation' | t" width="240" height="240" />
              }
              <div class="link">{{ i.url }}</div>
              <button class="btn3d block" type="button" (click)="copyInvite(i.url)">
                {{ 'Copier le lien' | t }}
              </button>
              @if (canShare) {
                <button class="btn3d purple block" type="button" (click)="shareInvite(i.url)">{{ 'Partager' | t }}</button>
              }
            }
            <button class="btn3d blue block" type="button" (click)="inviteOpen.set(false)">{{ 'Fermer' | t }}</button>
          </div>
        </ng-template>
      </ion-modal>

      <ion-modal #logoutModal class="raf-popup" [isOpen]="logoutOpen()" (didDismiss)="logoutOpen.set(false)">
        <ng-template>
          <div class="panel popup">
            <div class="ribbon">{{ 'Déconnexion' | t }}</div>
            <p>{{ 'Tu devras te reconnecter pour jouer sur cet appareil.' | t }}</p>
            <button class="btn3d red block" type="button" (click)="logout()">{{ 'Se déconnecter' | t }}</button>
            <button class="btn3d blue block" type="button" (click)="logoutOpen.set(false)">{{ 'Rester' | t }}</button>
          </div>
        </ng-template>
      </ion-modal>
    </ion-content>
  `,
  styles: `
    .card {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      margin-bottom: 8px;
      h1 { font-size: 26px; margin: 12px 0 2px; }
    }
    .avatar {
      width: 96px;
      height: 96px;
      border-radius: 30px;
      display: grid;
      place-items: center;
      border: 5px solid #fff;
      background: linear-gradient(180deg, #ffc078, #ff9a1a);
      box-shadow: 0 6px 0 var(--raf-edge-dark), 0 0 0 6px rgba(255, 192, 120, 0.4);
      font-family: var(--raf-font-display);
      font-size: 40px;
      -webkit-text-stroke: 6px rgba(120, 50, 0, 0.6);
      paint-order: stroke fill;
    }
    .since { font-weight: 800; color: var(--raf-ink-soft); }
    .grow { flex: 1; min-width: 0; }
    .actions-row.one-per-line { grid-template-columns: 1fr; }
    .row-title { overflow: hidden; text-overflow: ellipsis; }
    button.list-row {
      width: 100%;
      text-align: left;
      font-family: inherit;
      ion-icon { color: var(--raf-ink-soft); font-size: 20px; }
    }
    .responsible {
      display: flex;
      gap: 12px;
      align-items: center;
      padding: 14px;
      margin-top: 18px;
      p { margin: 0; font-weight: 700; font-size: 13.5px; line-height: 1.4; }
    }
    .logout { margin-top: 22px; }
    .invite-btn { margin: 4px 0 8px; }
    .sub-btn { margin: 4px 0 8px; }
    .sub-plan { font-size: 0.85em; opacity: 0.85; }
    .qr {
      display: block;
      width: 240px;
      max-width: 100%;
      height: auto;
      margin: 0 auto;
      padding: 10px;
      border-radius: 18px;
      background: #fff;
      box-shadow: 0 4px 0 var(--raf-edge-dark);
    }
    .bonus {
      display: flex;
      gap: 8px;
      align-items: center;
      text-align: left;
      color: var(--raf-green-dark);
    }
    .link {
      font-weight: 800;
      font-size: 13px;
      word-break: break-all;
      color: var(--raf-ink-soft);
    }
    // Discret volontairement : action rare et sans retour, a ne pas confondre avec la deconnexion.
    .delete-link {
      display: block;
      margin: 18px auto 6px;
      padding: 8px 12px;
      background: none;
      border: none;
      font-family: inherit;
      font-weight: 800;
      font-size: 14px;
      color: var(--raf-ink-soft);
      text-decoration: underline;
    }
    .popup {
      margin-top: 30px;
      display: grid;
      gap: 12px;
      text-align: center;
      p { margin: 0 0 6px; font-weight: 700; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage {
  protected readonly auth = inject(AuthService);
  protected readonly nav = inject(NavController);
  protected readonly subscription = inject(SubscriptionStateService);
  private readonly apiService = inject(ApiService);
  protected readonly feedback = inject(FeedbackService);
  protected readonly motion = inject(MotionService);
  protected readonly sound = inject(SoundService);
  private readonly install = inject(InstallService);
  protected readonly installed = computed(() => this.install.mode() === 'installed');

  protected readonly logoutOpen = signal(false);
  private readonly logoutModal = viewChild<IonModal>('logoutModal');
  protected readonly inviteOpen = signal(false);
  private readonly inviteModal = viewChild<IonModal>('inviteModal');
  protected readonly invite = signal<Invite | null>(null);
  protected readonly qrCode = signal<string | null>(null);
  protected readonly inviteLoading = signal(false);
  protected readonly canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  protected readonly resending = signal(false);
  protected readonly initialsText = computed(() => initials(this.auth.user()?.firstName, this.auth.user()?.lastName));

  ionViewWillEnter(): void {
    // Le profil a pu changer ailleurs (email confirme depuis un autre appareil).
    firstValueFrom(this.apiService.me())
      .then((user) => this.auth.setUser(user))
      .catch(() => undefined);
  }

  /** Changement d'onglet fenetre ouverte : elle ne doit pas reapparaitre par-dessus une autre page. */
  ionViewWillLeave(): void {
    void closeModal(this.logoutOpen, this.logoutModal());
    void closeModal(this.inviteOpen, this.inviteModal());
  }

  /** Lien d'invitation (avec ce joueur pour parrain) et son code QR, demandes une seule fois. */
  protected async openInvite(): Promise<void> {
    if (!this.invite()) {
      this.inviteLoading.set(true);
      try {
        const invite = await firstValueFrom(this.apiService.invite());
        this.qrCode.set(await QRCode.toDataURL(invite.url, { width: 480, margin: 1, errorCorrectionLevel: 'M' }));
        this.invite.set(invite);
      } catch (e) {
        await this.feedback.error(e);
        return;
      } finally {
        this.inviteLoading.set(false);
      }
    }
    this.inviteOpen.set(true);
  }

  protected copyInvite(url: string): void {
    navigator.clipboard
      .writeText(url)
      .then(() => this.feedback.success(t("Lien d'invitation copié")))
      .catch(() => this.feedback.toast(url));
  }

  protected shareInvite(url: string): void {
    navigator
      .share({ title: 'RAF', text: t('Rejoins-moi sur RAF !'), url })
      .catch(() => undefined);
  }

  protected async resendEmail(): Promise<void> {
    const email = this.auth.user()?.email;
    if (!email) {
      return;
    }
    this.resending.set(true);
    try {
      const response = await firstValueFrom(this.apiService.resendVerification(email));
      await this.feedback.success(response.message);
    } catch (e) {
      await this.feedback.error(e);
    } finally {
      this.resending.set(false);
    }
  }

  protected async logout(): Promise<void> {
    await closeModal(this.logoutOpen, this.logoutModal());
    await this.auth.logout();
  }
}
