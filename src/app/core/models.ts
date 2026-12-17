// Formes des reponses de l'API RAF (cote joueur). Les dates arrivent en ISO-8601.

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  last: boolean;
}

export interface ApiError {
  status: number;
  code: string;
  message: string;
  fieldErrors?: { field: string; message: string }[] | null;
}

// --- Compte ---------------------------------------------------------------------

export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED';

export interface User {
  id: number;
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  status: UserStatus;
  emailVerified: boolean;
  phoneVerified: boolean;
  /** Compte de test : joue gratuitement et sans limite, ne gagne rien. */
  test?: boolean;
  roles: string[];
  createdAt: string;
  /** Guide de demarrage a proposer une fois (comptes crees depuis l'arrivee des guides). */
  onboardingPending?: boolean;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: User;
  /** Compte du personnel : un code part par email, a valider avec ce jeton (/auth/login/verify). */
  mfaRequired?: boolean;
  mfaToken?: string | null;
}

export interface MessageResponse {
  message: string;
}

export interface DeviceSession {
  id: number;
  deviceLabel: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
}

export interface RegisterRequest {
  email: string;
  phone: string;
  password: string;
  firstName: string;
  lastName: string;
  /** Joueur dont le lien d'invitation a ete suivi (parametre « parrain »). */
  inviterId?: number;
}

/** Lien d'invitation du joueur ; un leader offre un bonus a ses filleuls. */
export interface Invite {
  url: string;
  leader: boolean;
  signupBonusCredits: number;
}

// --- Actualite -------------------------------------------------------------------

/** Statistiques personnelles du joueur : uniquement ses propres parties. */
export interface PlayerStats {
  gamesPlayed: number;
  groupGames: number;
  soloGames: number;
  correctAnswers: number;
  answeredQuestions: number;
  /** En %, null avant la premiere reponse. */
  accuracyPercent: number | null;
  quizzesRanked: number;
  /** Meilleure place a un classement final, null s'il n'a jamais ete classe. */
  bestRank: number | null;
  podiums: number;
  perfectSoloGames: number;
  totalWinningsHtg: number;
  currentStreakDays: number;
  bestStreakDays: number;
  favoriteSubject: string | null;
}

/** Une actualite publiee par l'equipe. */
export interface NewsItem {
  id: number;
  title: string;
  body: string;
  imageUrl: string | null;
  pinned: boolean;
  publishedAt: string;
}

// --- Quiz -----------------------------------------------------------------------

export type QuizStatus =
  | 'DRAFT'
  | 'REGISTRATION'
  | 'SCHEDULED'
  | 'RUNNING'
  | 'CLOSING'
  | 'COMPUTING'
  | 'FINISHED'
  | 'CANCELLED';

/** En groupe (tickets, classement) ou Solo (partie payee, prix pour un sans-faute). */
export type GameMode = 'GROUP' | 'SOLO';

/**
 * BATCH : tout le tirage au demarrage, reponses envoyees d'un bloc a la fin.
 * SEQUENTIAL : une question a la fois, chaque reponse envoyee aussitot.
 */
export type PlayMode = 'BATCH' | 'SEQUENTIAL';

export interface Reward {
  rankFrom: number;
  rankTo: number;
  /** Par joueur de la tranche, en HTG. */
  amountHtg: number;
  label: string | null;
}

/** Categorie de questions. Un sujet de quiz (Breaking Bad) peut avoir un parent (Series TV). */
export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  parentId: number | null;
  imageUrl: string | null;
}

export interface Topic {
  id: number;
  categoryId: number;
  label: string;
  imageUrl: string | null;
  voteCount: number;
}

