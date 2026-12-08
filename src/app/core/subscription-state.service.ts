import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ApiService } from './api.service';
import { SubscriptionStatus } from './models';

/*
 * Abonnement du joueur, partage par tous les ecrans : « Mode abonnement » allume ou non
 * (onglet Entrainement cache, solo sans prix ni prime), plan en cours (badge du haut),
 * noms des plans (badges des classements et des commentaires). Charge a la connexion, au
 * retour au premier plan et apres chaque achat.
 */
@Injectable({ providedIn: 'root' })
export class SubscriptionStateService {
  private readonly apiService = inject(ApiService);

  readonly status = signal<SubscriptionStatus | null>(null);
  /** Mode abonnement allume. Faux tant que le serveur n'a pas repondu (affichage d'avant). */
  readonly enabled = computed(() => this.status()?.enabled ?? false);
  /** Plan en cours quand le mode est allume ; null sinon. */
  readonly plan = computed(() => (this.enabled() ? this.status()?.current.plan ?? null : null));
  /** Plan payant en cours (badge du haut) ; null au plan Gratuit ou mode coupe. */
  readonly paidPlan = computed(() => {
    const plan = this.plan();
    return plan && plan.code !== 'FREE' ? plan : null;
  });

  /** Mode abonnement, plan pas illimite : un plan superieur propose donne plus de parties solo. */
  readonly canPlayMore = computed(() => {
    const status = this.status();
    if (!status?.enabled) {
      return false;
    }
    const mine = status.current.plan;
    return mine.dailyPlays !== 0 && status.plans.some((q) =>
      q.plan.rank > mine.rank && (q.plan.dailyPlays === 0 || q.plan.dailyPlays > mine.dailyPlays));
  });

  async refresh(): Promise<SubscriptionStatus | null> {
    try {
      const status = await firstValueFrom(this.apiService.subscription());
      this.status.set(status);
      return status;
    } catch {
      return this.status();
    }
  }

  set(status: SubscriptionStatus): void {
    this.status.set(status);
  }

  clear(): void {
    this.status.set(null);
  }

  /** Nom affiche d'un plan (badge), d'apres son code. */
  planName(code: string | null | undefined): string | null {
    if (!code) {
      return null;
    }
    return this.status()?.plans.find((q) => q.plan.code === code)?.plan.name
      ?? (this.status()?.current.plan.code === code ? this.status()!.current.plan.name : null)
      ?? code.charAt(0) + code.slice(1).toLowerCase();
  }

  /** Rang d'un plan (0 : Gratuit) : couleur du badge. */
  planRank(code: string | null | undefined): number {
    return this.status()?.plans.find((q) => q.plan.code === code)?.plan.rank ?? (code === 'LEGENDE' ? 2 : 1);
  }
}
