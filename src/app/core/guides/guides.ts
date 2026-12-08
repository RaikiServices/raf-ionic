/*
 * Tutoriels interactifs de l'app (driver.js), affiches par GuideService.
 *
 * Une etape vise un element marque `data-guide="<element>"` dans un template ; `route`
 * ouvre d'abord cet ecran (les etapes suivantes restent sur le meme ecran tant
 * qu'elles n'en donnent pas un autre). Sans element, ou si l'element n'est pas
 * affiche (pas de quiz ouvert...), l'explication apparait au centre de l'ecran ; une
 * etape `optional` (fonction coupee dans le back-office) est sautee.
 *
 * Textes en francais : traduits en kreyol par core/i18n-ht.ts, comme le reste de l'app.
 * Les boutons cites entre « » sont ceux de l'ecran, en francais ici.
 */

export type GuideId = 'demarrage' | 'chasse' | 'abonnements' | 'progresser' | 'recharger' | 'retirer' | 'jouer' | 'compte';

export interface GuideStep {
  route?: string;
  /**
   * Avec `route` : l'ecran signale par `data-guide-ready="<ready>"` qu'il a fini de
   * charger ce qui decide de l'affichage (options actives ou non).
   */
  ready?: string;
  element?: string;
  /**
   * Fonction qui peut etre coupee dans le back-office ou indisponible pour ce joueur :
   * sans son element a l'ecran, l'etape est sautee (au lieu d'une explication au centre).
   */
  optional?: boolean;
  title: string;
  text: string;
  /** Texte a la place de `text` quand le « Mode abonnement » est allume. */
  subscriptionText?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
}

export interface Guide {
  id: GuideId;
  icon: string;
  title: string;
  summary: string;
  steps: GuideStep[];
  /** Guide propose seulement quand le « Mode abonnement » est allume. */
  subscriptionOnly?: boolean;
}