export interface Quiz {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  themeLabel: string | null;
  bannerUrl: string | null;
  status: QuizStatus;
  gameMode: GameMode;
  topicMode: 'ADMIN' | 'VOTE';
  selectedCategoryId: number | null;
  selectedCategoryName: string | null;
  ticketPriceCredits: number;
  ticketPriceHtg: number;
  /** Ticket ou partie offerts (prix a 0) : un seul ticket par joueur en groupe. */
  free: boolean;
  minPlayers: number;
  maxTicketsTotal: number | null;
  maxTicketsPerPlayer: number | null;
  playMode: PlayMode;
  /** Chrono de chaque question. */
  questionDurationSeconds: number;
  questionsPerGame: number;
  pointsPerCorrect: number;
  /** Solo : prix d'un sans-faute, en HTG (ticketPrice* = prix d'une partie). */
  soloPrizeHtg: number | null;
  /** Solo : % du prix rendu en credits pour une seule erreur (9/10...) ; absent ou null sans cashback. */
  cashbackPercent?: number | null;
  /** Solo : parties par sujet et par jour pour ce joueur ; 0 = illimite. Absent (ancien serveur) : 1. */
  soloDailyPlays?: number | null;
  minScoreThreshold: number;
  closingCountdownMinutes: number;
  startDelayMinutes: number;
  voteOpensAt: string | null;
  voteClosesAt: string | null;
  voteOpen: boolean;
  thresholdReachedAt: string | null;
  scheduledStartAt: string | null;
  startedAt: string | null;
  endsAt: string | null;
  finishedAt: string | null;
  cancellationReason: string | null;
  playersRegistered: number;
  ticketsSold: number;
  poolSize: number;
  rewards: Reward[];
  topics: Topic[];
}

export type TicketStatus = 'ACTIVE' | 'USED' | 'REFUNDED';

export interface Ticket {
  id: number;
  quizId: number;
  quizTitle: string;
  quizStatus: QuizStatus;
  code: string;
  pricePaidCredits: number;
  status: TicketStatus;
  purchasedAt: string;
  usedAt: string | null;
}

// --- Jeu ------------------------------------------------------------------------

export interface GameChoice {
  id: number;
  text: string;
  imageUrl: string | null;
}

export interface GameQuestion {
  id: number;
  position: number;
  text: string;
  imageUrl: string | null;
  type: 'SINGLE_CHOICE' | 'TRUE_FALSE';
  choices: GameChoice[];
}

/** SEQUENTIAL : la question a jouer et le temps qu'il lui reste, calcule par le serveur. */
export interface CurrentQuestion {
  question: GameQuestion;
  endsAt: string;
  remainingMs: number;
}

export interface GameStart {
  sessionId: number;
  quizId: number;
  resumed: boolean;
  playMode: PlayMode;
  questionDurationSeconds: number;
  totalQuestions: number;
  durationSeconds: number;
  startedAt: string;
  playEndsAt: string;
  remainingMs: number;
  /** BATCH : tout le tirage. SEQUENTIAL : vide. */
  questions: GameQuestion[];
  /** SEQUENTIAL : la question en cours. BATCH : null. */
  current: CurrentQuestion | null;
}

/** BATCH : reponse envoyee au submit. choiceId null : chrono de la question expire. */
export interface GameAnswer {
  questionId: number;
  choiceId: number | null;
  elapsedMs: number;
}

/** SEQUENTIAL : suite de la partie apres une reponse. */
export interface GameTurn {
  sessionId: number;
  /** false : reponse arrivee hors delai (comptee sans reponse) ou envoi rejoue. */
  accepted: boolean;
  answeredQuestions: number;
  totalQuestions: number;
  next: CurrentQuestion | null;
  result: GameResult | null;
  /**
   * Solo (ecran Corrections du back-office) : juste / faux de la reponse envoyee, jamais la
   * bonne reponse. null sinon. La question suivante part apres une courte pause.
   */
  correct: boolean | null;
}

export type GameSessionStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED' | 'INVALIDATED';

export interface GameResult {
  sessionId: number;
  quizId: number;
  status: GameSessionStatus;
  gameMode: GameMode;
  startedAt: string;
  submittedAt: string | null;
  score: number | null;
  correctCount: number | null;
  answeredCount: number | null;
  bestScore: number | null;
  /** Solo : sans-faute, prix verse. */
  won: boolean;
  prizeHtg: number | null;
  /** Solo : credits rendus pour une seule erreur ; null sans cashback. */
  cashbackCredits?: number | null;
  /** Cle de la chasse gagnee par cette partie ; null sinon. */
  keyFound?: KeyFound | null;
  /**
   * Mode abonnement : sans-faute d'un joueur au plan Gratuit pendant une chasse. Ne dit pas
   * si ce quiz cachait une cle : « avec un abonnement, ce sans-faute aurait pu te rapporter une cle ».
   */
  subscriptionTeaser?: boolean;
}

