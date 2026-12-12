import { Injectable, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { ToastController } from '@ionic/angular/standalone';

import { errorMessage } from './errors';
import { SoundName, SoundService } from './sound.service';
import { storage } from './storage';

const HAPTICS_KEY = 'raf.haptics';

/** Retours au joueur : toasts aux couleurs du jeu, effets sonores et vibrations (sur telephone). */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly toasts = inject(ToastController);
  private readonly sound = inject(SoundService);
  private readonly native = Capacitor.isNativePlatform();
  /** Reglage « Vibrations » du Profil (actif par defaut). */
  readonly hapticsEnabled = signal(true);

  constructor() {
    void storage.get(HAPTICS_KEY).then((value) => this.hapticsEnabled.set(value !== 'off'));
  }

  async setHaptics(enabled: boolean): Promise<void> {
    this.hapticsEnabled.set(enabled);
    await storage.set(HAPTICS_KEY, enabled ? 'on' : 'off');
    if (enabled) {
      this.impact('medium');
    }
  }

  /** Vibration breve : legere au toucher, moyenne/forte pour un evenement marquant. */
  impact(strength: 'light' | 'medium' | 'heavy' = 'light'): void {
    if (!this.native || !this.hapticsEnabled()) {
      return;
    }
    const style = strength === 'heavy' ? ImpactStyle.Heavy : strength === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
    void Haptics.impact({ style }).catch(() => undefined);
  }

  /** Son et vibration d'un evenement (etape de fin de partie, gain...). */
  celebrate(sound: SoundName, strength: 'light' | 'medium' | 'heavy' = 'medium'): void {
    this.sound.play(sound);
    this.impact(strength);
  }

  /** `sticky` : le toast reste affiche jusqu'a ce que le joueur le ferme (croix ou glissement). */
  async toast(message: string, kind: 'info' | 'success' | 'error' = 'info', sticky = false): Promise<void> {
    const toast = await this.toasts.create({
      message,
      duration: sticky ? 0 : kind === 'error' ? 4000 : 2600,
      position: 'top',
      cssClass: ['raf-toast', kind],
      swipeGesture: 'vertical',
      ...(sticky ? { buttons: [{ icon: 'close', role: 'cancel', side: 'end' as const }] } : {}),
    });
    await toast.present();
  }

  async error(error: unknown, fallback?: string): Promise<void> {
    void this.buzz('error');
    this.sound.play('error');
    await this.toast(errorMessage(error, fallback), 'error');
  }

  async success(message: string, sticky = false): Promise<void> {
    void this.buzz('success');
    this.sound.play('success');
    await this.toast(message, 'success', sticky);
  }

  /** Son et vibration courte au toucher d'un bouton important. */
  tap(sound: SoundName = 'tap'): void {
    this.sound.play(sound);
    this.impact('light');
  }

  async buzz(kind: 'success' | 'error' | 'warning'): Promise<void> {
    if (!this.native || !this.hapticsEnabled()) {
      return;
    }
    const type =
      kind === 'success' ? NotificationType.Success : kind === 'error' ? NotificationType.Error : NotificationType.Warning;
    await Haptics.notification({ type }).catch(() => undefined);
  }
}
