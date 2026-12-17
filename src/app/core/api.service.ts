import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { api } from './api-url';
import {
  CommunityComment,
  CommunitySummary,
  CommunityType,
  ReportReason,
  AppConfig,
  HomeTabsConfig,
  AppNotification,
  FirstSoloInvite,
  FirstSoloInviteChannel,
  InviteChannel,
  PlayerInvites,
  Category,
  DepositNumbers,
  DeviceSession,
  GameAnswer,
  GameMode,
  GameOutcome,
  GameResult,
  GameStart,
  GameTurn,
  Invite,
  LeaderTransfer,
  LeaderTransferConfig,
  LeaderTransferPlayer,
  Leaderboard,
  SoloLeaderboard,
  MessageResponse,
  Hunt,
  NewsItem,
  NotificationPreference,
  Page,
  PlayerStats,
  PracticeAnswerResult,
  PracticeOverview,
  PracticeSession,
  Progress,
  Quiz,
  SoloSubjectPlays,
  Ticket,
  OnlineTopUpConfig,
  PayoutConfig,
  WithdrawalCodesConfig,
  CodeSentResponse,
  TopUp,
  TopUpAvailability,
  Transaction,
  User,
  Wallet,
  Withdrawal,
  WithdrawalRequest,
  WinningsConversion,
  PayoutTerms,
  SubscriptionQuote,
  SubscriptionStatus,
  ScoreComments,
} from './models';

function paging(page: number, size: number): HttpParams {
  return new HttpParams().set('page', page).set('size', size);
}