export interface KeyFound {
  position: number;
  name: string;
  color: string;
  myKeys: number;
  totalKeys: number;
  wonBounty: boolean;
  amountHtg: number;
}

/** La Chasse aux Cles : jamais le quiz ou se cache une cle. */
export interface Hunt {
  name: string;
  subtitle: string;
  bounty: HuntBounty | null;
  leaderboard: HuntRank[];
  me: HuntRank | null;
  hallOfFame: { id: number; winnerName: string; amountHtg: number; keys: number; wonAt: string }[];
}

export interface HuntBounty {
  id: number;
  amountHtg: number;
  status: 'RUNNING' | 'WON';
  inOrder: boolean;
  startedAt: string;
  finishedAt: string | null;
  winnerName: string | null;
  players: number;
  myKeys: number;
  keys: HuntKey[];
}

/**
 * Cle de la chasse. Mode abonnement : hint2 (abonnes) et hint3 (plan le plus haut), null si le
 * plan du joueur ne les montre pas ; lockedHints : indices qui existent mais restent caches.
 */
export interface HuntKey {
  position: number;
  name: string;
  color: string;
  hint: string | null;
  foundByMe: boolean;
  foundCount: number;
  hint2?: string | null;
  hint3?: string | null;
  lockedHints?: number;
}

export interface HuntRank {
  rank: number;
  displayName: string;
  keys: number;
  positions: number[];
  lastFoundAt: string;
  me: boolean;
  /** Code du plan payant du joueur (badge, mode abonnement) ; null sinon. */
  plan?: string | null;
}

/** Resultat d'une question au corrige : jamais l'enonce ni la bonne reponse. */
export type OutcomeResult = 'CORRECT' | 'WRONG' | 'UNANSWERED';

export interface Outcome {
  position: number;
  result: OutcomeResult;
}

/**
 * Corrige d'une partie, visible a la fin du quiz : juste, fausse ou sans reponse
 * par question. Les questions et leurs reponses restent preservees.
 */
export interface GameOutcome {
  sessionId: number;
  quizId: number;
  status: GameSessionStatus;
  score: number | null;
  correctCount: number | null;
  answeredCount: number | null;
  items: Outcome[];
}

export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  score: number;
  rewardHtg: number;
  me: boolean;
}

/** Un joueur du classement d'un quiz solo (nom masque par le serveur). */
export interface SoloLeaderboardEntry {
  rank: number;
  displayName: string;
  bestCorrect: number;
  wonHtg: number;
  perfects: number;
  me: boolean;
  /** Duree de sa partie la plus rapide a ce score, en ms. */
  bestTimeMs?: number | null;
  /** Code du plan payant (badge, mode abonnement) ; null sinon. */
  plan?: string | null;
}

/** Classement d'un quiz solo : resume, top 50 et place du joueur. */
export interface SoloLeaderboard {
  quizId: number;
  quizTitle: string;
  questionsPerGame: number;
  players: number;
  perfects: number;
  wonHtg: number;
  entries: SoloLeaderboardEntry[];
  me: SoloLeaderboardEntry | null;
  /** Mode abonnement : classement au score puis au temps, sans montant. */
  subscriptionMode?: boolean;
}

export interface Leaderboard {
  quizId: number;
  quizTitle: string;
  finishedAt: string | null;
  totalRanked: number;
  page: number;
  size: number;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
}

// --- Portefeuille ---------------------------------------------------------------

/** Solde de jeu en credits ; solde de gains (retirable) directement en HTG. */
/** Recharge d'un joueur par son leader (ecran reserve aux leaders). */
export interface LeaderTransferConfig {
  enabled: boolean;
  minCredits: number;
  maxCredits: number;
  creditBalance: number;
}

export interface LeaderTransferPlayer {
  id: number;
  firstName: string;
  lastName: string;
  /** Quatre derniers chiffres du telephone. */
  phoneEnd: string | null;
  lastTransferAt: string | null;
  lastTransferCredits: number | null;
}

export interface LeaderTransfer {
  id: number;
  playerId: number;
  playerFirstName: string;
  playerLastName: string;
  credits: number;
  createdAt: string;
  /** Solde du leader apres la recharge (absent dans l'historique). */
  leaderBalanceAfter: number | null;
}