export const GUIDES: Guide[] = [
  {
    id: 'demarrage',
    icon: 'flame',
    title: 'Découvrir RAF',
    summary: 'Le tour de l’app en une minute : soldes, onglets et façons de jouer.',
    steps: [
      {
        route: '/accueil?onglet=actualite',
        title: 'Bienvenue dans RAF !',
        text: 'Voici une visite rapide de l’app. Tu peux la quitter à tout moment avec la croix.',
      },
      {
        element: 'credits',
        title: 'Tes crédits',
        text: 'Ils servent à acheter des tickets et à jouer en Solo. Touche ici pour ouvrir ton Trésor et recharger.',
        side: 'bottom',
      },
      {
        element: 'gains',
        title: 'Tes gains',
        text: 'Ce que tu gagnes, en gourdes. Tu peux les retirer vers MonCash, NatCash ou en espèces au guichet.',
        side: 'bottom',
      },
      {
        element: 'home-tabs',
        title: 'Les onglets',
        text: 'Actualité : ta progression et les nouvelles. Entraînement : des parties gratuites pour apprendre. En groupe : les quiz avec classement. Solo : un sans-faute et tu gagnes le prix.',
        subscriptionText: 'Actualité : ta progression et les nouvelles. En groupe : les quiz avec classement. Solo : des parties gratuites pour tester tes connaissances, sujet par sujet.',
        side: 'bottom',
      },
      {
        // Mode abonnement seulement : la carte n'est affichee que dans ce cas.
        element: 'subscription-card',
        optional: true,
        title: 'Les abonnements',
        text: 'Le solo est gratuit. Avec un abonnement, tu joues plus de parties par jour et tes sans-faute peuvent te rapporter les clés de la prime.',
        side: 'bottom',
      },
      {
        element: 'start-practice',
        optional: true,
        title: 'Commence ici',
        text: 'Pour ta première partie, fais un entraînement gratuit : quelques questions, et la bonne réponse après chacune.',
        side: 'bottom',
      },
      {
        element: 'progress',
        optional: true,
        title: 'Ta progression',
        text: 'Chaque partie te rapporte de l’XP pour monter de niveau. Les missions du jour et les badges te donnent des objectifs.',
        side: 'top',
      },
      {
        element: 'tab-tickets',
        title: 'Tes tickets',
        text: 'Les tickets que tu as pris, ceux à jouer en premier.',
        side: 'top',
      },
      {
        element: 'tab-tresor',
        title: 'Le Trésor',
        text: 'Tes soldes, tes recharges, tes retraits et tout l’historique de ton argent.',
        side: 'top',
      },
      {
        element: 'tab-alertes',
        title: 'Les alertes',
        text: 'Début des quiz, résultats, gains, retraits : tout ce que RAF t’annonce.',
        side: 'top',
      },
      {
        element: 'tab-profil',
        title: 'Ton profil',
        text: 'Ton compte, la langue de l’app, et les Guides si tu as besoin d’aide.',
        side: 'top',
      },
      {
        title: 'À toi de jouer !',
        text: 'Pense à confirmer ton email : c’est nécessaire pour prendre un ticket. Tu retrouveras ce guide et les autres dans Profil, « Aide et support ».',
      },
    ],
  },
  {
    id: 'progresser',
    icon: 'star',
    title: 'S’entraîner et progresser',
    summary: 'Entraînement gratuit, XP, niveaux, missions du jour et badges.',
    steps: [
      {
        route: '/accueil?onglet=entrainement',
        element: 'practice-how',
        title: 'L’entraînement',
        text: 'Des parties gratuites de quelques questions, des plus faciles aux plus dures. Après chaque réponse, tu vois la bonne réponse et l’explication. Rien à payer, rien à gagner : tu apprends.',
        side: 'bottom',
      },
      {
        element: 'practice-subjects',
        optional: true,
        title: 'Choisis un sujet',
        text: 'Touche un sujet pour lancer un entraînement. Tu en as quelques-uns par jour : le compteur est juste au-dessus.',
        side: 'top',
      },
      {
        route: '/accueil?onglet=actualite',
        element: 'progress',
        title: 'Ton niveau',
        text: 'Chaque partie, même perdue, te rapporte de l’XP : plus pour chaque bonne réponse, encore plus pour un sans-faute. L’XP te fait monter de niveau.',
        side: 'bottom',
      },
      {
        element: 'progress-missions',
        title: 'Les missions du jour',
        text: 'Trois objectifs chaque jour, avec un bonus d’XP si tu les fais tous. L’entraînement gratuit compte aussi : jouer chaque jour ne coûte rien.',
        side: 'bottom',
      },
      {
        element: 'progress-badges',
        title: 'Tes badges',
        text: 'Joue plusieurs jours de suite, trouve des bonnes réponses, explore les sujets : chaque exploit débloque un badge.',
        side: 'top',
      },
      {
        title: 'Prêt pour le vrai jeu ?',
        text: 'L’XP et les badges ne se retirent pas : ils montrent tes progrès. Quand tu te sens prêt, tente un défi Solo ou un quiz en groupe pour gagner de l’argent.',
      },
    ],
  },
  {
    id: 'recharger',
    icon: 'coin',
    title: 'Recharger mes crédits',
    summary: 'En ligne, à distance, au guichet ou avec tes gains.',
    steps: [
      {
        route: '/portefeuille',
        element: 'wallet-credits',
        title: 'Tes crédits de jeu',
        text: 'Ton solde de crédits. Un crédit vaut le nombre de gourdes affiché ici.',
        side: 'bottom',
      },
      {
        element: 'wallet-topup',
        title: 'Recharger',
        text: 'Touche « Recharger » pour voir toutes les façons d’ajouter des crédits.',
        side: 'top',
      },
      {
        route: '/portefeuille/recharger',
        ready: 'topup',
        element: 'topup-online',
        optional: true,
        title: 'Payer en ligne',
        text: 'Paie par MonCash ou NatCash : tes crédits arrivent tout de suite, sans agent. Des frais de paiement s’ajoutent au montant.',
        side: 'bottom',
      },
      {
        element: 'topup-winnings',
        optional: true,
        title: 'Avec tes gains',
        text: 'Tu as des gains ? Transforme-les en crédits sans attendre.',
        side: 'bottom',
      },
      {
        element: 'topup-remote',
        optional: true,
        title: 'À distance',
        text: 'Envoie l’argent au numéro de l’agent RAF, depuis le numéro de ton compte. L’agent crédite ton compte du montant reçu.',
        side: 'bottom',
      },
      {
        element: 'topup-counter',
        title: 'Au guichet',
        text: 'Chez un agent RAF, donne ton numéro de téléphone ou ton identifiant joueur et paie en espèces.',
        side: 'top',
      },
      {
        title: 'Et après ?',
        text: 'Tu reçois une notification dès que tes crédits arrivent. Tes recharges sont listées en bas de cet écran.',
      },
    ],
  },
  {
    id: 'retirer',
    icon: 'bank',
    title: 'Retirer mes gains',
    summary: 'Vers MonCash, NatCash ou en espèces, confirmé par un code.',
    steps: [
      {
        route: '/portefeuille',
        element: 'wallet-winnings',
        title: 'Tes gains',
        text: 'Tes gains en gourdes : c’est ce solde qui se retire. Les crédits, eux, servent seulement à jouer.',
        side: 'bottom',
      },
      {
        element: 'wallet-withdrawals',
        title: 'Suivre tes retraits',
        text: 'Ici, l’état de chaque demande : en attente, approuvée, versée.',
        side: 'top',
      },
      {
        element: 'wallet-withdraw',
        title: 'Retirer',
        text: 'Touche « Retirer » pour faire une demande.',
        side: 'top',
      },
      {
        route: '/portefeuille/retirer',
        element: 'withdraw-amount',
        title: 'Le montant',
        text: 'Saisis le montant à retirer, ou choisis 25 %, 50 % ou tout. Les frais sont indiqués juste dessous.',
        side: 'bottom',
      },
      {
        element: 'withdraw-providers',
        title: 'Où recevoir l’argent',
        text: 'MonCash ou NatCash : indique le numéro de réception. Espèces : présente-toi au guichet RAF une fois la demande approuvée.',
        side: 'top',
      },
      {
        element: 'withdraw-send',
        title: 'Le code de confirmation',
        text: 'Touche ici pour recevoir un code, puis saisis-le pour envoyer ta demande. Ne donne jamais ce code à personne, sauf à l’agent au guichet.',
        side: 'top',
      },
      {
        title: 'Et après ?',
        text: 'L’équipe RAF valide ta demande, puis l’argent est versé. Tu es prévenu à chaque étape. Tu dois avoir vérifié ton téléphone avant ton premier retrait.',
      },
    ],
  },
  {
    id: 'jouer',
    icon: 'trophy',
    title: 'Jouer un quiz',
    summary: 'En groupe avec un ticket, ou en Solo pour un sans-faute.',
    steps: [
      {
        route: '/accueil?onglet=groupe',
        element: 'home-tabs',
        title: 'Les quiz en groupe',
        text: 'Dans l’onglet « En groupe », tous les joueurs d’un quiz s’affrontent : les mieux classés se partagent les récompenses.',
        side: 'bottom',
      },
      {
        element: 'quiz-card',
        title: 'Un quiz',
        text: 'Touche un quiz pour voir ses récompenses et ses règles, puis prends ton ticket. Un ticket = une partie ; seule ta meilleure partie compte.',
        side: 'bottom',
      },
      {
        route: '/accueil?onglet=solo',
        element: 'solo-how',
        title: 'Le mode Solo',
        text: 'Tu paies ta partie en crédits et tu joues tout de suite. Toutes les réponses justes : le prix est à toi, versé aussitôt.',
        side: 'bottom',
      },
      {
        title: 'Pendant la partie',
        text: 'Les questions vont des plus faciles aux plus difficiles, et chacune a son chrono : réponds avant la fin. Pas de retour en arrière, et l’app ne dit pas si ta réponse est juste avant la fin du quiz.',
      },
      {
        title: 'Envie de t’entraîner d’abord ?',
        text: 'L’onglet « Entraînement » propose des parties gratuites avec la correction tout de suite. Le guide « S’entraîner et progresser » t’explique tout.',
      },
      {
        route: '/tickets',
        element: 'tab-tickets',
        title: 'Tes tickets',
        text: 'Retrouve ici les quiz où tu as un ticket à jouer, et ton historique.',
        side: 'top',
      },
    ],
  },
  {
    id: 'chasse',
    icon: 'key',
    title: 'La Chasse aux Clés',
    summary: 'Trouve les clés cachées dans les quiz solo et gagne la prime.',
    steps: [
      {
        route: '/chasse',
        ready: 'bounty',
        title: 'Des clés sont cachées',
        text: 'Chaque clé est dans un quiz solo, mais rien ne dit lequel. Fais un sans-faute dans une partie payante : s’il y a une clé, elle est à toi.',
        subscriptionText: 'Chaque clé est dans un quiz solo, mais rien ne dit lequel. Abonné, fais un sans-faute : s’il y a une clé, elle est à toi.',
      },
      {
        element: 'bounty-keys',
        title: 'Les clés et les indices',
        text: 'Tu vois ici les clés que tu as, celles qui manquent, et les indices quand il y en a.',
        side: 'top',
      },
      {
        element: 'bounty-board',
        title: 'Le classement',
        text: 'Le premier joueur qui a toutes les clés gagne la prime, et la chasse se termine.',
        side: 'top',
      },
    ],
  },
  {
    id: 'abonnements',
    icon: 'crown',
    title: 'Les abonnements',
    summary: 'Gratuit, Chasseur ou Légende : ce que chaque plan te donne.',
    subscriptionOnly: true,
    steps: [
      {
        route: '/abonnement',
        element: 'sub-current',
        title: 'Ton plan',
        text: 'Ton plan du moment et sa date d’échéance. Le plan Gratuit te laisse jouer en solo pour tester tes connaissances.',
        side: 'bottom',
      },
      {
        element: 'sub-plans',
        title: 'Les plans',
        text: 'Chaque plan donne plus de parties solo par jour. Les abonnés chassent les clés de la prime et voient plus d’indices.',
        side: 'top',
      },
      {
        title: 'Payer et renouveler',
        text: 'L’abonnement se paie avec tes crédits pour 30 jours et se renouvelle tout seul si tes crédits suffisent. Tu peux couper le renouvellement quand tu veux.',
      },
      {
        element: 'tab-profil',
        title: 'Où le retrouver',
        text: 'Dans ton Profil, bouton « Mon abonnement ». Ton badge de plan apparaît à côté de ton nom dans les classements et les commentaires.',
        side: 'top',
      },
    ],
  },
  {
    id: 'compte',
    icon: 'shield',
    title: 'Mon compte et ma sécurité',
    summary: 'Email, téléphone, notifications, langue et invitations.',
    steps: [
      {
        route: '/profil',
        element: 'profile-account',
        title: 'Email et téléphone',
        text: 'Confirme ton email (pour prendre un ticket) et vérifie ton téléphone (pour retirer tes gains). Tu peux corriger une adresse ou un numéro mal saisi.',
        side: 'bottom',
      },
      {
        element: 'profile-invite',
        title: 'Inviter un ami',
        text: 'Partage ton lien ou ton code QR : ton ami s’inscrit avec toi comme parrain.',
        side: 'bottom',
      },
      {
        element: 'profile-lang',
        title: 'La langue',
        text: 'Choisis Français ou Kreyòl : toute l’app change de langue.',
        side: 'bottom',
      },
      {
        element: 'profile-notifications',
        title: 'Les notifications',
        text: 'Choisis ce que tu veux recevoir, par email ou en notification sur ton téléphone.',
        side: 'top',
      },
      {
        element: 'profile-devices',
        title: 'Appareils connectés',
        text: 'Un appareil inconnu ? Déconnecte-le, puis change ton mot de passe. Ne donne jamais ton mot de passe ni tes codes à personne.',
        side: 'top',
      },
    ],
  },
];
