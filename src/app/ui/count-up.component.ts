import { ChangeDetectionStrategy, Component, OnDestroy, effect, inject, input, signal, untracked } from '@angular/core';

import { gsap } from 'gsap';

import { formatNumber } from '../core/format';
import { MotionService } from '../core/motion.service';

/**
 * Nombre qui defile jusqu'a sa valeur (score, XP, soldes). Quand la valeur change,
 * il repart de la valeur affichee : un solde qui monte « tourne » comme un compteur.
 * Animations réduites : la valeur s'affiche d'un coup.
 */
@Component({
  selector: 'raf-count-up',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ prefix() }}{{ format() ? fmt(shown()) : shown() }}{{ suffix() }}`,
  styles: `:host { font-variant-numeric: tabular-nums; }`,
})
export class CountUpComponent implements OnDestroy {
  readonly value = input.required<number>();
  /** Valeur de depart a la premiere apparition (0 par defaut). */
  readonly from = input(0);
  readonly durationMs = input(900);
  readonly delayMs = input(0);
  readonly prefix = input('');
  readonly suffix = input('');
  /** Separateur de milliers (5 000). */
  readonly format = input(true);

  private readonly motion = inject(MotionService);
  protected readonly shown = signal(0);
  private tween: gsap.core.Tween | null = null;
  private started = false;

  constructor() {
    effect(() => {
      const target = this.value();
      untracked(() => {
        const start = this.started ? this.shown() : this.from();
        this.started = true;
        this.run(start, target);
      });
    });
  }

  ngOnDestroy(): void {
    this.cancel();
  }

  protected fmt(n: number): string {
    return formatNumber(n);
  }

  private run(start: number, target: number): void {
    this.cancel();
    if (this.motion.reduced() || start === target) {
      this.shown.set(target);
      return;
    }
    const state = { v: start };
    this.shown.set(start);
    this.tween = gsap.to(state, {
      v: target,
      duration: this.durationMs() / 1000,
      delay: this.delayMs() / 1000,
      ease: 'power3.out',
      onUpdate: () => this.shown.set(Math.round(state.v)),
    });
  }

  private cancel(): void {
    this.tween?.kill();
    this.tween = null;
  }
}