export interface Wallet {
  creditBalance: number;
  creditBalanceHtg: number;
  winningsBalanceHtg: number;
  htgRate: number;
  /** Gourdes de recharge qui ne formaient pas un credit entier, ajoutees a la prochaine recharge. */
  retentionHtg: number;
}

export type TransactionType =
  | 'TOPUP'
  | 'TICKET_PURCHASE'
  | 'SOLO_ENTRY'
  | 'PRIZE'
  /** Une seule erreur en solo : part du prix rendue en credits. */
  | 'SOLO_CASHBACK'
  | 'SUBSCRIPTION'
  /** Commission d'un leader sur les parties perdues de ses joueurs (solde des gains). */
  | 'COMMISSION'
  | 'LEADER_TRANSFER_OUT'
  | 'LEADER_TRANSFER_IN'
  /** Bonus offert a l'inscription avec le lien d'un leader (solde des credits). */
  | 'INVITE_BONUS'
  /** Recharge avec les gains : debit du solde des gains (le credit est un TOPUP). */
  | 'WINNINGS_CONVERSION'
  | 'WITHDRAWAL'
  | 'REFUND'
  | 'ADJUSTMENT';

export interface Transaction {
  id: number;
  type: TransactionType;
  balanceType: 'CREDIT' | 'WINNINGS';
  amount: number;
  balanceAfter: number;
  description: string | null;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: string;
}

/** WINNINGS : recharge payee avec le solde des gains ; jamais un moyen de retrait. */
export type PaymentProvider = 'MONCASH' | 'NATCASH' | 'MANUAL' | 'WINNINGS';

export interface TopUp {
  id: number;
  provider: PaymentProvider;
  amountHtg: number;
  credits: number;
  status: string;
  providerRef: string | null;
  note: string | null;
  createdAt: string;
  confirmedAt: string | null;
  /** Retenue precedente ajoutee a cette recharge. */
  retentionUsedHtg: number;
  /** Reste garde pour la recharge suivante. */
  retentionKeptHtg: number;
  /** Recharge en ligne : frais de la passerelle payes par le joueur. */
  feeHtg?: number;
  /** Recharge en ligne : montant facture (montant + frais). */
  chargedHtg?: number | null;
  /** Recharge en ligne en attente : page ou terminer le paiement. */
  paymentUrl?: string | null;
}

/** Recharge en ligne MonCash / NatCash : disponibilite, frais en points de base (450 = 4,5 %), bornes. */
export interface OnlineTopUpConfig {
  enabled: boolean;
  feeBps: number;
  minHtg: number;
  maxHtg: number;
  htgRate: number;
}

/** Recharge avec les gains : la recharge creee et les deux soldes apres coup. */
export interface WinningsConversion {
  topUp: TopUp;
  creditBalance: number;
  winningsBalanceHtg: number;
}

/** Comportements de l'app choisis dans le back-office (lu sans connexion). */
export interface AppConfig {
  emailReminderEnabled: boolean;
  /** Secondes entre deux rappels, apres fermeture de la fenetre (10 par defaut). */
  emailReminderDelaySeconds?: number;
  leaderTransferEnabled: boolean;
  winningsConversionEnabled: boolean;
  onlineTopUpEnabled?: boolean;
}

/** Un agent est-il en ligne pour crediter les recharges ? `lastSeenAt` seulement hors ligne. */
export interface TopUpAvailability {
  available: boolean;
  lastSeenAt?: string;
}

/** Numeros de l'agent pour les recharges a distance (+509XXXXXXXX), absents si desactives. */
export interface DepositNumbers {
  moncashNumber?: string | null;
  natcashNumber?: string | null;
}

export type WithdrawalStatus =
  | 'AWAITING_OTP'
  | 'PENDING'
  | 'APPROVED'
  | 'PARTIALLY_PAID'
  | 'SENDING'
  | 'PAID'
  | 'REJECTED'
  | 'CANCELLED';

/** Retraits MonCash / NatCash : envoi automatique a la validation, frais en points de base (350 = 3,5 %). */
export interface PayoutConfig {
  enabled: boolean;
  feeBps: number;
}

/** Codes de retrait envoyes par email au lieu du SMS (secours choisi dans le back-office). */
export interface WithdrawalCodesConfig {
  byEmail: boolean;
}

export type CodeChannel = 'SMS' | 'EMAIL';

