import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, IonModal } from '@ionic/angular/standalone';
import { firstValueFrom } from 'rxjs';

import { ApiService } from '../core/api.service';
import { errorCode } from '../core/errors';
import { FeedbackService } from '../core/feedback.service';
import { TPipe, t } from '../core/i18n';
import { CommunityComment, CommunitySummary, CommunityType, ReportReason } from '../core/models';
import { IconComponent } from './icon.component';
import { AgoPipe, DateTimePipe } from './pipes';
import { closeModal } from './modal';

const PAGE_SIZE = 20;

/**
 * J'aime et commentaires d'un element (actualite, quiz) : la barre (coeur et bulle
 * avec leurs compteurs) et la fenetre des commentaires.
 *
 * Rien ne s'affiche quand tout est coupe (interrupteur general, type ou element) :
 * le serveur renvoie alors j'aime desactives et fil ferme.
 */
import { PlanBadgeComponent } from './plan-badge.component';

@Component({
  selector: 'raf-community',
  imports: [NgTemplateOutlet, TPipe, IconComponent, AgoPipe, DateTimePipe, IonModal, PlanBadgeComponent],
  template: `
    @if (summary(); as s) {
      @if (s.likesEnabled || s.commentsState !== 'CLOSED') {
        <div class="bar">
          @if (s.likesEnabled) {
            <button type="button" class="chip" [class.on]="s.liked" [disabled]="liking()" (click)="toggleLike()"
                    [attr.aria-label]="(s.liked ? 'Je n’aime plus' : 'J’aime') | t">
              <raf-icon [name]="s.liked ? 'heart' : 'heart-empty'" [size]="24" />
              <span>{{ s.likeCount }}</span>
            </button>
          }
          @if (s.commentsState !== 'CLOSED') {
            <button type="button" class="chip" (click)="openComments()" [attr.aria-label]="'Commentaires' | t">
              <raf-icon name="comment" [size]="24" />
              <span>{{ s.commentCount }}</span>
            </button>
          }
        </div>
      }
    }

    <ion-modal #sheet class="raf-sheet" [isOpen]="open()" (didDismiss)="open.set(false)"
               [initialBreakpoint]="0.92" [breakpoints]="[0, 0.92]" [handle]="true">
      <ng-template>
        <div class="sheet">
          <header class="sheet-head">
            <div class="sheet-title">
              <raf-icon name="comment" [size]="28" />
              <div>
                <strong>{{ 'Commentaires' | t }} @if (summary(); as s) { ({{ s.commentCount }}) }</strong>
                @if (title()) { <span class="sub">{{ title() }}</span> }
              </div>
            </div>
            <button type="button" class="close" (click)="close()" [attr.aria-label]="'Fermer' | t">✕</button>
          </header>

          <div class="sheet-list">
            @if (loadError()) {
              <div class="alert-box">{{ 'Impossible de charger les commentaires.' | t }}</div>
              <button class="btn3d blue block" type="button" (click)="reload()">{{ 'Réessayer' | t }}</button>
            } @else if (!comments()) {
              <div class="skeleton c-skel"></div>
              <div class="skeleton c-skel"></div>
            } @else if (comments()!.length === 0) {
              <div class="empty">
                <raf-icon class="float" name="comment" [size]="64" />
                <p>{{ 'Aucun commentaire pour le moment. Lance la discussion !' | t }}</p>
              </div>
            } @else {
              @for (c of comments(); track c.id) {
                <ng-container *ngTemplateOutlet="item; context: { $implicit: c }" />
              }
              @if (hasMore()) {
                <button class="btn3d cream block" type="button" [disabled]="loadingMore()" (click)="loadMore()">
                  {{ (loadingMore() ? 'Chargement…' : 'Voir plus de commentaires') | t }}
                </button>
              }
            }
          </div>

          <footer class="composer">
            @switch (block()) {
              @case ('LOCKED') {
                <p class="note">{{ 'Discussion verrouillée : tu peux la lire, mais plus y écrire.' | t }}</p>
              }
              @case ('CONTACT_UNVERIFIED') {
                <p class="note">{{ 'Confirme ton email ou ton téléphone pour pouvoir commenter.' | t }}</p>
                <button class="btn3d blue block" type="button" (click)="goProfile()">{{ 'Confirmer maintenant' | t }}</button>
              }
              @case ('BANNED') {
                <p class="note">
                  @if (summary()?.bannedUntil; as until) {
                    {{ 'Tu ne peux pas commenter jusqu’au {d}.' | t: { d: (until | dateTime) } }}
                  } @else {
                    {{ 'Tu ne peux pas commenter pour le moment.' | t }}
                  }
                </p>
              }
              @default {
                @if (replyTo(); as r) {
                  <div class="replying">
                    <span>{{ 'Réponse à {name}' | t: { name: r.author } }}</span>
                    <button type="button" (click)="replyTo.set(null)">{{ 'Annuler' | t }}</button>
                  </div>
                }
                @if (editing()) {
                  <div class="replying">
                    <span>{{ 'Modification de ton commentaire' | t }}</span>
                    <button type="button" (click)="cancelEdit()">{{ 'Annuler' | t }}</button>
                  </div>
                }
                <div class="compose-row">
                  <textarea #box rows="2" [maxLength]="maxLength()" [value]="draft()" (input)="draft.set(box.value)"
                            [placeholder]="(replyTo() ? 'Écris ta réponse…' : 'Écris un commentaire…') | t"></textarea>
                  <button class="btn3d green send" type="button" [disabled]="!draft().trim() || sending()" (click)="send()"
                          [attr.aria-label]="'Envoyer' | t">
                    <raf-icon name="play" [size]="22" />
                  </button>
                </div>
                <div class="count" [class.near]="draft().length > maxLength() - 30">{{ draft().length }} / {{ maxLength() }}</div>
              }
            }
          </footer>
        </div>

        <ng-template #item let-c>
          <article class="comment" [class.official]="c.official" [class.muted]="c.status !== 'VISIBLE'">
            <div class="c-head">
              <span class="author">{{ c.author }}</span>
              <raf-plan-badge [code]="c.plan" />
              @if (c.official) { <span class="badge raf">RAF</span> }
              @if (c.pinned) { <span class="badge pin">{{ 'Épinglé' | t }}</span> }
              <span class="when">{{ c.createdAt | ago }}{{ c.edited ? ' · ' + ('modifié' | t) : '' }}</span>
            </div>
            @if (c.status === 'PENDING') { <div class="state">{{ 'En attente de validation : visible par toi seulement.' | t }}</div> }
            @if (c.status === 'HIDDEN') { <div class="state">{{ 'Masqué par l’équipe RAF : visible par toi seulement.' | t }}</div> }
            <p class="c-body">{{ c.body }}</p>
            <div class="c-actions">
              @if (summary()?.likesEnabled && c.status === 'VISIBLE') {
                <button type="button" class="mini" [class.on]="c.liked" (click)="likeComment(c)">
                  <raf-icon [name]="c.liked ? 'heart' : 'heart-empty'" [size]="18" /> {{ c.likeCount }}
                </button>
              }
              @if (!block() && c.status === 'VISIBLE') {
                <button type="button" class="mini" (click)="startReply(c)">{{ 'Répondre' | t }}</button>
              }
              @if (c.mine && !block() && c.status !== 'HIDDEN') {
                <button type="button" class="mini" (click)="startEdit(c)">{{ 'Modifier' | t }}</button>
              }
              @if (!c.mine && !c.official && c.status === 'VISIBLE') {
                <button type="button" class="mini" [disabled]="c.reported" (click)="report(c)">
                  {{ (c.reported ? 'Signalé' : 'Signaler') | t }}
                </button>
              }
              @if (c.mine) {
                <button type="button" class="mini danger" (click)="remove(c)">{{ 'Supprimer' | t }}</button>
              }
            </div>
            @if (c.replies?.length) {
              <div class="replies">
                @for (r of c.replies; track r.id) {
                  <ng-container *ngTemplateOutlet="item; context: { $implicit: r }" />
                }
              </div>
            }
            @if (c.parentId === null && c.replyCount > (c.replies?.length ?? 0)) {
              <button type="button" class="more-replies" (click)="loadReplies(c)">
                {{ 'Voir les {n} réponses' | t: { n: c.replyCount } }}
              </button>
            }
          </article>
        </ng-template>
      </ng-template>
    </ion-modal>
  `,
  styles: `
    :host { display: block; height: fit-content;}
    .bar { display: flex; gap: 8px; margin-top: 10px; height: 100%; width: fit-content; padding: 5px 0; 
      box-shadow: none; border: none; background: none;
    }
    :host(.center) .bar { justify-content: center; }
    .chip {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 4px 12px 4px 8px; border-radius: 999px;
      background: #fff; border: 3px solid var(--raf-p200); box-shadow: 0 3px 0 var(--raf-p300);
      font-family: inherit; font-weight: 900; font-size: 15px; color: var(--raf-ink);
      &.on { border-color: #ff8a96; box-shadow: 0 3px 0 #b5162c; color: #8a0d1f; }
      &:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--raf-p300); }
    }
    .btn3d.green.send{ aspect-ratio: 1/1; width: fit-content; height: fit-content; }
    /*
     * La feuille s'ouvre au cran 0.92 : Ionic garde la fenetre pleine hauteur et en
     * pousse 8 % sous le bord de l'ecran. On n'occupe donc que la partie visible, sinon
     * la zone de saisie (en bas) sort de l'ecran.
     */
    .sheet { display: flex; flex-direction: column; height: 92%; max-height: 92dvh; min-height: 0; background: var(--raf-p50); color: var(--raf-ink); }
    .sheet-head {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 18px 16px 10px; border-bottom: 3px solid var(--raf-p200); background: #fff;
    }
    .sheet-title { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .sheet-title strong { display: block; font-family: var(--raf-font-display); font-weight: 400; font-size: 21px; }
    .sub { display: block; font-weight: 700; font-size: 13px; color: var(--raf-ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 62vw; }
    .close { width: 40px; height: 40px; border-radius: 12px; border: 3px solid var(--raf-p200); background: #fff; font-size: 18px; font-weight: 900; color: var(--raf-ink); }
    .sheet-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 12px 16px; display: grid; align-content: start; gap: 10px; }
    .c-skel { height: 84px; }
    .empty { text-align: center; padding: 24px 8px; font-weight: 800; color: var(--raf-ink-soft); }
    .comment {
      background: #fff; border: 3px solid var(--raf-p200); border-radius: 18px; padding: 10px 12px;
      &.official { border-color: #ffb347; background: linear-gradient(180deg, #fffaf0, #fff3dc); }
      &.muted { opacity: 0.75; border-style: dashed; }
    }
    .c-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; }
    .author { font-weight: 900; }
    .badge { padding: 1px 8px; border-radius: 999px; font-weight: 900; font-size: 11px; color: #fff; }
    .badge.raf { background: linear-gradient(180deg, #ffad47, #ff8f00); }
    .badge.pin { background: #3a7bd5; }
    .when { color: var(--raf-ink-soft); font-weight: 700; }
    .state { margin-top: 4px; font-size: 12px; font-weight: 800; color: #a85f00; }
    .c-body { margin: 6px 0 4px; font-weight: 600; font-size: 15px; line-height: 1.4; white-space: pre-line; overflow-wrap: anywhere; }
    .c-actions { display: flex; flex-wrap: wrap; gap: 12px; }
    .mini {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 0; background: none; border: none;
      font-family: inherit; font-weight: 900; font-size: 13px; color: var(--raf-ink-soft);
      &.on { color: #b5162c; }
      &.danger { color: #b5162c; }
    }
    .replies { margin-top: 8px; padding-left: 12px; border-left: 3px solid var(--raf-p200); display: grid; gap: 8px; }
    .replies .comment { border-width: 2px; }
    .more-replies { margin-top: 6px; background: none; border: none; padding: 0; font-family: inherit; font-weight: 900; font-size: 13px; color: var(--raf-edge-dark); }
    .composer { flex-shrink: 0; padding: 10px 16px calc(12px + env(safe-area-inset-bottom)); border-top: 3px solid var(--raf-p200); background: #fff; }
    .note { margin: 0 0 8px; font-weight: 800; font-size: 14px; color: var(--raf-ink-soft); text-align: center; }
    .replying { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-size: 13px; font-weight: 800; color: var(--raf-ink-soft); }
    .replying button { background: none; border: none; font-family: inherit; font-weight: 900; color: #b5162c; }
    .compose-row { display: flex; gap: 8px; align-items: center; min-width: 0; }
    /* 16 px : en dessous, iOS zoome sur le champ et le fait deborder de l'ecran. */
    textarea {
      flex: 1; min-width: 0; width: 100%; box-sizing: border-box; max-height: 30dvh; resize: none; border-radius: 16px; border: 3px solid var(--raf-p200); padding: 8px 10px;
      font-family: inherit; font-weight: 600; font-size: 16px; color: var(--raf-ink); background: var(--raf-p50);
      &:focus { outline: none; border-color: var(--raf-p300); }
    }
    .send { flex-shrink: 0; width: 52px; height: 52px; padding: 0; display: grid; place-items: center; }
    .count { margin-top: 2px; margin-left: 10px; text-align: left; font-size: 11px; font-weight: 800; color: var(--raf-ink-soft); &.near { color: #b5162c; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityComponent {
  private readonly api = inject(ApiService);
  private readonly feedback = inject(FeedbackService);
  private readonly router = inject(Router);

  readonly type = input.required<CommunityType>();
  readonly targetId = input.required<number>();
  readonly title = input<string | null>(null);
  /** Etat deja charge (fil d'actualite, en lot) ; sinon le composant le charge lui-meme. */
  readonly initial = input<CommunitySummary | null | undefined>(undefined);
  readonly changed = output<CommunitySummary>();

  protected readonly summary = signal<CommunitySummary | null>(null);
  protected readonly open = signal(false);
  protected readonly comments = signal<CommunityComment[] | null>(null);
  protected readonly loadError = signal(false);
  protected readonly hasMore = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly liking = signal(false);
  protected readonly sending = signal(false);
  protected readonly draft = signal('');
  protected readonly replyTo = signal<CommunityComment | null>(null);
  protected readonly editing = signal<CommunityComment | null>(null);
  protected readonly block = computed(() => this.summary()?.commentBlock ?? null);
  protected readonly maxLength = computed(() => this.summary()?.maxLength ?? 500);
  private page = 0;
  private readonly sheet = viewChild<IonModal>('sheet');
  private readonly alerts = inject(AlertController);

  constructor() {
    effect(() => {
      const given = this.initial();
      if (given !== undefined) {
        this.summary.set(given);
        return;
      }
      const type = this.type();
      const id = this.targetId();
      firstValueFrom(this.api.communitySummary(type, id))
        .then((s) => this.summary.set(s))
        .catch(() => this.summary.set(null));
    });
  }

  private setSummary(s: CommunitySummary): void {
    this.summary.set(s);
    this.changed.emit(s);
  }

  protected async toggleLike(): Promise<void> {
    const s = this.summary();
    if (!s || this.liking()) {
      return;
    }
    const on = !s.liked;
    // Affichage immediat, corrige par la reponse du serveur.
    this.summary.set({ ...s, liked: on, likeCount: Math.max(0, s.likeCount + (on ? 1 : -1)) });
    this.liking.set(true);
    try {
      this.setSummary(await firstValueFrom(this.api.like(this.type(), this.targetId(), on)));
      if (on) {
        void this.feedback.buzz('success');
      }
    } catch (e) {
      this.summary.set(s);
      void this.feedback.error(e);
    } finally {
      this.liking.set(false);
    }
  }

  protected openComments(): void {
    this.open.set(true);
    void this.reload();
  }

  protected async close(): Promise<void> {
    await closeModal(this.open, this.sheet());
  }

  protected goProfile(): void {
    void this.close().then(() => this.router.navigate(['/profil']));
  }

  protected async reload(): Promise<void> {
    this.loadError.set(false);
    this.comments.set(null);
    try {
      const [page, s] = await Promise.all([
        firstValueFrom(this.api.comments(this.type(), this.targetId(), 0, PAGE_SIZE)),
        firstValueFrom(this.api.communitySummary(this.type(), this.targetId())),
      ]);
      this.page = 0;
      this.comments.set(page.content);
      this.hasMore.set(!page.last);
      this.setSummary(s);
    } catch {
      this.loadError.set(true);
    }
  }

  protected async loadMore(): Promise<void> {
    this.loadingMore.set(true);
    try {
      const page = await firstValueFrom(this.api.comments(this.type(), this.targetId(), this.page + 1, PAGE_SIZE));
      this.page++;
      this.comments.update((current) => [...(current ?? []), ...page.content.filter((c) => !current?.some((x) => x.id === c.id))]);
      this.hasMore.set(!page.last);
    } catch (e) {
      void this.feedback.error(e);
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected async loadReplies(parent: CommunityComment): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.replies(parent.id));
      this.patch(parent.id, (c) => ({ ...c, replies: page.content, replyCount: page.totalElements }));
    } catch (e) {
      void this.feedback.error(e);
    }
  }

  protected startReply(c: CommunityComment): void {
    this.editing.set(null);
    // Une seule profondeur : repondre a une reponse, c'est repondre a son commentaire principal.
    const parent = c.parentId === null ? c : this.comments()?.find((x) => x.id === c.parentId) ?? c;
    this.replyTo.set(parent);
  }

  protected startEdit(c: CommunityComment): void {
    this.replyTo.set(null);
    this.editing.set(c);
    this.draft.set(c.body);
  }

  protected cancelEdit(): void {
    this.editing.set(null);
    this.draft.set('');
  }

  protected async send(): Promise<void> {
    const body = this.draft().trim();
    if (!body || this.sending()) {
      return;
    }
    this.sending.set(true);
    try {
      const editing = this.editing();
      if (editing) {
        const updated = await firstValueFrom(this.api.editComment(editing.id, body));
        this.patch(editing.id, (c) => ({ ...c, body: updated.body, edited: updated.edited, status: updated.status }));
        if (editing.status === 'VISIBLE' && updated.status === 'PENDING') {
          void this.feedback.toast(t('Ton commentaire sera visible après validation par l’équipe.'));
          const s = this.summary();
          if (s) {
            const gone = 1 + (editing.parentId === null ? editing.replyCount : 0);
            this.setSummary({ ...s, commentCount: Math.max(0, s.commentCount - gone) });
          }
        }
        this.editing.set(null);
      } else {
        const parent = this.replyTo();
        const created = await firstValueFrom(this.api.postComment(this.type(), this.targetId(), body, parent?.id ?? null));
        if (parent) {
          this.patch(parent.id, (c) => ({ ...c, replies: [...(c.replies ?? []), created], replyCount: c.replyCount + 1 }));
        } else {
          this.comments.update((current) => [created, ...(current ?? [])]);
        }
        const s = this.summary();
        if (s && created.status === 'VISIBLE') {
          this.setSummary({ ...s, commentCount: s.commentCount + 1 });
        }
        if (created.status === 'PENDING') {
          void this.feedback.toast(t('Ton commentaire sera visible après validation par l’équipe.'));
        }
        this.replyTo.set(null);
      }
      this.draft.set('');
    } catch (e) {
      // Les regles ont pu changer (fil verrouille, interdiction) : on se remet a jour.
      const code = errorCode(e);
      if (code && code.startsWith('COMMUNITY_') && code !== 'COMMUNITY_TOO_FAST' && code !== 'COMMUNITY_COMMENT_INVALID') {
        firstValueFrom(this.api.communitySummary(this.type(), this.targetId())).then((s) => this.setSummary(s)).catch(() => undefined);
      }
      void this.feedback.error(e);
    } finally {
      this.sending.set(false);
    }
  }

  protected async likeComment(c: CommunityComment): Promise<void> {
    const on = !c.liked;
    this.patch(c.id, (x) => ({ ...x, liked: on, likeCount: Math.max(0, x.likeCount + (on ? 1 : -1)) }));
    try {
      const state = await firstValueFrom(this.api.likeComment(c.id, on));
      this.patch(c.id, (x) => ({ ...x, liked: state.liked, likeCount: state.likeCount }));
    } catch (e) {
      this.patch(c.id, (x) => ({ ...x, liked: c.liked, likeCount: c.likeCount }));
      void this.feedback.error(e);
    }
  }

  protected async report(c: CommunityComment): Promise<void> {
    const reason = await this.askReason();
    if (!reason) {
      return;
    }
    try {
      await firstValueFrom(this.api.reportComment(c.id, reason));
      this.patch(c.id, (x) => ({ ...x, reported: true }));
      void this.feedback.toast(t('Merci, l’équipe RAF va regarder ce commentaire.'));
    } catch (e) {
      void this.feedback.error(e);
    }
  }

  private async askReason(): Promise<ReportReason | null> {
    const alert = await this.alerts.create({
      header: t('Signaler ce commentaire ?'),
      inputs: [
        { type: 'radio', label: t('Insulte ou harcèlement'), value: 'INSULT', checked: true },
        { type: 'radio', label: t('Spam ou publicité'), value: 'SPAM' },
        { type: 'radio', label: t('Arnaque'), value: 'SCAM' },
        { type: 'radio', label: t('Contenu sexuel'), value: 'SEXUAL' },
        { type: 'radio', label: t('Autre raison'), value: 'OTHER' },
      ],
      buttons: [
        { text: t('Annuler'), role: 'cancel' },
        { text: t('Signaler'), role: 'confirm' },
      ],
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss();
    return role === 'confirm' ? (data?.values as ReportReason) ?? null : null;
  }

  protected async remove(c: CommunityComment): Promise<void> {
    if (!(await this.confirmDelete())) {
      return;
    }
    try {
      await firstValueFrom(this.api.deleteComment(c.id));
      if (c.parentId === null) {
        this.comments.update((current) => (current ?? []).filter((x) => x.id !== c.id));
      } else {
        this.patch(c.parentId, (p) => ({
          ...p, replies: (p.replies ?? []).filter((r) => r.id !== c.id), replyCount: Math.max(0, p.replyCount - 1),
        }));
      }
      const s = this.summary();
      if (s && c.status === 'VISIBLE') {
        const removed = 1 + (c.parentId === null ? c.replyCount : 0);
        this.setSummary({ ...s, commentCount: Math.max(0, s.commentCount - removed) });
      }
    } catch (e) {
      void this.feedback.error(e);
    }
  }

  private async confirmDelete(): Promise<boolean> {
    const alert = await this.alerts.create({
      header: t('Supprimer ce commentaire ?'),
      message: t('Ses réponses disparaîtront aussi.'),
      buttons: [
        { text: t('Garder'), role: 'cancel' },
        { text: t('Supprimer'), role: 'destructive' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role === 'destructive';
  }

  /** Modifie un commentaire principal ou une reponse, ou qu'il soit dans la liste. */
  private patch(id: number, change: (c: CommunityComment) => CommunityComment): void {
    this.comments.update((current) => (current ?? []).map((c) => {
      if (c.id === id) {
        return change(c);
      }
      if (c.replies?.some((r) => r.id === id)) {
        return { ...c, replies: c.replies.map((r) => (r.id === id ? change(r) : r)) };
      }
      return c;
    }));
  }
}