/** Endpoints de l'API utilises par l'application joueur. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  // --- Compte -----------------------------------------------------------------

  /** Guide de demarrage fait ou refuse : il n'est plus propose a ce compte. */
  onboardingDone(): Observable<User> {
    return this.http.post<User>(api('/me/onboarding/done'), {});
  }

  me(): Observable<User> {
    return this.http.get<User>(api('/me'));
  }

  /** Statistiques personnelles (onglet Actualite). */
  myStats(): Observable<PlayerStats> {
    return this.http.get<PlayerStats>(api('/me/stats'));
  }

  /** La Chasse aux Cles : prime, cles, classement, tableau d'honneur. */
  hunt(): Observable<Hunt> {
    return this.http.get<Hunt>(api('/bounty'));
  }

  /** Actualites publiees, epinglees d'abord. */
  news(page = 0, size = 10): Observable<Page<NewsItem>> {
    return this.http.get<Page<NewsItem>>(api('/news'), { params: paging(page, size) });
  }

  // --- Communaute (j'aime et commentaires) -------------------------------------

  communitySummary(type: CommunityType, id: number): Observable<CommunitySummary> {
    return this.http.get<CommunitySummary>(api(`/community/${type}/${id}`));
  }

  /** Etat de plusieurs elements ; les elements invisibles sont ignores. */
  communitySummaries(type: CommunityType, ids: number[]): Observable<CommunitySummary[]> {
    return this.http.get<CommunitySummary[]>(api(`/community/${type}/summaries`),
      { params: new HttpParams().set('ids', ids.join(',')) });
  }

  like(type: CommunityType, id: number, on: boolean): Observable<CommunitySummary> {
    const url = api(`/community/${type}/${id}/like`);
    return on ? this.http.post<CommunitySummary>(url, {}) : this.http.delete<CommunitySummary>(url);
  }

  comments(type: CommunityType, id: number, page = 0, size = 20): Observable<Page<CommunityComment>> {
    return this.http.get<Page<CommunityComment>>(api(`/community/${type}/${id}/comments`), { params: paging(page, size) });
  }

  replies(commentId: number, page = 0, size = 50): Observable<Page<CommunityComment>> {
    return this.http.get<Page<CommunityComment>>(api(`/community/comments/${commentId}/replies`),
      { params: paging(page, size) });
  }

  postComment(type: CommunityType, id: number, body: string, parentId: number | null): Observable<CommunityComment> {
    return this.http.post<CommunityComment>(api(`/community/${type}/${id}/comments`), { body, parentId });
  }

  editComment(commentId: number, body: string): Observable<CommunityComment> {
    return this.http.put<CommunityComment>(api(`/community/comments/${commentId}`), { body });
  }

  deleteComment(commentId: number): Observable<unknown> {
    return this.http.delete(api(`/community/comments/${commentId}`));
  }

  reportComment(commentId: number, reason: ReportReason): Observable<unknown> {
    return this.http.post(api(`/community/comments/${commentId}/report`), { reason });
  }

  likeComment(commentId: number, on: boolean): Observable<{ likeCount: number; liked: boolean }> {
    const url = api(`/community/comments/${commentId}/like`);
    return on ? this.http.post<{ likeCount: number; liked: boolean }>(url, {})
      : this.http.delete<{ likeCount: number; liked: boolean }>(url);
  }

  /** Lien d'inscription a partager, avec ce joueur pour parrain. */
  invite(): Observable<Invite> {
    return this.http.get<Invite>(api('/me/invite'));
  }

  forgotPassword(email: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/auth/password/forgot'), { email: email.trim() });
  }

  resetPassword(token: string, newPassword: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/auth/password/reset'), { token, newPassword });
  }

  changePassword(currentPassword: string, newPassword: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/auth/password/change'), { currentPassword, newPassword });
  }

  /** Corrige le numero, tant qu'il n'est pas verifie. */
  correctPhone(password: string, phone: string): Observable<User> {
    return this.http.post<User>(api('/me/phone'), { password, phone });
  }

  /** Corrige l'email, tant qu'il n'est pas verifie : un nouveau lien part a la nouvelle adresse. */
  correctEmail(password: string, email: string): Observable<User> {
    return this.http.post<User>(api('/me/email'), { password, email });
  }

  /** Supprime (anonymise) le compte. forfeitBalance : le joueur renonce a son solde. */
  deleteAccount(password: string, forfeitBalance: boolean): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/me/delete'), { password, forfeitBalance });
  }

  verifyEmail(token: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/auth/email/verify'), { token });
  }

  /** Confirme l'email avec le code a 6 chiffres recu dans le meme email que le lien. */
  verifyEmailCode(code: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/auth/email/verify-code'), { code });
  }

  resendVerification(email: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/auth/email/resend'), { email });
  }

  sendPhoneOtp(): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/auth/phone/send-otp'), {});
  }

  verifyPhone(code: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/auth/phone/verify'), { code });
  }

  sessions(): Observable<DeviceSession[]> {
    return this.http.get<DeviceSession[]>(api('/me/sessions'));
  }

  revokeSession(id: number): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(api(`/me/sessions/${id}`));
  }

  revokeAllSessions(): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(api('/me/sessions'));
  }

  // --- Quiz et tickets ---------------------------------------------------------

  quizzes(page = 0, size = 30, mode: GameMode = 'GROUP'): Observable<Page<Quiz>> {
    return this.http.get<Page<Quiz>>(api('/quizzes'), { params: paging(page, size).set('mode', mode) });
  }

  /** Categories actives, tous modes confondus : un parent peut ne servir a aucun quiz. */
  categories(): Observable<Category[]> {
    return this.http.get<Category[]>(api('/categories'));
  }

  quiz(id: number): Observable<Quiz> {
    return this.http.get<Quiz>(api(`/quizzes/${id}`));
  }

  buyTicket(quizId: number, idempotencyKey: string): Observable<Ticket> {
    return this.http.post<Ticket>(api(`/quizzes/${quizId}/tickets`), { idempotencyKey });
  }

  quizTickets(quizId: number): Observable<Ticket[]> {
    return this.http.get<Ticket[]>(api(`/quizzes/${quizId}/tickets`));
  }

  myTickets(page = 0, size = 100): Observable<Page<Ticket>> {
    return this.http.get<Page<Ticket>>(api('/tickets'), { params: paging(page, size) });
  }

  vote(quizId: number, topicId: number): Observable<Quiz> {
    return this.http.post<Quiz>(api(`/quizzes/${quizId}/vote/${topicId}`), {});
  }

  /** Classement d'un quiz solo : meilleur score et gains par joueur, noms masques. */
  soloLeaderboard(quizId: number): Observable<SoloLeaderboard> {
    return this.http.get<SoloLeaderboard>(api(`/quizzes/${quizId}/solo-leaderboard`));
  }

  leaderboard(quizId: number, page = 0, size = 50): Observable<Leaderboard> {
    return this.http.get<Leaderboard>(api(`/quizzes/${quizId}/leaderboard`), { params: paging(page, size) });
  }

  // --- Progression et entrainement --------------------------------------------

  /** XP, niveau, missions du jour et badges. */
  progress(): Observable<Progress> {
    return this.http.get<Progress>(api('/me/progress'));
  }

  // --- Abonnements ---------------------------------------------------------------

  subscription(): Observable<SubscriptionStatus> {
    return this.http.get<SubscriptionStatus>(api('/subscription'));
  }

  subscriptionQuote(plan: string, promoCode: string | null): Observable<SubscriptionQuote> {
    let params = new HttpParams().set('plan', plan);
    if (promoCode) {
      params = params.set('promoCode', promoCode);
    }
    return this.http.get<SubscriptionQuote>(api('/subscription/quote'), { params });
  }

  subscribe(plan: string, promoCode: string | null): Observable<SubscriptionStatus> {
    return this.http.post<SubscriptionStatus>(api('/subscription'), { plan, promoCode });
  }

  setAutoRenew(autoRenew: boolean): Observable<SubscriptionStatus> {
    return this.http.put<SubscriptionStatus>(api('/subscription/auto-renew'), { autoRenew });
  }

  cancelDowngrade(): Observable<SubscriptionStatus> {
    return this.http.delete<SubscriptionStatus>(api('/subscription/next-plan'));
  }

  redeemPromo(code: string): Observable<SubscriptionStatus> {
    return this.http.post<SubscriptionStatus>(api('/subscription/redeem'), { code });
  }

  practice(): Observable<PracticeOverview> {
    return this.http.get<PracticeOverview>(api('/practice'));
  }

  /** Lance un entrainement (ou reprend celui en cours sur ce sujet). */
  startPractice(categoryId: number): Observable<PracticeSession> {
    return this.http.post<PracticeSession>(api('/practice/sessions'), { categoryId });
  }

  /** choiceId null : temps ecoule. La correction revient aussitot. */
  answerPractice(sessionId: number, questionId: number, choiceId: number | null): Observable<PracticeAnswerResult> {
    return this.http.post<PracticeAnswerResult>(api(`/practice/sessions/${sessionId}/answers`), { questionId, choiceId });
  }

  // --- Parties -----------------------------------------------------------------

  /**
   * Solo : {@code seen} = prix, prime, nombre de questions et temps par question affiches au joueur. S'ils ont
   * change entre-temps, le serveur refuse (SOLO_TERMS_CHANGED) sans rien debiter.
   */
  startGame(quizId: number,
    seen?: { expectedPriceCredits: number; expectedPrizeHtg: number | null; expectedQuestions: number;
      expectedQuestionSeconds: number }): Observable<GameStart> {
    return this.http.post<GameStart>(api('/game/start'), { quizId, ...(seen ?? {}) });
  }

  submitGame(sessionId: number, answers: GameAnswer[], clientDurationMs: number): Observable<GameResult> {
    return this.http.post<GameResult>(api('/game/submit'), { sessionId, answers, clientDurationMs });
  }

  /** SEQUENTIAL : repond a la question en cours (choiceId null : passer) et recoit la suivante. */
  answerQuestion(sessionId: number, questionId: number, choiceId: number | null): Observable<GameTurn> {
    return this.http.post<GameTurn>(api(`/game/${sessionId}/answer`), { questionId, choiceId });
  }

  // --- Recharge de ses joueurs par un leader ---------------------------------------

  leaderTransferConfig(): Observable<LeaderTransferConfig> {
    return this.http.get<LeaderTransferConfig>(api('/leader/transfers/config'));
  }

  /** Joueurs rattaches au leader ; recherche par nom ou chiffres du telephone. */
  leaderTransferPlayers(query: string, page = 0, size = 20): Observable<Page<LeaderTransferPlayer>> {
    let params = paging(page, size);
    if (query.trim()) {
      params = params.set('q', query.trim());
    }
    return this.http.get<Page<LeaderTransferPlayer>>(api('/leader/transfers/players'), { params });
  }

  leaderTransfers(page = 0, size = 10): Observable<Page<LeaderTransfer>> {
    return this.http.get<Page<LeaderTransfer>>(api('/leader/transfers'), { params: paging(page, size) });
  }

  /** Irreversible. Meme requestKey = meme recharge : un double envoi n'est applique qu'une fois. */
  leaderTransfer(playerId: number, credits: number, requestKey: string): Observable<LeaderTransfer> {
    return this.http.post<LeaderTransfer>(api('/leader/transfers'), { playerId, credits, requestKey });
  }

  /** Parties solo jouees aujourd'hui, sujet par sujet (comptes lies et appareil compris). */
  soloPlaysToday(): Observable<SoloSubjectPlays[]> {
    return this.http.get<SoloSubjectPlays[]>(api('/game/solo/plays-today'));
  }

  /** Premiere partie solo offerte : la prochaine partie payante du joueur l'est-elle ? */
  firstSoloOffer(): Observable<{ offered: boolean }> {
    return this.http.get<{ offered: boolean }>(api('/game/solo/first-game-offer'));
  }

  /** Accord du paiement des retraits par tranches : a accepter avant le solo ? */
  payoutTerms(): Observable<PayoutTerms> {
    return this.http.get<PayoutTerms>(api('/game/solo/payout-terms'));
  }

  acceptPayoutTerms(version: number): Observable<PayoutTerms> {
    return this.http.post<PayoutTerms>(api('/game/solo/payout-terms'), { version });
  }

  mySessions(quizId: number): Observable<GameResult[]> {
    return this.http.get<GameResult[]>(api('/game/sessions'), { params: { quizId } });
  }

  review(sessionId: number): Observable<GameOutcome> {
    return this.http.get<GameOutcome>(api(`/game/${sessionId}/review`));
  }

  // --- Portefeuille ------------------------------------------------------------

  wallet(): Observable<Wallet> {
    return this.http.get<Wallet>(api('/wallet'));
  }

  transactions(page = 0, size = 20): Observable<Page<Transaction>> {
    return this.http.get<Page<Transaction>>(api('/wallet/transactions'), { params: paging(page, size) });
  }

  topUps(page = 0, size = 20): Observable<Page<TopUp>> {
    return this.http.get<Page<TopUp>>(api('/wallet/topups'), { params: paging(page, size) });
  }

  /** Retraits MonCash / NatCash : envoi automatique actif et frais (lu sans connexion). */
  payoutConfig(): Observable<PayoutConfig> {
    return this.http.get<PayoutConfig>(api('/public/payouts'));
  }

  /** Les codes de retrait partent-ils par email (SMS indisponibles) ? Lu sans connexion. */
  withdrawalCodesConfig(): Observable<WithdrawalCodesConfig> {
    return this.http.get<WithdrawalCodesConfig>(api('/public/withdrawal-codes'));
  }

  /** Une recharge ; une recharge en ligne en attente est reverifiee aupres de la passerelle. */
  topUp(id: number): Observable<TopUp> {
    return this.http.get<TopUp>(api(`/wallet/topups/${id}`));
  }

  /** Recharge en ligne MonCash / NatCash : disponibilite, frais et bornes (lu sans connexion). */
  onlineTopUpConfig(): Observable<OnlineTopUpConfig> {
    return this.http.get<OnlineTopUpConfig>(api('/public/online-topup'));
  }

  /** Lance une recharge en ligne ; le joueur paie ensuite sur `paymentUrl`. Frais en plus du montant. */
  startOnlineTopUp(amountHtg: number, provider: 'MONCASH' | 'NATCASH'): Observable<TopUp> {
    return this.http.post<TopUp>(api('/wallet/topups/online'), { amountHtg, provider });
  }

  /** Commentaires de fin de partie selon la note, regles au back-office (lu sans connexion). */
  scoreComments(): Observable<ScoreComments> {
    return this.http.get<ScoreComments>(api('/public/score-comments'));
  }

  /** Invitation au premier quiz solo ; null si le joueur n'est pas concerne. */
  firstSoloInvite(): Observable<FirstSoloInvite | null> {
    return this.http.get<FirstSoloInvite | null>(api('/me/first-solo-invite'));
  }

  firstSoloInviteShown(quizId: number): Observable<void> {
    return this.http.post<void>(api('/me/first-solo-invite/shown'), { quizId });
  }

  firstSoloInviteDismissed(): Observable<void> {
    return this.http.post<void>(api('/me/first-solo-invite/dismissed'), {});
  }

  /** Fiche du quiz ouverte depuis la fenetre, l'email ou le push. */
  firstSoloInviteClicked(channel: FirstSoloInviteChannel): Observable<void> {
    return this.http.post<void>(api('/me/first-solo-invite/click'), { channel });
  }

  /** Toutes les invitations du joueur (premier quiz solo, installation...) et leur ordre. */
  invites(): Observable<PlayerInvites> {
    return this.http.get<PlayerInvites>(api('/me/invites'));
  }

  installInviteShown(): Observable<void> {
    return this.http.post<void>(api('/me/install-invite/shown'), {});
  }

  installInviteDismissed(): Observable<void> {
    return this.http.post<void>(api('/me/install-invite/dismissed'), {});
  }

  /** Invitation a installer suivie depuis la fenetre, l'email ou le push. */
  installInviteClicked(channel: InviteChannel): Observable<void> {
    return this.http.post<void>(api('/me/install-invite/click'), { channel });
  }

  /** L'app tourne installee (ecran d'accueil ou application) : l'invitation a installer s'arrete. */
  appInstalled(platform: string): Observable<void> {
    return this.http.post<void>(api('/me/app-install'), { platform });
  }

  /** Comportements de l'app choisis dans le back-office (lu sans connexion). */
  homeTabs(): Observable<HomeTabsConfig> {
    return this.http.get<HomeTabsConfig>(api('/public/home-tabs'));
  }

  appConfig(): Observable<AppConfig> {
    return this.http.get<AppConfig>(api('/public/app-config'));
  }

  /** Recharge avec les gains : seules les gourdes formant des credits entiers sont debitees. */
  convertWinnings(amountHtg: number, requestKey: string): Observable<WinningsConversion> {
    return this.http.post<WinningsConversion>(api('/wallet/conversions'), { amountHtg, requestKey });
  }

  depositNumbers(): Observable<DepositNumbers> {
    return this.http.get<DepositNumbers>(api('/public/deposit-numbers'));
  }

  topUpAvailability(): Observable<TopUpAvailability> {
    return this.http.get<TopUpAvailability>(api('/public/topup-availability'));
  }

  sendWithdrawalOtp(): Observable<CodeSentResponse> {
    return this.http.post<CodeSentResponse>(api('/wallet/withdrawals/send-otp'), {});
  }

  requestWithdrawal(request: WithdrawalRequest): Observable<Withdrawal> {
    return this.http.post<Withdrawal>(api('/wallet/withdrawals'), request);
  }

  withdrawals(page = 0, size = 20): Observable<Page<Withdrawal>> {
    return this.http.get<Page<Withdrawal>>(api('/wallet/withdrawals'), { params: paging(page, size) });
  }

  // --- Notifications -----------------------------------------------------------

  notifications(page = 0, size = 20): Observable<Page<AppNotification>> {
    return this.http.get<Page<AppNotification>>(api('/notifications'), { params: paging(page, size) });
  }

  unreadCount(): Observable<{ unread: number }> {
    return this.http.get<{ unread: number }>(api('/notifications/unread-count'));
  }

  markRead(id: number): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api(`/notifications/${id}/read`), {});
  }

  /** Messages de l'equipe a afficher en popup, du plus ancien au plus recent. */
  popups(): Observable<AppNotification[]> {
    return this.http.get<AppNotification[]>(api('/notifications/popups'));
  }

  /** « J'ai compris » : le popup ne s'affichera plus. */
  acknowledge(id: number): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api(`/notifications/${id}/ack`), {});
  }

  markAllRead(): Observable<{ marked: number }> {
    return this.http.post<{ marked: number }>(api('/notifications/read-all'), {});
  }

  preferences(): Observable<NotificationPreference[]> {
    return this.http.get<NotificationPreference[]>(api('/notifications/preferences'));
  }

  updatePreferences(
    updates: { type: string; channel: string; enabled: boolean }[],
  ): Observable<NotificationPreference[]> {
    return this.http.put<NotificationPreference[]>(api('/notifications/preferences'), updates);
  }

  pushPublicKey(): Observable<{ configured: boolean; publicKey?: string }> {
    return this.http.get<{ configured: boolean; publicKey?: string }>(api('/notifications/push/public-key'));
  }

  subscribePush(subscription: PushSubscriptionJSON): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(api('/notifications/push/subscriptions'), {
      endpoint: subscription.endpoint,
      keys: subscription.keys,
    });
  }

  unsubscribePush(endpoint: string): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(api('/notifications/push/subscriptions'), { params: { endpoint } });
  }
}