/** Code de retrait envoye : message a afficher et canal utilise. */
export interface CodeSentResponse {
  message: string;
  channel: CodeChannel;
}

export interface Withdrawal {
  id: number;
  amountHtg: number;
  feeHtg: number;
  netHtg: number;
  /** Deja verse : somme des tranches, ou le net une fois paye en une fois. */
  paidHtg?: number;
  /** Reste non verse rendu aux gains a la cloture d'un retrait verse en partie. */
  refundedHtg?: number;
  provider: PaymentProvider;
  destinationNumber: string | null;
  status: WithdrawalStatus;
  rejectionReason: string | null;
  payoutReference: string | null;
  createdAt: string;
  reviewedAt: string | null;
  paidAt: string | null;
  initiatedByAdminId: number | null;
  note: string | null;
  /** Envoi automatique par la passerelle a la validation. */
  automaticPayout?: boolean;
}

export interface WithdrawalRequest {
  /** Retire des gains, frais compris. */
  amountHtg: number;
  provider: PaymentProvider;
  destinationNumber: string | null;
  otpCode: string;
}

// --- Notifications ----------------------------------------------------------------

export type NotificationType =
  | 'QUIZ_SCHEDULED'
  | 'QUIZ_STARTED'
  | 'QUIZ_CLOSING'
  | 'QUIZ_CANCELLED'
  | 'QUIZ_RESULTS'
  | 'SOLO_QUIZ_OPENED'
  | 'GROUP_QUIZ_OPENED'
  | 'PRIZE_WON'
  | 'TOPUP_CONFIRMED'
  | 'WITHDRAWAL_APPROVED'
  | 'WITHDRAWAL_PAID'
  | 'WITHDRAWAL_PARTIALLY_PAID'
  | 'WITHDRAWAL_CLOSED'
  | 'WITHDRAWAL_REJECTED'
  | 'ANNOUNCEMENT'
  | 'COMMENT_REPLY'
  | 'COMMENT_LIKES'
  | 'COMMENT_MODERATION'
  | 'FREEMIUM_REMINDER'
  | 'FIRST_SOLO_INVITE'
  | 'INSTALL_INVITE'
  | 'SUBSCRIPTION'
  | 'ADMIN_RECONCILIATION_ALERT';

export interface AppNotification {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  data: string | null;
  read: boolean;
  createdAt: string;
  readAt: string | null;
  /** Message de l'equipe a acquitter par « J'ai compris ». */
  popup: boolean;
  acknowledgedAt: string | null;
}

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'PUSH';

export interface NotificationPreference {
  type: NotificationType;
  description: string;
  channel: NotificationChannel;
  enabled: boolean;
  enabledByDefault: boolean;
}

/** Accord du paiement des retraits par tranches, demande avant le solo apres un sans-faute. */
export interface PayoutTerms {
  required: boolean;
  version: number;
}

// --- Progression et entrainement --------------------------------------------------

export type MissionId = 'PLAY_ONE' | 'CORRECT_TEN' | 'TWO_SUBJECTS';
export type BadgeId =
  | 'FIRST_GAME' | 'PRACTICE_5' | 'GAMES_10' | 'GAMES_50' | 'GAMES_200' | 'CORRECT_100' | 'CORRECT_1000'
  | 'STREAK_3' | 'STREAK_7' | 'STREAK_30' | 'SUBJECTS_5' | 'PERFECT' | 'PODIUM' | 'LEVEL_10' | 'LEVEL_25';
export type PlayerTitle = 'BEGINNER' | 'APPRENTICE' | 'CONNOISSEUR' | 'EXPERT' | 'MASTER' | 'LEGEND';

export interface Mission {
  id: MissionId;
  progress: number;
  target: number;
  xp: number;
  done: boolean;
}

export interface Badge {
  id: BadgeId;
  progress: number;
  target: number;
  achieved: boolean;
}

/** Progression : XP, niveau, missions du jour, badges. Ne rapporte ni credit ni gourde. */
export interface Progress {
  totalXp: number;
  level: number;
  title: PlayerTitle;
  /** XP dans le niveau en cours, et ce qu'il faut pour le suivant. */
  levelXp: number;
  levelXpNeeded: number;
  todayXp: number;
  currentStreakDays: number;
  bestStreakDays: number;
  playedToday: boolean;
  missions: Mission[];
  allMissionsBonusXp: number;
  allMissionsDone: boolean;
  badges: Badge[];
}

