import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { CommunitySummary, Hunt, NewsItem, PlayerStats, Progress } from '../../core/models';
import { CommunityComponent } from '../../ui/community.component';
import { IconComponent } from '../../ui/icon.component';
import { DatePipe, NumPipe } from '../../ui/pipes';
import { TPipe } from '../../core/i18n';
import { Router } from '@angular/router';
import { ProgressCardComponent } from '../../ui/progress-card.component';

import { SubscriptionStateService } from '../../core/subscription-state.service';
import { SubscriptionCardComponent } from '../../ui/subscription-card.component';
import { BountyCardComponent } from './bounty-card.component';

const PAGE_SIZE = 10;

/**
 * Onglet Actualite de l'accueil : les statistiques personnelles du joueur, puis
 * les actualites publiees par l'equipe (epinglees d'abord).
 *
 * Les statistiques ne portent que sur les parties du joueur : rien sur les
 * autres joueurs ni sur le nombre de gagnants.
 */
@Component({
  selector: 'raf-news-tab',
  imports: [TPipe, IconComponent, NumPipe, DatePipe, ProgressCardComponent, CommunityComponent, BountyCardComponent,
    SubscriptionCardComponent],
  template: `
    <raf-subscription-card />
    @if (hunt(); as h) {
      <raf-bounty-card [hunt]="h" />
    }
    @if (progress(); as p) {
      <!-- Mode abonnement : l'onglet Entrainement est cache, cette invitation aussi. -->
      @if (p.totalXp === 0 && !subscription.enabled()) {
        <section class="panel start-here pop-in" data-guide="start-practice">
          <raf-icon class="float" name="star" [size]="56" />
          <div class="start-body">
            <strong>{{ 'Nouveau ? Commence ici !' | t }}</strong>
            <span>{{ 'Un entraînement gratuit de quelques questions pour découvrir le jeu, avec la bonne réponse après chaque question.' | t }}</span>
          </div>
          <button class="btn3d green block pulse" type="button" (click)="goPractice()">
            <raf-icon name="play" [size]="24" /> {{ 'M’entraîner gratuitement' | t }}
          </button>
        </section>
      }
      <raf-progress-card [progress]="p" />
    }
    <section class="panel panel-with-ribbon stats">
      <div class="ribbon purple">{{ 'Mes stats' | t }}</div>
      @if (stats(); as s) {
        @if (s.gamesPlayed === 0) {
          <p class="stats-empty">{{ 'Joue ta première partie pour voir tes statistiques ici !' | t }}</p>
        } @else {
          <div class="streak" [class.on]="s.currentStreakDays > 0">
            <raf-icon name="flame" [size]="40" />
            <div>
              <div class="streak-value">{{ (s.currentStreakDays > 1 ? '{n} jours' : '{n} jour') | t: { n: s.currentStreakDays } }}</div>
              <div class="streak-label">
                @if (s.currentStreakDays > 0) {
                  {{ (s.bestStreakDays > 1 ? 'de suite · record {n} jours' : 'de suite · record {n} jour') | t: { n: s.bestStreakDays } }}
                } @else {
                  {{ "Joue aujourd'hui pour lancer une série !" | t }}
                }
              </div>
            </div>
          </div>
          <div class="grid">
            <div class="tile-v2">
              <raf-icon name="ticket" [size]="26" />
              <div>
                <div class="value">{{ s.gamesPlayed | num }}</div>
                <div class="label">{{ 'Parties jouées' | t }}</div>
              </div>
            </div>
            <div class="tile-v2">
              <raf-icon name="check" [size]="26" />
              <div>
                <div class="value">{{ s.accuracyPercent ?? 0 }} %</div>
                <div class="label">{{ 'Bonnes réponses' | t }}</div>
              </div>
            </div>
            <div class="tile-v2">
              <raf-icon name="crown" [size]="26" />
              <div>
                <div class="value">{{ s.bestRank ? (s.bestRank === 1 ? ('1er' | t) : ('{n}e' | t: { n: s.bestRank })) : '–' }}</div>
                <div class="label">{{ 'Meilleure place' | t }}</div>
              </div>
            </div>
            <div class="tile-v2">
              <raf-icon name="trophy" [size]="26" />
              <div>
                <div class="value">{{ s.podiums | num }}</div>
                <div class="label">{{ 'Podiums' | t }}</div>
              </div>
            </div>
            <div class="tile-v2">
              <raf-icon name="star" [size]="26" />
              <div>
                <div class="value">{{ s.perfectSoloGames | num }}</div>
                <div class="label">{{ 'Sans-fautes solo' | t }}</div>
              </div>
            </div>
            <div class="tile-v2">
              <raf-icon name="cash" [size]="26" />
              <div>
                <div class="value">{{ s.totalWinningsHtg | num }}</div>
                <div class="label">{{ 'HTG gagnés' | t }}</div>
              </div>
            </div>
          </div>
          @if (s.favoriteSubject) {
            <div class="favorite"><raf-icon name="question" [size]="24" /> {{ 'Sujet préféré :' | t }} <strong>{{ s.favoriteSubject }}</strong></div>
          }
        }
      } @else if (statsError()) {
        <p class="stats-empty">{{ 'Statistiques indisponibles pour le moment.' | t }}</p>
      } @else {
        <div class="skeleton stats-skel"></div>
      }
    </section>

    <h2 class="section-title"><raf-icon name="bell" [size]="30" /> {{ 'Les nouvelles' | t }}</h2>

    @if (error(); as message) {
      <div class="panel">
        <div class="alert-box">{{ message }}</div>
        <button class="btn3d blue block" type="button" (click)="load()">{{ 'Réessayer' | t }}</button>
      </div>
    } @else if (!news()) {
      <div class="skeleton news-skel"></div>
      <div class="skeleton news-skel"></div>
    } @else if (news()!.length === 0) {
      <div class="empty-state">
        <raf-icon class="float" name="bell" [size]="80" />
        <div class="empty-title">{{ "Pas encore d'actualité" | t }}</div>
        <div class="empty-text">{{ "Les nouvelles de l'équipe RAF apparaîtront ici." | t }}</div>
      </div>
    } @else {
      <div class="list stagger">
        @for (n of news(); track n.id) {
          <article class="news">
            @if (n.imageUrl; as url) {
              <img class="news-img" [src]="url" alt="" loading="lazy" />
            }
            <div class="news-body">
              <div class="news-meta">
                @if (n.pinned) {
                  <span class="status-tag running">{{ 'À la une' | t }}</span>
                }
                <span>{{ n.publishedAt | date }}</span>
              </div>
              <h3 class="news-title">{{ n.title }}</h3>
              <p #text class="news-text" [class.clamped]="!expanded().has(n.id)">{{ n.body }}</p>
              <!-- Seulement si le texte depasse vraiment les 4 lignes affichees. -->
              @if (expanded().has(n.id) || overflows(text)) {
                <button class="more" type="button" (click)="toggle(n.id)">
                  {{ (expanded().has(n.id) ? 'Réduire' : 'Lire la suite') | t }}
                </button>
              }
              <raf-community type="news" [targetId]="n.id" [title]="n.title" [initial]="summaries().get(n.id) ?? null" />
            </div>
          </article>
        }
      </div>
      @if (hasMore()) {
        <button class="btn3d blue block more-news" type="button" [disabled]="loadingMore()" (click)="loadMore()">
          {{ (loadingMore() ? 'Chargement…' : 'Voir plus') | t }}
        </button>
      }
    }
  `,
  styles: `

    // raf-community{
      
    // }
    :host { display: block; }
    .stats { margin-top: 30px; margin-bottom: 8px; }
    .start-here { display: grid; justify-items: center; gap: 10px; text-align: center; margin-top: 8px; }
    .start-body { display: grid; gap: 4px; font-weight: 700; line-height: 1.4; }
    .start-body strong { font-family: var(--raf-font-display); font-weight: 400; font-size: 22px; }
    .stats-empty { margin: 4px 0 0; text-align: center; font-weight: 800; color: var(--raf-ink-soft); }
    .stats-skel { height: 220px; }
    .streak {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 14px;
      margin-bottom: 12px;
      border-radius: 18px;
      background: var(--raf-p50);
      border: 3px solid var(--raf-p200);
      filter: saturate(0.4);
      &.on {
        filter: none;
        background: linear-gradient(180deg, #ffad47, #ff8f00);
        border-color: #a85f00;
        color: #fff;
        .streak-label { color: #fff; opacity: 0.9; }
      }
    }
    .streak-value {
      font-family: var(--raf-font-display);
      font-size: 24px;
      line-height: 1;
    }
    .streak-label { font-weight: 800; font-size: 13px; color: var(--raf-ink-soft); }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    .row{
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .tile-v2{
        display: flex;
        gap: 5px;
        align-items: start;
        padding: 10px 5px;
        border-radius: 16px;
        background: #fff;
        border: 3px solid var(--raf-p200);
        box-shadow: 0 3px 0 var(--raf-p300);
        width: 100%;

    }

    .tile-v2>div{
      display: flex;
      flex-direction: column;
    }
    .tile {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      padding: 10px 4px;
      border-radius: 16px;
      background: #fff;
      border: 3px solid var(--raf-p200);
      box-shadow: 0 3px 0 var(--raf-p300);
      text-align: center;
    }
    .value {
      font-family: var(--raf-font-display);
      font-size: 21px;
      line-height: 1.1;
      white-space: nowrap;
    }
    .label { font-weight: 800; font-size: 11.5px; color: var(--raf-ink-soft); line-height: 1.2; }
    .favorite {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 12px;
      font-weight: 700;
      font-size: 14px;
      strong { font-weight: 900; }
    }

    .news-skel { height: 160px; margin-bottom: 12px; }
    .list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
    .news {
      border-radius: 22px;
      overflow: hidden;
      background: linear-gradient(180deg, #ffffff, var(--raf-p50));
      border: 3px solid var(--raf-p200);
      box-shadow: inset 0 0 0 2px #fff, 0 5px 0 var(--raf-p300), 0 10px 16px rgba(184, 106, 0, 0.18);
      color: var(--raf-ink);
    }
    .news-img {
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      border-bottom: 3px solid var(--raf-p200);
    }
    .news-body { padding: 12px 14px 14px; }
    .news-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 800;
      font-size: 12.5px;
      color: var(--raf-ink-soft);
    }
    .news-title {
      margin: 6px 0 4px;
      font-family: var(--raf-font-display);
      font-weight: 400;
      font-size: 21px;
      line-height: 1.15;
    }
    .news-text {
      margin: 0;
      font-weight: 600;
      font-size: 14.5px;
      line-height: 1.45;
      white-space: pre-line;
      overflow-wrap: anywhere;
      &.clamped {
        display: -webkit-box;
        -webkit-line-clamp: 4;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
    }
    .more {
      margin-top: 6px;
      padding: 0;
      background: none;
      border: none;
      font-family: inherit;
      font-weight: 900;
      font-size: 14px;
      color: var(--raf-edge-dark);
    }
    .more-news { margin-top: 14px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewsTabComponent implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly subscription = inject(SubscriptionStateService);

  protected readonly progress = signal<Progress | null>(null);
  protected readonly hunt = signal<Hunt | null>(null);
  protected readonly stats = signal<PlayerStats | null>(null);
  protected readonly statsError = signal(false);
  protected readonly news = signal<NewsItem[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly hasMore = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly expanded = signal<Set<number>>(new Set());
  /** J'aime et commentaires des actualites affichees, charges en lot. */
  protected readonly summaries = signal<Map<number, CommunitySummary>>(new Map());
  private page = 0;

  ngOnInit(): void {
    void this.load();
  }

  protected goPractice(): void {
    void this.router.navigate(['/accueil'], { queryParams: { onglet: 'entrainement' } });
  }

  /** Recharge les statistiques et la premiere page d'actualites. */
  async load(): Promise<void> {
    this.error.set(null);
    this.statsError.set(false);
    // Les deux blocs sont independants : l'echec de l'un n'empeche pas l'autre.
    await Promise.all([
      firstValueFrom(this.apiService.progress())
        .then((p) => this.progress.set(p))
        .catch(() => undefined),
      firstValueFrom(this.apiService.hunt())
        .then((h) => this.hunt.set(h))
        .catch(() => undefined),
      firstValueFrom(this.apiService.myStats())
        .then((s) => this.stats.set(s))
        .catch(() => this.statsError.set(!this.stats())),
      firstValueFrom(this.apiService.news(0, PAGE_SIZE))
        .then((page) => {
          this.page = 0;
          this.news.set(page.content);
          this.hasMore.set(!page.last);
          void this.loadSummaries(page.content, true);
        })
        .catch((e) => {
          if (!this.news()) {
            this.error.set(errorMessage(e));
          }
        }),
    ]);
  }

  protected async loadMore(): Promise<void> {
    this.loadingMore.set(true);
    try {
      const page = await firstValueFrom(this.apiService.news(this.page + 1, PAGE_SIZE));
      this.page++;
      this.news.update((current) => [...(current ?? []), ...page.content]);
      this.hasMore.set(!page.last);
      void this.loadSummaries(page.content, false);
    } catch {
      // Le bouton reste affiche : le joueur peut reessayer.
    } finally {
      this.loadingMore.set(false);
    }
  }

  /** Sans reponse (reseau, fonction coupee) : pas de barre, le fil reste lisible. */
  private async loadSummaries(items: NewsItem[], replace: boolean): Promise<void> {
    if (!items.length) {
      return;
    }
    try {
      const list = await firstValueFrom(this.apiService.communitySummaries('news', items.map((n) => n.id)));
      this.summaries.update((current) => {
        const next = replace ? new Map<number, CommunitySummary>() : new Map(current);
        list.forEach((s) => next.set(s.id, s));
        return next;
      });
    } catch {
      // Rien a afficher.
    }
  }

  protected overflows(element: HTMLElement): boolean {
    return element.scrollHeight > element.clientHeight + 1;
  }

  protected toggle(id: number): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }
}
