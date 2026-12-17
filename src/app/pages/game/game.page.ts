import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnDestroy, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { AuthService } from '../../core/auth.service';
import { ActivatedRoute } from '@angular/router';
import { IonContent, IonIcon, IonModal, IonRouterOutlet, NavController, Platform } from '@ionic/angular/standalone';
import { Subscription, firstValueFrom } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { errorCode, errorMessage } from '../../core/errors';
import { FeedbackService } from '../../core/feedback.service';
import { CurrentQuestion, GameAnswer, GameQuestion, GameResult, GameStart, GameTurn, Progress, Quiz, soloPlaysLeft } from '../../core/models';
import { BADGES, MISSIONS, ProgressGain, TITLES, progressGain } from '../../core/progress';
import { MissionId } from '../../core/models';
import { FxService } from '../../core/fx.service';
import { InvitesService } from '../../core/invites.service';
import { MotionService } from '../../core/motion.service';
import { CountUpComponent } from '../../ui/count-up.component';
import { RaysCenterDirective } from '../../ui/rays-center.directive';
import { PlayerStateService } from '../../core/player-state.service';
import { SoundService } from '../../core/sound.service';
import { storage } from '../../core/storage';
import { CommunityComponent } from '../../ui/community.component';
import { KeyMedalComponent } from '../../ui/key-medal.component';
import { IconComponent } from '../../ui/icon.component';
import { InstagramCardComponent } from '../../ui/instagram-card.component';
import { closeModal } from '../../ui/modal';
import { NumPipe } from '../../ui/pipes';
import { ScoreCommentsService } from '../../core/score-comments.service';
import { SubscriptionStateService } from '../../core/subscription-state.service';
import { TPipe, t } from '../../core/i18n';

/** Fin de partie en etapes : chacune s'anime puis attend un toucher ; les etapes vides sont sautees. */
export type ResultStep = 'score' | 'reward' | 'progress' | 'badges' | 'recap';

type Phase = 'loading' | 'intro' | 'countdown' | 'starting' | 'playing' | 'submitting' | 'result' | 'failed';

interface SavedGame {
  sessionId: number;
  answers: GameAnswer[];
}

