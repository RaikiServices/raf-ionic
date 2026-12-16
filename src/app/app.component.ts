import { Component, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';

import { ApiService } from './core/api.service';
import { AuthService } from './core/auth.service';
import { MotionService } from './core/motion.service';
import { InstallService } from './core/install.service';
import { PlayerStateService } from './core/player-state.service';
import { AnnouncementPopupComponent } from './ui/announcement-popup.component';
import { InstallInviteComponent } from './ui/install-invite.component';
import { EmailReminderComponent } from './ui/email-reminder.component';
import { FirstSoloInviteComponent } from './ui/first-solo-invite.component';
import { IconDefsComponent } from './ui/icon.component';
import { restoreLang } from './core/i18n';

@Component({
  selector: 'app-root',
  template: `
    <raf-icon-defs />
    <ion-app>
      <ion-router-outlet />
      <raf-email-reminder />
      <raf-announcement-popup />
      <raf-first-solo-invite />
      <raf-install-invite />
    </ion-app>
  `,
  imports: [
    IonApp,
    IonRouterOutlet,
    IconDefsComponent,
    EmailReminderComponent,
    AnnouncementPopupComponent,
    FirstSoloInviteComponent,
    InstallInviteComponent,
  ],
})
export class AppComponent {
  private readonly auth = inject(AuthService);
  private readonly state = inject(PlayerStateService);
  private readonly router = inject(Router);
  // Cree des le demarrage pour capter beforeinstallprompt, que Chrome n'envoie qu'une fois.
  private readonly install = inject(InstallService);
  private readonly apiService = inject(ApiService);
  /** Joueur pour qui l'installation a deja ete signalee pendant cette visite. */
  private installReportedFor: number | null = null;
  // Applique le reglage « Animations réduites » des le demarrage.
  private readonly motion = inject(MotionService);

  constructor() {
    void restoreLang();

    // Soldes et badge : charges a la connexion, oublies a la deconnexion.
    effect(() => {
      if (this.auth.isLoggedIn()) {
        this.state.start();
      } else {
        this.state.stop();
      }
    });

    // App ouverte installee (ou installee a l'instant) : signale au serveur, une fois par
    // visite et par joueur. L'invitation a installer s'arrete et son effet est mesure.
    effect(() => {
      const user = this.auth.user();
      if (user && this.install.mode() === 'installed' && this.installReportedFor !== user.id) {
        this.installReportedFor = user.id;
        this.apiService.appInstalled(this.install.platform()).subscribe({
          error: () => (this.installReportedFor = null),
        });
      }
    });

    if (Capacitor.isNativePlatform()) {
      // Fond clair : texte de la barre d'etat en fonce.
      void StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);
      void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => undefined);
    }

    // Retour au premier plan : un gain ou une recharge a pu arriver entre-temps.
    void App.addListener('appStateChange', ({ isActive }) => {
      if (isActive && this.auth.isLoggedIn()) {
        this.state.refreshAll();
      }
    });

    // Clic sur une notification push alors que l'application est deja ouverte.
    navigator.serviceWorker?.addEventListener('message', (event: MessageEvent) => {
      if (event.data?.type === 'RAF_OPEN' && typeof event.data.path === 'string') {
        void this.router.navigateByUrl(event.data.path);
      }
    });
  }
}
