import { Injectable, signal } from '@angular/core';

import { storage } from './storage';

const STORAGE_KEY = 'raf.motion';

/*
 * Reglage « Animations réduites ». Par defaut, suit la preference du systeme
 * (prefers-reduced-motion) ; le choix du joueur dans le Profil l'emporte ensuite.
 * La classe `reduce-motion` sur <html> raccourcit toutes les animations CSS
 * (global.scss) ; les animations en script (confettis, compteurs) lisent `reduced`.
 */
@Injectable({ providedIn: 'root' })
export class MotionService {
  readonly reduced = signal(systemPrefersReduced());

  constructor() {
    this.apply(this.reduced());
    void storage.get(STORAGE_KEY).then((value) => {
      if (value) {
        this.apply(value === 'reduced');
      }
    });
  }

  async setReduced(reduced: boolean): Promise<void> {
    this.apply(reduced);
    await storage.set(STORAGE_KEY, reduced ? 'reduced' : 'full');
  }

  private apply(reduced: boolean): void {
    this.reduced.set(reduced);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('reduce-motion', reduced);
    }
  }
}

function systemPrefersReduced(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
