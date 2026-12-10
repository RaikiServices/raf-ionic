import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ApiService } from './api.service';
import { ScoreComments } from './models';

/** Utilises tant que la banque du back-office n'est pas chargee (hors ligne, lenteur). */
const FALLBACK: ScoreComments = {
  low: ['Pas cette fois, retente ta chance !', 'Courage, la prochaine sera la bonne !'],
  mid: ['Pas mal, tu y es presque !', 'Correct, encore un petit effort !'],
  high: ['Bravo, belle performance !', 'Excellent travail !'],
};

/**
 * Commentaire de fin de partie adapte a la note, tire au hasard dans la banque
 * reglee au back-office : sous 50 %, de 50 % a 60 % inclus, au-dessus de 60 %.
 */
@Injectable({ providedIn: 'root' })
export class ScoreCommentsService {
  private readonly api = inject(ApiService);
  private readonly bank = signal<ScoreComments>(FALLBACK);
  private loading: Promise<void> | null = null;

  /** Charge la banque une fois par session de l'app ; a appeler a l'ouverture d'une partie. */
  load(): Promise<void> {
    this.loading ??= firstValueFrom(this.api.scoreComments())
      .then((bank) => this.bank.set(this.withFallback(bank)))
      .catch(() => {
        // Reessaie a la prochaine partie.
        this.loading = null;
      });
    return this.loading;
  }

  /** Lit le signal de la banque : a appeler dans un computed pour suivre son chargement. */
  pick(correct: number, total: number): string {
    const bank = this.bank();
    const percent = total > 0 ? (correct / total) * 100 : 0;
    const list = percent < 50 ? bank.low : percent <= 60 ? bank.mid : bank.high;
    return list[Math.floor(Math.random() * list.length)];
  }

  private withFallback(bank: ScoreComments): ScoreComments {
    return {
      low: bank.low?.length ? bank.low : FALLBACK.low,
      mid: bank.mid?.length ? bank.mid : FALLBACK.mid,
      high: bank.high?.length ? bank.high : FALLBACK.high,
    };
  }
}