/** SEQUENTIAL : reponse en cours d'envoi, renvoyee telle quelle si le reseau a lache. */
interface PendingAnswer {
  questionId: number;
  choiceId: number | null;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
/** Delai entre le toucher d'une reponse et la question suivante. */
const NEXT_DELAY_MS = 420;
/** Duree du bandeau « Temps écoulé » quand une question expire. */
const MISSED_FLASH_MS = 700;
/** Juste / faux en solo : meme pause que le serveur (CorrectionService.FEEDBACK_PAUSE_MS). */
const VERDICT_MS = 1200;

/*
 * Ecran de jeu.
 *
 * Revelation differee (voir docs/ARCHITECTURE.md du backend) : rien n'indique si
 * une reponse est juste. Le score n'est connu qu'a la fin de la partie.
 *
 * Chaque question a son propre chrono : on passe a la suivante des la reponse,
 * ou a l'expiration (la question compte alors sans reponse). Deux deroulements,
 * choisis par le quiz :
 *
 *  - BATCH : tout le tirage arrive au demarrage et la partie se joue sans reseau.
 *    Le chrono de reference est celui du serveur (remainingMs au demarrage) ;
 *    l'horloge de l'appareil ne mesure que le temps ecoule depuis. Une question
 *    commence quand la precedente se termine : chaque reponse porte son elapsedMs
 *    depuis le debut de la partie, et l'ecart entre deux reponses ne depasse
 *    jamais le chrono. Les reponses sont gardees sur l'appareil : si
 *    l'application est fermee, la partie reprend ou elle en etait, les questions
 *    expirees entre-temps comptant sans reponse.
 *  - SEQUENTIAL : une question a la fois. Chaque reponse part aussitot et le
 *    serveur renvoie la suivante avec son temps restant. Il n'y a rien a garder
 *    sur l'appareil : la reprise est geree par le serveur.
 *
 * Mode Solo : pas de ticket, la partie est payee au lancement et un sans-faute
 * rapporte le prix du quiz. Toujours SEQUENTIAL.
 */
@Component({
  selector: 'raf-game',
  imports: [TPipe, IonContent, IonIcon, IonModal, IconComponent, InstagramCardComponent, NumPipe, CountUpComponent, RaysCenterDirective, CommunityComponent, KeyMedalComponent],
  templateUrl: './game.page.html',
  styleUrls: ['./game.page.scss', './game-result.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GamePage implements OnDestroy {
  private readonly apiService = inject(ApiService);
  private readonly nav = inject(NavController);
  private readonly feedback = inject(FeedbackService);
  private readonly sound = inject(SoundService);
  protected readonly state = inject(PlayerStateService);
  private readonly auth = inject(AuthService);
  /** Compte de test : parties offertes, sans limite d'une par jour, sans gain. */
  protected readonly isTester = computed(() => !!this.auth.user()?.test);
  private readonly platform = inject(Platform);
  private readonly outlet = inject(IonRouterOutlet, { optional: true });

  private readonly route = inject(ActivatedRoute);
  protected readonly quizId = Number(this.route.snapshot.paramMap.get('id'));
  /** Solo : categorie ouverte dans l'onglet Solo, pour y revenir apres la partie. */
  private readonly soloCategory = this.route.snapshot.queryParamMap.get('categorie');
  protected readonly letters = LETTERS;

  protected readonly phase = signal<Phase>('loading');
  protected readonly quiz = signal<Quiz | null>(null);
  protected readonly activeTickets = signal(0);
  protected readonly hasOngoing = signal(false);
  /** Solo : toutes les parties du jour jouees sur ce sujet. */
  protected readonly playedToday = signal(false);
  /** Solo : parties encore jouables aujourd'hui sur ce sujet ; null si illimite. */
  protected readonly playsLeft = signal<number | null>(null);
  /** Solo : premiere partie offerte (interrupteur du back-office), jouable sans credits. */
  protected readonly firstGameOffered = signal(false);
  protected readonly countdown = signal(3);
  /** Solo : les regles ont change pendant que l'ecran etait ouvert (nouvelles valeurs affichees). */
  protected readonly rulesChanged = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly quitOpen = signal(false);
  /**
   * Solo : accord du paiement des retraits par tranches, demande avant la partie a un
   * joueur qui a deja fait un sans-faute. Le serveur refuse la partie sans lui.
   */
  protected readonly termsRequired = signal(false);
  protected readonly termsOpen = signal(false);
  protected readonly termsChecked = signal(false);
  protected readonly termsBusy = signal(false);
  private termsVersion = 1;

  protected readonly game = signal<GameStart | null>(null);
  /** Question affichee et sa position (0 = premiere). */
  protected readonly question = signal<GameQuestion | null>(null);
  protected readonly index = signal(0);
  protected readonly picked = signal<number | null>(null);
  /** Bandeau « Temps écoulé » apres une question expiree. */
  protected readonly missed = signal(false);
  /** Solo, si le back-office le permet : juste (true) ou faux (false) de la reponse envoyee. */
  protected readonly verdict = signal<boolean | null>(null);
  /** Juste / faux de chaque question deja jouee (pastilles du haut), si la partie le montre. */
  protected readonly marks = signal<(boolean | null)[]>([]);
  /** Bonnes reponses d'affilee (flamme a partir de 2). */
  protected readonly streak = signal(0);
  protected readonly questionRemainingMs = signal(0);
  protected readonly result = signal<GameResult | null>(null);
  protected readonly previousBest = signal<number | null>(null);
  /** XP, niveau, missions et badges gagnes pendant la partie. */
  protected readonly gain = signal<ProgressGain | null>(null);
  private progressBefore: Progress | null = null;

  // --- Fin de partie en etapes ------------------------------------------------------
  private readonly fx = inject(FxService);
  private readonly invites = inject(InvitesService);
  private readonly motion = inject(MotionService);
  private readonly injector = inject(Injector);
  private readonly host = inject(ElementRef);
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  protected readonly titles = TITLES;
  protected readonly missions = MISSIONS;
  protected readonly badges = BADGES;
  protected readonly step = signal<ResultStep>('score');
  /** L'animation de l'etape est finie : « Touche pour continuer » s'affiche. */
  protected readonly canContinue = signal(false);
  /** Niveau affiche sur la barre d'XP : l'ancien, jusqu'a ce que la barre deborde. */
  protected readonly levelShown = signal(0);
  private stepTimeline: gsap.core.Timeline | null = null;

  protected readonly hasReward = computed(() => {
    const r = this.result();
    return !!r && ((r.won && !this.subscriptionMode()) || !!r.cashbackCredits || !!r.keyFound);
  });
  protected readonly steps = computed<ResultStep[]>(() => {
    if (!this.result()) {
      return [];
    }
    const g = this.gain();
    const list: ResultStep[] = ['score'];
    if (this.hasReward()) {
      list.push('reward');
    }
    if (g && (g.xp > 0 || g.levelUp)) {
      list.push('progress');
    }
    if (g && (g.missionsDone.length || g.newBadges.length)) {
      list.push('badges');
    }
    list.push('recap');
    return list;
  });
  private readonly scoreComments = inject(ScoreCommentsService);
  /** Commentaire tire au hasard dans la banque du back-office, selon la note obtenue. */
  protected readonly resultTitle = computed(() => {
    const r = this.result();
    return r ? this.scoreComments.pick(r.correctCount ?? 0, this.total()) : '';
  });
  private readonly loadScoreComments = void this.scoreComments.load();

  private readonly content = viewChild(IonContent);
  private readonly quitModal = viewChild('quitModal', { read: IonModal });
  private readonly termsModal = viewChild('termsModal', { read: IonModal });

  /**
   * Une question longue ou illustree peut depasser l'ecran : la page defile, et
   * chaque nouvelle question repart du haut (enonce visible avant les choix).
   */
  private readonly scrollOnQuestion = effect(() => {
    if (this.question()) {
      void this.content()?.scrollToTop(0);
    }
  });

  protected readonly solo = computed(() => this.quiz()?.gameMode === 'SOLO');
  private readonly subscription = inject(SubscriptionStateService);
  /** Mode abonnement : solo gratuit, ni prix ni prime ; un sans-faute d'abonne peut donner une cle. */
  protected readonly subscriptionMode = this.subscription.enabled;
  protected readonly canPlayMore = this.subscription.canPlayMore;
  protected readonly perfect = computed(() => {
    const r = this.result();
    return !!r && r.correctCount != null && r.correctCount === this.total();
  });
  protected readonly total = computed(() => this.game()?.totalQuestions ?? this.quiz()?.questionsPerGame ?? 0);
  private readonly questionDurationMs = computed(
    () => (this.game()?.questionDurationSeconds ?? this.quiz()?.questionDurationSeconds ?? 1) * 1000,
  );
  protected readonly seconds = computed(() => Math.ceil(this.questionRemainingMs() / 1000));
  protected readonly timeRatio = computed(() =>
    Math.max(0, Math.min(1, this.questionRemainingMs() / this.questionDurationMs())),
  );
  protected readonly hurry = computed(
    () =>
      this.phase() === 'playing' &&
      this.questionRemainingMs() <= Math.min(5_000, this.questionDurationMs() * 0.4),
  );
  protected readonly canAfford = computed(() => {
    const wallet = this.state.wallet();
    const quiz = this.quiz();
    return this.isTester() || (!!wallet && !!quiz && wallet.creditBalance >= quiz.ticketPriceCredits);
  });
  protected readonly stars = computed(() => {
    const r = this.result();
    if (!r || !r.correctCount || !this.total()) {
      return 0;
    }
    const ratio = r.correctCount / this.total();
    return ratio >= 1 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.3 ? 1 : 0;
  });
  protected readonly newRecord = computed(() => {
    const r = this.result();
    const before = this.previousBest();
    return !this.solo() && !!r && r.score != null && before != null && r.score > before;
  });

  /**
   * Solo : encore une partie possible aujourd'hui sur ce sujet (playsLeft compte encore
   * celle qui vient d'etre jouee). Mode payant : seulement si le joueur peut payer.
   */
  protected readonly canReplaySolo = computed(() => {
    const left = this.playsLeft();
    if (!this.solo() || (left !== null && left <= 1)) {
      return false;
    }
    return this.subscriptionMode() || !!this.quiz()?.free || this.canAfford();
  });

  /** Solo : retour a l'ecran d'avant-partie (regles, limites et prix rafraichis). */
  protected replaySolo(): void {
    this.stepTimeline?.kill();
    this.result.set(null);
    this.game.set(null);
    this.question.set(null);
    this.answers = [];
    this.marks.set([]);
    this.streak.set(0);
    this.phase.set('loading');
    void this.prepare();
  }

  protected missionTarget(id: MissionId): number {
    return id === 'CORRECT_TEN' ? 10 : id === 'TWO_SUBJECTS' ? 2 : 1;
  }

  /** Toucher l'ecran : termine vite l'animation en cours, sinon passe a l'etape suivante. */
  protected advance(): void {
    if (this.step() === 'recap') {
      return;
    }
    if (this.stepTimeline?.isActive()) {
      // Avance rapide : les sons et effets de l'etape se jouent quand meme.
      this.stepTimeline.timeScale(5);
      return;
    }
    const list = this.steps();
    this.goToStep(list[list.indexOf(this.step()) + 1] ?? 'recap');
  }

  protected skipSteps(event: Event): void {
    event.stopPropagation();
    this.feedback.tap();
    this.goToStep('recap');
  }

  private goToStep(step: ResultStep): void {
    this.stepTimeline?.kill();
    this.stepTimeline = null;
    this.canContinue.set(false);
    this.step.set(step);
    if (step !== 'score') {
      this.sound.play('whoosh');
      this.feedback.impact('light');
    }
    void this.content()?.scrollToTop(0);
    afterNextRender(() => this.animateStep(step), { injector: this.injector });
  }

  /** Entree de l'etape : elements [data-in] en cascade, puis l'effet propre a l'etape. */
  private animateStep(step: ResultStep): void {
    const root = this.stage()?.nativeElement;
    const r = this.result();
    if (!root || !r || this.step() !== step) {
      return;
    }
    const g = this.gain();
    if (step === 'progress' && g) {
      this.levelShown.set(g.levelUp ? g.level - 1 : g.level);
    }
    if (this.motion.reduced()) {
      this.levelShown.set(g?.level ?? 0);
      this.stepEffects(step, root, null);
      this.canContinue.set(true);
      return;
    }
    const tl = gsap.timeline({ onComplete: () => this.canContinue.set(true) });
    this.stepTimeline = tl;
    const items = root.querySelectorAll('[data-in]');
    if (items.length) {
      tl.from(items, { y: 36, opacity: 0, scale: 0.85, duration: 0.45, ease: 'back.out(1.8)', stagger: 0.12 });
    }
    this.stepEffects(step, root, tl);
  }

  private stepEffects(step: ResultStep, root: HTMLElement, tl: gsap.core.Timeline | null): void {
    const r = this.result()!;
    const g = this.gain();
    const at = (el: Element | null) => el ?? undefined;
    switch (step) {
      case 'score': {
        const stars = Array.from(root.querySelectorAll<HTMLElement>('.star'));
        stars.forEach((el, i) => {
          const lit = i < this.stars();
          const time = 0.3 + i * 0.25;
          tl?.from(el, { scale: 0, rotation: -140, duration: 0.5, ease: 'back.out(2.6)' }, time);
          if (lit) {
            const fire = () => {
              this.sound.play('star');
              this.feedback.impact(i === 2 ? 'medium' : 'light');
              void this.fx.sparkle(el, 16);
            };
            tl ? tl.call(fire, [], time + 0.3) : undefined;
          }
        });
        if (this.perfect() || r.won) {
          tl ? tl.call(() => void this.fx.confetti(at(root.querySelector('.stars'))), [], '>') : undefined;
        }
        // Le temps du compteur de score.
        tl?.to({}, { duration: 0.5 });
        break;
      }
      case 'reward': {
        const amount = root.querySelector<HTMLElement>('.reward-amount');
        const key = root.querySelector<HTMLElement>('.key-found');
        const fire = () => {
          if (amount) {
            this.feedback.celebrate('coin', 'heavy');
            const from = { x: window.innerWidth / 2, y: window.innerHeight * 0.95 };
            void this.fx.coins(from, amount, 12, r.cashbackCredits && !r.won ? 'coin' : 'cash', () => {
              gsap.fromTo(amount, { scale: 1.18 }, { scale: 1, duration: 0.25, ease: 'back.out(3)', overwrite: true });
            });
          }
          if (key) {
            this.feedback.celebrate('badge', 'heavy');
            void this.fx.confetti(key, 90);
            void this.fx.sparkle(key.querySelector('raf-key-medal') ?? key, 24, 0xfff1a8);
          }
        };
        tl ? tl.call(fire, [], 0.35) : fire();
        tl?.to({}, { duration: 1.2 });
        break;
      }
      case 'progress': {
        if (!g) {
          break;
        }
        const fill = root.querySelector<HTMLElement>('.xp-fill');
        const banner = root.querySelector<HTMLElement>('.level-up');
        this.sound.play('success');
        if (!tl || !fill) {
          break;
        }
        tl.fromTo(fill, { width: `${g.barFrom * 100}%` }, { width: g.levelUp ? '100%' : `${g.barTo * 100}%`, duration: 1, ease: 'power2.out' }, 0.5);
        if (g.levelUp) {
          tl.call(() => {
            this.levelShown.set(g.level);
            this.feedback.celebrate('levelup', 'heavy');
            void this.fx.confetti(fill, 140);
          });
          tl.fromTo(fill, { width: '0%' }, { width: `${g.barTo * 100}%`, duration: 0.6, ease: 'power2.out' });
          if (banner) {
            tl.fromTo(banner, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(2.2)' }, '<');
          }
        }
        break;
      }
      case 'badges': {
        root.querySelectorAll<HTMLElement>('.unlock').forEach((el, i) => {
          const fire = () => {
            this.feedback.celebrate(el.classList.contains('badge') ? 'badge' : 'success', 'medium');
            void this.fx.sparkle(el.querySelector('raf-icon') ?? el, 20, 0xd6b3ff);
          };
          tl ? tl.call(fire, [], 0.3 + i * 0.12) : undefined;
        });
        break;
      }
      case 'recap':
        break;
    }
  }

  // BATCH : reponses donnees et chrono de reference.
  private answers: GameAnswer[] = [];
  /** Temps serveur ecoule au moment ou la reponse /start est arrivee. */
  private baseElapsedMs = 0;
  private receivedAt = 0;
  private durationMs = 0;
  /** Debut de la question en cours, en temps ecoule depuis le debut de la partie. */
  private questionStartMs = 0;

  // SEQUENTIAL : fin du chrono de la question en cours, en horloge de l'appareil.
  private questionEndsAt = 0;
  private pending: PendingAnswer | null = null;

  private timer: ReturnType<typeof setInterval> | null = null;
  /** Derniere seconde ayant joue le tic de fin de chrono. */
  private lastTickSecond = -1;
  private backButton: Subscription | null = null;

  ionViewWillEnter(): void {
    if (this.phase() === 'loading') {
      void this.prepare();
    }
  }

  ionViewDidEnter(): void {
    // Pendant la partie, pas de retour par balayage ni par le bouton Android.
    if (this.outlet) {
      this.outlet.swipeGesture = false;
    }
    this.backButton = this.platform.backButton.subscribeWithPriority(100, () => this.askQuit());
  }

  ionViewWillLeave(): void {
    if (this.outlet) {
      this.outlet.swipeGesture = true;
    }
    this.backButton?.unsubscribe();
    void closeModal(this.quitOpen, this.quitModal());
    void closeModal(this.termsOpen, this.termsModal());
  }

  ngOnDestroy(): void {
    this.stopTimer();
    this.backButton?.unsubscribe();
  }

  // --- Avant la partie -------------------------------------------------------------

  private async prepare(): Promise<void> {
    try {
      const [quiz, sessions] = await Promise.all([
        firstValueFrom(this.apiService.quiz(this.quizId)),
        firstValueFrom(this.apiService.mySessions(this.quizId)),
      ]);
      this.quiz.set(quiz);
      this.hasOngoing.set(sessions.some((s) => s.status === 'IN_PROGRESS'));

      if (quiz.gameMode === 'SOLO') {
        const [played, terms, offer] = await Promise.all([
          firstValueFrom(this.apiService.soloPlaysToday()),
          firstValueFrom(this.apiService.payoutTerms()),
          firstValueFrom(this.apiService.firstSoloOffer()).catch(() => ({ offered: false })),
          this.state.refreshWallet(),
        ]);
        this.firstGameOffered.set(offer.offered);
        const left = soloPlaysLeft(quiz, new Map(played.map((p) => [p.categoryId, p.played])));
        this.playsLeft.set(left);
        this.playedToday.set(left === 0);
        this.termsRequired.set(terms.required);
        this.termsVersion = terms.version;
      } else {
        const tickets = await firstValueFrom(this.apiService.quizTickets(this.quizId));
        this.activeTickets.set(tickets.filter((t) => t.status === 'ACTIVE').length);
        const scores = sessions.filter((s) => s.status === 'SUBMITTED').map((s) => s.score ?? 0);
        this.previousBest.set(scores.length ? Math.max(...scores) : null);
      }
      this.phase.set('intro');
    } catch (e) {
      this.fail(errorMessage(e));
    }
  }

  protected launch(): void {
    this.feedback.tap();
    // Progression avant la partie, pour montrer l'XP gagnee a la fin.
    void firstValueFrom(this.apiService.progress()).then((p) => (this.progressBefore = p)).catch(() => undefined);
    // Une partie deja commencee reprend sans condition ; une nouvelle attend l'accord.
    if (this.termsRequired() && !this.hasOngoing()) {
      this.termsChecked.set(false);
      this.termsOpen.set(true);
      return;
    }
    if (this.hasOngoing()) {
      void this.begin();
      return;
    }
    // 3, 2, 1 : le chrono serveur ne demarre qu'a l'appel de /start, apres le decompte.
    this.phase.set('countdown');
    this.countdown.set(3);
    this.sound.play('count');
    const tick = setInterval(() => {
      const next = this.countdown() - 1;
      this.feedback.tap(next <= 0 ? 'go' : 'count');
      if (next <= 0) {
        clearInterval(tick);
        void this.begin();
      } else {
        this.countdown.set(next);
      }
    }, 800);
  }

  private async begin(): Promise<void> {
    this.phase.set('starting');
    try {
      const q = this.quiz();
      const seen = q && q.gameMode === 'SOLO'
        ? { expectedPriceCredits: q.ticketPriceCredits, expectedPrizeHtg: q.soloPrizeHtg ?? null, expectedQuestions: q.questionsPerGame,
            expectedQuestionSeconds: q.questionDurationSeconds }
        : undefined;
      const game = await firstValueFrom(this.apiService.startGame(this.quizId, seen));
      this.game.set(game);
      void this.state.refreshWallet();

      if (game.playMode === 'SEQUENTIAL') {
        this.showCurrent(game.current);
      } else {
        await this.beginBatch(game);
      }
      if (game.resumed && this.phase() === 'playing') {
        void this.feedback.toast(t('Partie reprise : les questions expirées entre-temps comptent sans réponse.'));
      }
    } catch (e) {
      // Accord demande entre-temps (premier sans-faute sur un autre appareil) : on le propose.
      if (errorCode(e) === 'SOLO_PAYOUT_TERMS_REQUIRED') {
        this.termsRequired.set(true);
        this.phase.set('intro');
        this.termsChecked.set(false);
        this.termsOpen.set(true);
        return;
      }
      // Prix, prime, nombre de questions ou temps par question changes depuis l'ouverture de l'ecran : rien n'a
      // ete debite. On affiche les nouvelles valeurs, le joueur relance s'il est d'accord.
      if (errorCode(e) === 'SOLO_TERMS_CHANGED') {
        try {
          this.quiz.set(await firstValueFrom(this.apiService.quiz(this.quizId)));
          void this.state.refreshWallet();
          this.rulesChanged.set(true);
          this.phase.set('intro');
          return;
        } catch {
          // Rechargement impossible : message d'erreur classique ci-dessous.
        }
      }
      this.fail(errorMessage(e), errorCode(e));
    }
  }

  protected toggleTerms(event: Event): void {
    this.termsChecked.set((event.target as HTMLInputElement).checked);
  }

  /** « Plus tard » : la fenetre se ferme, la partie n'est pas lancee. */
  protected async laterTerms(): Promise<void> {
    await closeModal(this.termsOpen, this.termsModal());
  }

  protected async acceptTerms(): Promise<void> {
    if (!this.termsChecked() || this.termsBusy()) {
      return;
    }
    this.termsBusy.set(true);
    try {
      const terms = await firstValueFrom(this.apiService.acceptPayoutTerms(this.termsVersion));
      this.termsRequired.set(terms.required);
      await closeModal(this.termsOpen, this.termsModal());
      this.launch();
    } catch (e) {
      // Texte change entre-temps : on recharge la version a accepter.
      if (errorCode(e) === 'PAYOUT_TERMS_OUTDATED') {
        const terms = await firstValueFrom(this.apiService.payoutTerms()).catch(() => null);
        if (terms) {
          this.termsVersion = terms.version;
        }
      }
      void this.feedback.error(e);
    } finally {
      this.termsBusy.set(false);
    }
  }

  // --- BATCH -------------------------------------------------------------------------

  private async beginBatch(game: GameStart): Promise<void> {
    this.receivedAt = performance.now();
    this.durationMs = game.durationSeconds * 1000;
    this.baseElapsedMs = Math.max(0, this.durationMs - game.remainingMs);

    const saved = await storage.getJson<SavedGame>(this.storageKey(game.sessionId));
    this.answers = game.resumed && saved?.sessionId === game.sessionId ? this.validPrefix(game, saved.answers) : [];
    this.questionStartMs = this.answers[this.answers.length - 1]?.elapsedMs ?? 0;

    this.catchUp();
    if (this.answers.length >= game.questions.length || game.remainingMs <= 0) {
      await this.submit();
      return;
    }
    this.showBatchQuestion();
    this.phase.set('playing');
    this.fx.warmUp();
    this.startTimer();
  }

  /** Reponses sauvegardees qui correspondent bien, dans l'ordre, aux questions de la partie. */
  private validPrefix(game: GameStart, saved: GameAnswer[]): GameAnswer[] {
    const valid: GameAnswer[] = [];
    for (let i = 0; i < saved.length && i < game.questions.length; i++) {
      const question = game.questions[i];
      const answer = saved[i];
      if (answer.questionId !== question.id) {
        break;
      }
      if (answer.choiceId !== null && !question.choices.some((c) => c.id === answer.choiceId)) {
        break;
      }
      valid.push(answer);
    }
    return valid;
  }

  /**
   * Questions expirees pendant une absence : chacune compte sans reponse, a
   * l'instant ou son chrono s'est termine.
   */
  private catchUp(): void {
    const game = this.game();
    if (!game) {
      return;
    }
    const duration = this.questionDurationMs();
    let changed = false;
    while (this.answers.length < game.questions.length && this.elapsedNow() >= this.questionStartMs + duration) {
      this.questionStartMs += duration;
      this.answers.push({ questionId: game.questions[this.answers.length].id, choiceId: null, elapsedMs: this.questionStartMs });
      changed = true;
    }
    if (changed) {
      this.save();
    }
  }

  private showBatchQuestion(): void {
    const game = this.game();
    const i = this.answers.length;
    this.index.set(i);
    this.question.set(game?.questions[i] ?? null);
    this.questionRemainingMs.set(Math.max(0, this.questionStartMs + this.questionDurationMs() - this.elapsedNow()));
  }

  /** Enregistre la reponse (ou l'absence de reponse) a la question en cours et passe a la suivante. */
  private recordBatch(choiceId: number | null): void {
    const game = this.game();
    const question = this.question();
    if (!game || !question) {
      return;
    }
    const end = this.questionStartMs + this.questionDurationMs();
    const elapsedMs =
      choiceId === null ? end : Math.round(Math.min(end, Math.max(this.questionStartMs, this.elapsedNow())));
    this.answers.push({ questionId: question.id, choiceId, elapsedMs });
    this.questionStartMs = elapsedMs;
    this.save();

    if (this.answers.length >= game.questions.length) {
      void this.submit();
    } else {
      this.showBatchQuestion();
    }
  }

  /** Temps ecoule depuis le debut de la partie, vu du serveur. */
  private elapsedNow(): number {
    return this.baseElapsedMs + (performance.now() - this.receivedAt);
  }

  private save(): void {
    const game = this.game();
    if (game) {
      void storage.setJson(this.storageKey(game.sessionId), {
        sessionId: game.sessionId,
        answers: this.answers,
      } satisfies SavedGame);
    }
  }

  // --- SEQUENTIAL --------------------------------------------------------------------

  /** @param receivedAt instant de reception : le chrono se compte depuis la reponse du serveur. */
  private showCurrent(current: CurrentQuestion | null, receivedAt = performance.now()): void {
    if (!current) {
      // Partie deja terminee cote serveur (reprise apres la derniere reponse).
      void this.nav.navigateBack(this.backUrl());
      return;
    }
    this.question.set(current.question);
    this.index.set(current.question.position - 1);
    this.questionEndsAt = receivedAt + current.remainingMs;
    this.questionRemainingMs.set(current.remainingMs);
    this.phase.set('playing');
    this.startTimer();
  }

  private async sendAnswer(answer: PendingAnswer): Promise<void> {
    const game = this.game();
    if (!game) {
      return;
    }
    this.pending = answer;
    try {
      const turn = await firstValueFrom(this.apiService.answerQuestion(game.sessionId, answer.questionId, answer.choiceId));
      this.pending = null;
      this.onTurn(turn, answer);
    } catch (e) {
      this.fail(errorMessage(e), errorCode(e));
    }
  }

  private onTurn(turn: GameTurn, sent: PendingAnswer): void {
    if (sent.choiceId !== null && !turn.accepted) {
      void this.feedback.toast(t("Trop tard : cette réponse n'a pas été retenue."));
    }
    if (turn.correct != null && sent.choiceId !== null && turn.accepted) {
      // Juste / faux (solo) : le serveur fait partir la question suivante apres la pause.
      const receivedAt = performance.now();
      const correct = turn.correct;
      this.verdict.set(correct);
      this.marks.update((marks) => {
        const next = marks.length ? [...marks] : Array<boolean | null>(this.total()).fill(null);
        next[this.index()] = correct;
        return next;
      });
      this.streak.set(correct ? this.streak() + 1 : 0);
      this.sound.play(correct ? 'success' : 'error');
      void this.feedback.buzz(correct ? 'success' : 'error');
      afterNextRender(() => this.verdictEffects(sent.choiceId, correct), { injector: this.injector });
      setTimeout(() => {
        this.verdict.set(null);
        this.goOn(turn, receivedAt);
      }, VERDICT_MS);
      return;
    }
    this.goOn(turn, performance.now());
  }

  /** Juste : rebond et etincelles vertes (flamme si serie) ; faux : le choix tremble. */
  private verdictEffects(choiceId: number | null, correct: boolean): void {
    const root = this.host.nativeElement as HTMLElement;
    const button = choiceId == null ? null : root.querySelector(`[data-choice="${choiceId}"]`);
    if (!correct) {
      this.fx.bad(button);
      return;
    }
    this.fx.good(button);
    if (this.streak() >= 2) {
      this.sound.play('star');
      this.fx.pop(root.querySelector('.streak'));
    }
  }

  private goOn(turn: GameTurn, receivedAt: number): void {
    this.picked.set(null);
    if (turn.result) {
      this.showResult(turn.result);
    } else {
      this.showCurrent(turn.next, receivedAt);
    }
  }

  // --- Chrono et reponses ------------------------------------------------------------

  private startTimer(): void {
    this.stopTimer();
    this.timer = setInterval(() => this.tick(), 100);
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private tick(): void {
    if (this.phase() !== 'playing' || this.picked() !== null) {
      return;
    }
    const remaining =
      this.game()?.playMode === 'SEQUENTIAL'
        ? this.questionEndsAt - performance.now()
        : this.questionStartMs + this.questionDurationMs() - this.elapsedNow();
    this.questionRemainingMs.set(Math.max(0, remaining));
    // Tic a chaque seconde de la fin du chrono (bandeau rouge « hurry »).
    if (this.hurry() && this.seconds() !== this.lastTickSecond && remaining > 0) {
      this.lastTickSecond = this.seconds();
      this.feedback.impact('light');
      this.sound.play('tick');
    }
    if (remaining <= 0) {
      this.expire();
    }
  }

  /** Chrono de la question ecoule : elle compte sans reponse. */
  private expire(): void {
    const question = this.question();
    if (!question) {
      return;
    }
    void this.feedback.buzz('warning');
    this.sound.play('timeout');
    this.missed.set(true);
    setTimeout(() => this.missed.set(false), MISSED_FLASH_MS);

    if (this.game()?.playMode === 'SEQUENTIAL') {
      // Pas de choix possible pendant l'envoi : -1 ne correspond a aucune proposition.
      this.picked.set(-1);
      void this.sendAnswer({ questionId: question.id, choiceId: null });
    } else {
      this.recordBatch(null);
    }
  }

  protected choose(choiceId: number, event?: Event): void {
    const question = this.question();
    if (!question || this.phase() !== 'playing' || this.picked() !== null) {
      return;
    }
    // Son neutre : la reponse est enregistree, sans dire si elle est juste (revelation differee).
    this.feedback.tap('answer');
    this.feedback.impact('medium');
    this.fx.press(event?.currentTarget as Element | undefined);
    this.picked.set(choiceId);

    if (this.game()?.playMode === 'SEQUENTIAL') {
      // Le serveur horodate a la reception : on envoie tout de suite, l'animation
      // tourne pendant l'aller-retour.
      void this.sendAnswer({ questionId: question.id, choiceId });
      return;
    }
    setTimeout(() => {
      this.picked.set(null);
      this.recordBatch(choiceId);
    }, NEXT_DELAY_MS);
  }

  // --- Fin de partie -----------------------------------------------------------------

  /** BATCH : envoie toutes les reponses. */
  protected async submit(): Promise<void> {
    const game = this.game();
    if (!game) {
      return;
    }
    this.stopTimer();
    this.phase.set('submitting');
    this.error.set(null);
    const clientDurationMs = Math.round(Math.min(this.durationMs, this.elapsedNow()));
    try {
      const result = await firstValueFrom(this.apiService.submitGame(game.sessionId, this.answers, clientDurationMs));
      await storage.remove(this.storageKey(game.sessionId));
      this.showResult(result);
    } catch (e) {
      const code = errorCode(e);
      if (code === 'GAME_SESSION_CLOSED' || code === 'GAME_TIME_EXPIRED') {
        await storage.remove(this.storageKey(game.sessionId));
      }
      this.fail(errorMessage(e), code);
    }
  }

  private showResult(result: GameResult): void {
    this.stopTimer();
    this.gain.set(null);
    const before = this.progressBefore;
    void firstValueFrom(this.apiService.progress())
      .then((after) => this.gain.set(progressGain(before, after)))
      .catch(() => undefined);
    this.result.set(result);
    this.phase.set('result');
    // Premiere partie terminee : l'invitation a installer l'app peut devenir due.
    void this.invites.check();
    this.goToStep('score');
    const lost = result.gameMode === 'SOLO' && !result.won;
    void this.feedback.buzz(lost ? 'warning' : 'success');
    this.sound.play(lost ? 'lose' : 'win');
    void this.state.refreshWallet();
    if (result.gameMode !== 'SOLO') {
      void this.refreshTickets();
    }
  }

  private async refreshTickets(): Promise<void> {
    try {
      const tickets = await firstValueFrom(this.apiService.quizTickets(this.quizId));
      this.activeTickets.set(tickets.filter((t) => t.status === 'ACTIVE').length);
    } catch {
      this.activeTickets.set(0);
    }
  }

  // --- Sortie ------------------------------------------------------------------------

  protected askQuit(): void {
    const phase = this.phase();
    if (phase === 'playing' || phase === 'countdown' || phase === 'starting') {
      this.quitOpen.set(true);
    } else if (phase !== 'submitting') {
      this.leave();
    }
  }

  /** Classement du quiz solo (preuve sociale), avant de payer sa partie. */
  protected openRanking(): void {
    void this.nav.navigateForward(`/quiz/${this.quizId}/classement-solo`);
  }

  protected async leave(): Promise<void> {
    this.stopTimer();
    await closeModal(this.quitOpen, this.quitModal());
    void this.nav.navigateBack(this.backUrl());
  }

  /** Apres une cle trouvee : la partie est finie, retour sur l'Actualite ensuite. */
  protected openSubscription(): void {
    void this.nav.navigateForward('/abonnement');
  }

  protected openHunt(): void {
    this.stopTimer();
    void this.nav.navigateRoot('/chasse');
  }

  protected async goTopUp(): Promise<void> {
    await closeModal(this.quitOpen, this.quitModal());
    void this.nav.navigateForward('/portefeuille/recharger');
  }

  protected replay(): void {
    this.previousBest.set(Math.max(this.previousBest() ?? 0, this.result()?.score ?? 0));
    this.stepTimeline?.kill();
    this.result.set(null);
    this.game.set(null);
    this.question.set(null);
    this.answers = [];
    this.marks.set([]);
    this.streak.set(0);
    this.hasOngoing.set(false);
    if (this.activeTickets() > 0) {
      this.launch();
    } else {
      void this.nav.navigateBack(`/quiz/${this.quizId}`);
    }
  }

  private backUrl(): string {
    if (!this.solo()) {
      return `/quiz/${this.quizId}`;
    }
    return this.soloCategory
      ? `/accueil?onglet=solo&categorie=${encodeURIComponent(this.soloCategory)}`
      : '/accueil?onglet=solo';
  }

  private fail(message: string, code: string | null = null): void {
    this.stopTimer();
    this.error.set(message);
    this.failCode = code;
    this.phase.set('failed');
    void this.feedback.buzz('error');
    this.sound.play('error');
  }

  protected failCode: string | null = null;

  /** Echec passager (reseau) apres le demarrage : les reponses ne sont pas perdues, on peut reessayer. */
  protected canRetry(): boolean {
    return !!this.game() && this.result() === null && (!this.failCode || this.failCode === 'INTERNAL_ERROR');
  }

  protected retry(): void {
    if (this.pending) {
      // SEQUENTIAL : le serveur reconnait un envoi rejoue (meme question).
      this.phase.set('playing');
      void this.sendAnswer(this.pending);
    } else {
      void this.submit();
    }
  }

  protected retryStart(): void {
    this.phase.set('loading');
    this.error.set(null);
    void this.prepare();
  }

  private storageKey(sessionId: number): string {
    return `raf-game-${sessionId}`;
  }
}