/** Freemium : quiz solo payant propose apres l'entrainement, aux valeurs que le joueur paiera. */
export interface PracticeOffer {
  quizId: number;
  title: string;
  bannerUrl: string | null;
  ticketPriceCredits: number;
  soloPrizeHtg: number | null;
  /** % du prix rendu pour une seule erreur ; null sans cashback. */
  cashbackPercent: number | null;
}

export interface PracticeSubject {
  id: number;
  name: string;
  imageUrl: string | null;
  questionCount: number;
  practicedCount: number;
  /** Le sujet a sa propre limite par jour (sinon il partage la limite globale). */
  ownLimit: boolean;
  dailyLimit: number;
  remainingToday: number;
  offer: PracticeOffer | null;
  /** Questions d'une partie sur ce sujet (reglage admin, moins si le sujet n'en a pas assez). */
  questionsPerGame: number;
}

export interface PracticeOverview {
  dailyLimit: number;
  playedToday: number;
  remainingToday: number;
  ongoingSessionId: number | null;
  freemiumEnabled: boolean;
  subjects: PracticeSubject[];
}

export interface PracticeQuestion {
  position: number;
  id: number;
  text: string;
  imageUrl: string | null;
  type: 'SINGLE_CHOICE' | 'TRUE_FALSE';
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  choices: { id: number; text: string; imageUrl: string | null }[];
  /** Renseignes une fois la question repondue. */
  chosenChoiceId: number | null;
  correct: boolean | null;
  correctChoiceId: number | null;
  explanation: string | null;
}

export interface PracticeSession {
  sessionId: number;
  categoryId: number;
  categoryName: string;
  total: number;
  answered: number;
  correct: number;
  finished: boolean;
  questions: PracticeQuestion[];
  /** Une fois finie : entrainements restants sur ce sujet aujourd'hui, et quiz solo propose. */
  remainingToday: number | null;
  offer: PracticeOffer | null;
}

export interface PracticeAnswerResult {
  correct: boolean;
  correctChoiceId: number;
  explanation: string | null;
  session: PracticeSession;
}

// --- Communaute (j'aime et commentaires) ------------------------------------------

export type CommunityType = 'news' | 'quiz';
export type CommentsState = 'OPEN' | 'LOCKED' | 'CLOSED';
/** Pourquoi le joueur ne peut pas commenter ici (null : il peut). */
export type CommentBlock = 'CLOSED' | 'LOCKED' | 'CONTACT_UNVERIFIED' | 'BANNED';

export interface CommunitySummary {
  type: 'NEWS' | 'QUIZ';
  id: number;
  likesEnabled: boolean;
  likeCount: number;
  liked: boolean;
  commentsState: CommentsState;
  commentCount: number;
  commentBlock: CommentBlock | null;
  bannedUntil: string | null;
  maxLength: number;
}

export type ReportReason = 'INSULT' | 'SPAM' | 'SCAM' | 'SEXUAL' | 'OTHER';

export interface CommunityComment {
  id: number;
  parentId: number | null;
  author: string;
  official: boolean;
  mine: boolean;
  body: string;
  /** PENDING et HIDDEN ne sont renvoyes qu'a l'auteur. */
  status: 'VISIBLE' | 'PENDING' | 'HIDDEN' | 'DELETED';
  pinned: boolean;
  edited: boolean;
  createdAt: string;
  likeCount: number;
  liked: boolean;
  replyCount: number;
  /** Deja signale par ce joueur. */
  reported: boolean;
  /** Apercu des premieres reponses (commentaire principal seulement). */
  replies: CommunityComment[] | null;
  /** Code du plan payant de l'auteur (badge, mode abonnement) ; null sinon. */
  plan?: string | null;
}

/** Parties solo jouees aujourd'hui sur un sujet (le joueur, ses comptes lies et cet appareil). */
export interface SoloSubjectPlays {
  categoryId: number;
  played: number;
}

/**
 * Parties solo encore jouables aujourd'hui sur ce quiz : null si illimite. La limite est
 * celle du quiz pour ce joueur, partagee par tous les quiz du meme sujet.
 */
