import { Injectable, signal } from '@angular/core';

/**
 * Une fenetre a la fois : les fenetres de l'app signalent ici qu'elles sont ouvertes ou
 * qu'elles attendent de l'etre, pour que l'invitation au premier quiz solo passe apres.
 * Ordre : rappel de l'email, guide de demarrage, messages de l'equipe, puis invitation.
 */
@Injectable({ providedIn: 'root' })
export class PopupGateService {
  /** Un message de l'equipe est affiche ou attend son tour. */
  readonly announcement = signal(false);
}
