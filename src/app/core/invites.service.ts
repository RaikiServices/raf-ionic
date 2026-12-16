import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { firstValueFrom } from 'rxjs';

import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { InstallService } from './install.service';
import { FirstSoloInvite, InstallInvite, InviteKind } from './models';

/** Nouvelle demande quand aucune invitation n'est due (reglage change au back-office...). */
const RECHECK_MS = 10 * 60_000;

/*
 * Invitations de l'app (premier quiz solo, installer l'app, et les suivantes) : une seule
 * demande au serveur pour toutes, et une seule fenetre a la fois, la premiere due dans
 * l'ordre de priorite choisi au back-office. Les fenetres (FirstSoloInviteComponent,
 * InstallInviteComponent) attendent leur tour ici ; c'est le serveur qui dit quand chacune
 * est due (waitSeconds).
 */
@Injectable({ providedIn: 'root' })
export class InvitesService {
  private readonly auth = inject(AuthService);
  private readonly apiService = inject(ApiService);
  private readonly installService = inject(InstallService);

  readonly firstSolo = signal<FirstSoloInvite | null>(null);
  readonly install = signal<InstallInvite | null>(null);
  private readonly order = signal<InviteKind[]>(['FIRST_SOLO', 'INSTALL']);
  /** Invitations dont la fenetre peut s'ouvrir maintenant. */
  private readonly due = signal<ReadonlySet<InviteKind>>(new Set());
  /** Fenetre d'invitation ouverte : les autres attendent qu'elle se ferme. */
  private readonly opened = signal<InviteKind | null>(null);

  private readonly verified = computed(() => {
    const user = this.auth.user();
    return user !== null && user.emailVerified;
  });

  /** L'invitation dont c'est le tour, ou null. */
  readonly turn = computed<InviteKind | null>(() => {
    if (this.opened()) {
      return null;
    }
    const due = this.due();
    return this.order().find((kind) => due.has(kind) && this.showable(kind)) ?? null;
  });

  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Email verifie (a l'instant ou a la connexion) : les invitations sont demandees aussitot.
    effect(() => {
      if (this.verified()) {
        void this.check();
      } else {
        this.stop();
      }
    });
    void App.addListener('appStateChange', ({ isActive }) => {
      if (isActive && this.verified() && !this.opened()) {
        void this.check();
      }
    });
  }

  /** La fenetre de cette invitation vient de s'ouvrir. */
  markOpened(kind: InviteKind): void {
    this.opened.set(kind);
    this.setDue(kind, false);
  }

  /** La fenetre vient de se fermer : on redemande au serveur ce qui reste a montrer. */
  markClosed(kind: InviteKind): void {
    if (this.opened() === kind) {
      this.opened.set(null);
    }
    void this.check();
  }

  /** Demande au serveur les invitations et quand les afficher. */
  async check(): Promise<void> {
    this.cancel();
    if (!this.verified()) {
      return;
    }
    try {
      const invites = await firstValueFrom(this.apiService.invites());
      if (!this.verified()) {
        return;
      }
      this.order.set(invites.order?.length ? invites.order : ['FIRST_SOLO', 'INSTALL']);
      // Une fenetre ouverte garde son contenu jusqu'a sa fermeture.
      if (this.opened() !== 'FIRST_SOLO') {
        this.firstSolo.set(invites.firstSolo);
      }
      if (this.opened() !== 'INSTALL') {
        this.install.set(invites.install);
      }
      const waits: Record<InviteKind, number | null> = {
        FIRST_SOLO: invites.firstSolo?.waitSeconds ?? null,
        INSTALL: invites.install?.waitSeconds ?? null,
      };
      const due = new Set<InviteKind>();
      let next = RECHECK_MS;
      for (const kind of Object.keys(waits) as InviteKind[]) {
        const wait = waits[kind];
        if (wait === null || this.opened() === kind) {
          continue;
        }
        if (wait <= 0) {
          due.add(kind);
        } else {
          next = Math.min(next, wait * 1000);
        }
      }
      this.due.set(due);
      this.schedule(next);
    } catch {
      this.schedule(RECHECK_MS);
    }
  }

  /** L'app ne propose pas d'installer une app deja ouverte installee sur cet appareil. */
  private showable(kind: InviteKind): boolean {
    return kind !== 'INSTALL' || this.installService.mode() !== 'installed';
  }

  private setDue(kind: InviteKind, value: boolean): void {
    const due = new Set(this.due());
    if (value) {
      due.add(kind);
    } else {
      due.delete(kind);
    }
    this.due.set(due);
  }

  private schedule(ms: number): void {
    this.cancel();
    // Un delai long est decoupe : un reglage change au back-office s'applique en 10 minutes au plus.
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.check();
    }, Math.min(RECHECK_MS, Math.max(1000, ms)));
  }

  private cancel(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private stop(): void {
    this.cancel();
    this.due.set(new Set());
    this.firstSolo.set(null);
    this.install.set(null);
    this.opened.set(null);
  }
}