export function soloPlaysLeft(quiz: Quiz, playedBySubject: ReadonlyMap<number, number>): number | null {
  const limit = quiz.soloDailyPlays ?? 1;
  if (limit === 0) {
    return null;
  }
  const played = quiz.selectedCategoryId == null ? 0 : playedBySubject.get(quiz.selectedCategoryId) ?? 0;
  return Math.max(0, limit - played);
}

// --- Abonnements ----------------------------------------------------------------

/** Plan d'abonnement : FREE, CHASSEUR, LEGENDE (noms, prix et limites reglables). */
export interface SubscriptionPlan {
  code: string;
  name: string;
  priceHtg: number;
  /** Parties solo par sujet et par jour ; 0 = illimite. */
  dailyPlays: number;
  rank: number;
  /** Chasse aux cles. */
  bounty: boolean;
  /** 1 : indice public ; 2 : + 2e indice ; 3 : les trois. */
  hintLevel: number;
  active: boolean;
}

export interface CurrentSubscription {
  plan: SubscriptionPlan;
  periodStart: string | null;
  periodEnd: string | null;
  autoRenew: boolean;
  /** Descente programmee a l'echeance. */
  nextPlan: SubscriptionPlan | null;
  source: 'PAID' | 'GIFT' | 'PROMO' | null;
}

export type SubscriptionAction = 'SUBSCRIBE' | 'UPGRADE' | 'DOWNGRADE' | 'CURRENT' | 'SCHEDULED';

/** Ce que coute un plan pour ce joueur maintenant (prorata, code promo). */
export interface SubscriptionQuote {
  plan: SubscriptionPlan;
  action: SubscriptionAction;
  priceCredits: number;
  costCredits: number;
  discountPercent: number | null;
  promoCode: string | null;
  periodEnd: string | null;
}

export interface SubscriptionStatus {
  enabled: boolean;
  current: CurrentSubscription;
  creditBalance: number;
  htgRate: number;
  periodDays: number;
  plans: SubscriptionQuote[];
}

/** Commentaires de fin de partie : sous 50 %, de 50 % a 60 %, au-dessus de 60 %. */
export interface ScoreComments {
  low: string[];
  mid: string[];
  high: string[];
}

/**
 * Invitation au premier quiz solo (reglee au back-office). Titre, texte et bouton
 * personnalises : null pour les textes par defaut de l'app (traduits).
 */
export interface FirstSoloInvite {
  /** 0 : a afficher maintenant ; sinon secondes avant le prochain affichage. */
  waitSeconds: number;
  quizId: number;
  quizTitle: string;
  bannerUrl: string | null;
  /** Mode abonnement : le solo n'a ni prix ni prime, la fenetre n'en parle pas. */
  subscription: boolean;
  priceCredits: number;
  /** Quiz gratuit (hors mode abonnement). */
  free: boolean;
  /** Prime d'un sans-faute, null s'il n'y en a pas. */
  prizeHtg: number | null;
  /** La premiere partie solo est offerte au joueur. */
  firstFree: boolean;
  firstName: string;
  title: string | null;
  body: string | null;
  button: string | null;
}

export type FirstSoloInviteChannel = 'POPUP' | 'EMAIL' | 'PUSH';

/** Invitation a installer l'app (reglee au back-office) ; textes null = textes par defaut traduits. */
export interface InstallInvite {
  /** 0 : a afficher maintenant ; sinon secondes avant le prochain affichage. */
  waitSeconds: number;
  firstName: string;
  title: string | null;
  body: string | null;
  button: string | null;
}

export type InviteKind = 'FIRST_SOLO' | 'INSTALL';
export type InviteChannel = 'POPUP' | 'EMAIL' | 'PUSH';

/** Invitations du joueur et ordre de priorite : une fenetre a la fois, la premiere due. */
export interface PlayerInvites {
  order: InviteKind[];
  firstSolo: FirstSoloInvite | null;
  install: InstallInvite | null;
}

/** Onglet de l'accueil regle au back-office ; labelFr / labelHt null = nom par defaut. */
export interface HomeTabSetting {
  key: string;
  defaultLabel: string;
  labelFr: string | null;
  labelHt: string | null;
  icon: string;
  defaultIcon: string;
  visible: boolean;
}

export interface HomeTabsConfig {
  tabs: HomeTabSetting[];
  defaultTab: string;
}
