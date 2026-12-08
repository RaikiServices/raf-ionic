import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';

/**
 * Ou en est l'installation de RAF sur l'ecran d'accueil, et donc quelles etapes montrer :
 * - installed : deja ouverte depuis l'icone (ou application Android / iOS), rien a faire ;
 * - prompt : Chrome (Android, ordinateur) propose l'installation en un bouton ;
 * - android : Android sans bouton (autre navigateur, ou Chrome ne l'a pas encore propose) ;
 * - ios-safari : iPhone / iPad dans Safari, via le bouton Partager ;
 * - ios-other : iPhone dans Chrome, Facebook, WhatsApp... : il faut d'abord passer par Safari ;
 * - desktop : ordinateur, sans bouton.
 */
/** Une partie (ou un entrainement) a deja ete terminee sur cet appareil. */
const PLAYED_KEY = 'raf-install-played';
/** Date (ms) avant laquelle le popup d'installation ne revient pas, apres « Plus tard ». */
const LATER_KEY = 'raf-install-later';
const LATER_DAYS = 7;

export type InstallMode = 'installed' | 'prompt' | 'android' | 'ios-safari' | 'ios-other' | 'desktop';

/** Evenement non standard de Chrome / Edge (absent des types du DOM). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/*
 * Installation de la PWA. Chrome n'envoie beforeinstallprompt qu'une fois, tot apres
 * le chargement : le service est cree au demarrage (AppComponent) pour ne pas le rater.
 */
@Injectable({ providedIn: 'root' })
export class InstallService {
  private deferred: BeforeInstallPromptEvent | null = null;
  private readonly promptReady = signal(false);
  private readonly justInstalled = signal(false);

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      // On garde l'evenement pour notre propre bouton « Installer RAF ».
      event.preventDefault();
      this.deferred = event as BeforeInstallPromptEvent;
      this.promptReady.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.deferred = null;
      this.promptReady.set(false);
      this.justInstalled.set(true);
    });
  }

  mode(): InstallMode {
    if (this.justInstalled() || isStandalone()) {
      return 'installed';
    }
    if (this.promptReady()) {
      return 'prompt';
    }
    const ua = navigator.userAgent;
    // iPadOS se presente comme un Mac : on le reconnait a l'ecran tactile.
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (ios) {
      // Chrome, Firefox, Edge et les navigateurs integres (Facebook, Instagram...) n'installent pas sur iOS.
      const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram|Line\/|GSA\//.test(ua);
      return otherBrowser ? 'ios-other' : 'ios-safari';
    }
    return /Android/.test(ua) ? 'android' : 'desktop';
  }

  /** A appeler a la fin d'une partie : le popup d'installation peut ensuite etre propose. */
  markPlayed(): void {
    try {
      localStorage.setItem(PLAYED_KEY, '1');
    } catch {
      // Stockage indisponible (navigation privee) : le popup ne sera simplement pas propose.
    }
  }

  /**
   * Popup d'installation (Android seulement) : Chrome doit pouvoir ouvrir sa fenetre
   * d'installation, le joueur a deja termine une partie et n'a pas repondu « Plus tard »
   * ces 7 derniers jours.
   */
  canOfferAndroid(): boolean {
    if (this.mode() !== 'prompt' || !/Android/i.test(navigator.userAgent)) {
      return false;
    }
    try {
      return localStorage.getItem(PLAYED_KEY) === '1' && Date.now() >= Number(localStorage.getItem(LATER_KEY) ?? 0);
    } catch {
      return false;
    }
  }

  /** « Plus tard » (ou fenetre de Chrome refusee) : plus de popup pendant 7 jours. */
  later(): void {
    try {
      localStorage.setItem(LATER_KEY, String(Date.now() + LATER_DAYS * 86_400_000));
    } catch {
      // Ignore : le popup pourra revenir.
    }
  }

  /** Affiche la fenetre d'installation de Chrome ; true si le joueur a accepte. */
  async prompt(): Promise<boolean> {
    const event = this.deferred;
    if (!event) {
      return false;
    }
    await event.prompt();
    const { outcome } = await event.userChoice;
    // Chrome ne permet qu'un appel par evenement.
    this.deferred = null;
    this.promptReady.set(false);
    if (outcome === 'accepted') {
      this.justInstalled.set(true);
    }
    return outcome === 'accepted';
  }
}

function isStandalone(): boolean {
  return (
    Capacitor.isNativePlatform() ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
