import { Injectable, inject } from '@angular/core';
import { gsap } from 'gsap';
import type { Application, Particle, ParticleContainer, Texture } from 'pixi.js';

import { MotionService } from './motion.service';

/** Point a l'ecran (pixels CSS), ou element dont on prend le centre. */
export type FxTarget = { x: number; y: number } | Element | null | undefined;

type Shape = 'rect' | 'circle' | 'star' | 'coin' | 'cash' | 'spark';

interface Body {
  p: Particle;
  vx: number;
  vy: number;
  vr: number;
  gravity: number;
  drag: number;
  /** Perte d'opacite par image (60 i/s). */
  fade: number;
  /** Retournement des confettis (largeur qui oscille). */
  flip: number;
  baseScale: number;
}

interface Engine {
  app: Application;
  layer: ParticleContainer;
  textures: Record<Shape, Texture>;
  ParticleCtor: typeof Particle;
}

const CONFETTI_COLORS = [0xffcf2e, 0xff8a1f, 0xff4d6d, 0x4cc3ff, 0x7be34f, 0xb26cff, 0xffffff];
const MAX_PARTICLES = 600;

/*
 * Effets de particules du jeu, rendus en WebGL par PixiJS sur un calque transparent
 * au-dessus de l'app (aucun toucher intercepte). Pratiques des jeux en ligne :
 *  - PixiJS est charge a la premiere utilisation (import dynamique) : le demarrage
 *    de l'app reste leger ;
 *  - un seul canvas et un seul ParticleContainer (rendu par lots, une texture
 *    commune generee au lancement : aucun fichier image) ;
 *  - la boucle de rendu s'arrete quand plus rien ne bouge (batterie) ;
 *  - trajectoires des pieces animees par GSAP, physique simple pour le reste ;
 *  - plafond de particules, resolution limitee a 2x.
 * « Animations réduites » ou WebGL indisponible : aucun effet, l'app fonctionne pareil.
 */
@Injectable({ providedIn: 'root' })
export class FxService {
  private readonly motion = inject(MotionService);
  private engine: Promise<Engine | null> | null = null;
  private readonly bodies: Body[] = [];
  private tweens = 0;

  /** Precharge le moteur (ex. pendant la derniere question) pour un premier effet sans attente. */
  warmUp(): void {
    if (!this.motion.reduced()) {
      void this.load();
    }
  }

  /** Explosion de confettis. */
  async confetti(from: FxTarget = null, count = 120): Promise<void> {
    const engine = await this.ready();
    if (!engine) {
      return;
    }
    const o = this.point(from) ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.35 };
    const shapes: Shape[] = ['rect', 'rect', 'circle', 'star'];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
      const speed = 6 + Math.random() * 10;
      const shape = shapes[(Math.random() * shapes.length) | 0];
      this.spawn(engine, shape, o.x, o.y, {
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vr: (Math.random() - 0.5) * 0.35,
        gravity: 0.32,
        drag: 0.975,
        fade: 0.006 + Math.random() * 0.006,
        flip: shape === 'rect' ? 0.15 + Math.random() * 0.2 : 0,
        scale: 0.5 + Math.random() * 0.5,
        tint: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0],
      });
    }
  }

  /** Etincelles autour d'un point (bouton touche, badge debloque...). */
  async sparkle(at: FxTarget, count = 18, tint = 0xffe066): Promise<void> {
    const engine = await this.ready();
    const o = this.point(at);
    if (!engine || !o) {
      return;
    }
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 2.5 + Math.random() * 4;
      this.spawn(engine, i % 3 === 0 ? 'star' : 'spark', o.x, o.y, {
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vr: (Math.random() - 0.5) * 0.3,
        gravity: 0.04,
        drag: 0.93,
        fade: 0.025 + Math.random() * 0.02,
        flip: 0,
        scale: 0.35 + Math.random() * 0.45,
        tint,
      });
    }
  }

  /**
   * Pieces (ou billets) qui jaillissent de `from` puis volent en courbe vers `to`
   * (le compteur du portefeuille). `onArrive` est appele a chaque piece arrivee
   * (son, rebond du compteur) ; la promesse se resout quand toutes sont arrivees.
   */
  async coins(from: FxTarget, to: FxTarget, count = 10, kind: 'coin' | 'cash' = 'coin',
              onArrive?: (index: number) => void): Promise<void> {
    const engine = await this.ready();
    const a = this.point(from);
    const b = this.point(to);
    if (!engine || !a || !b) {
      return;
    }
    const n = Math.min(count, 24);
    const flights: Promise<void>[] = [];
    for (let i = 0; i < n; i++) {
      const p = new engine.ParticleCtor({ texture: engine.textures[kind], anchorX: 0.5, anchorY: 0.5, x: a.x, y: a.y, scaleX: 0, scaleY: 0 });
      engine.layer.addParticle(p);
      // Point de controle de la courbe : eclatement autour du depart, puis vol vers la cible.
      const spread = { x: a.x + (Math.random() - 0.5) * 160, y: a.y - 40 - Math.random() * 120 };
      const state = { t: 0, s: 0 };
      this.tweens++;
      this.wake(engine);
      flights.push(
        new Promise<void>((resolve) => {
          gsap.timeline({
            delay: i * 0.06,
            onComplete: () => {
              engine.layer.removeParticle(p);
              this.tweens--;
              onArrive?.(i);
              resolve();
            },
          })
            .to(state, { s: 0.7, duration: 0.18, ease: 'back.out(3)', onUpdate: () => { p.scaleX = p.scaleY = state.s; } })
            .to(state, {
              t: 1,
              s: 0.45,
              duration: 0.7 + Math.random() * 0.2,
              ease: 'power2.in',
              onUpdate: () => {
                const t = state.t;
                const u = 1 - t;
                // Bezier quadratique depart -> controle -> cible.
                p.x = u * u * a.x + 2 * u * t * spread.x + t * t * b.x;
                p.y = u * u * a.y + 2 * u * t * spread.y + t * t * b.y;
                p.scaleX = p.scaleY = state.s;
                p.rotation = t * 6;
              },
            }, 0.05);
        }),
      );
    }
    await Promise.all(flights);
  }

  // --- Retours sur un element (GSAP) ------------------------------------------------

  /** Reponse choisie : le bouton s'ecrase puis rebondit, petit eclat neutre (ne dit pas si c'est juste). */
  press(el: Element | null | undefined): void {
    if (!el || this.motion.reduced()) {
      return;
    }
    gsap.fromTo(el, { scale: 0.9 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' });
    void this.sparkle(el, 10, 0xffffff);
  }

  /** Bonne reponse (Entrainement) : rebond et etincelles vertes. */
  good(el: Element | null | undefined): void {
    if (!el || this.motion.reduced()) {
      return;
    }
    gsap.fromTo(el, { scale: 1.1 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.4)', clearProps: 'transform' });
    void this.sparkle(el, 22, 0x7be34f);
  }

  /** Mauvaise reponse (Entrainement) : le bouton tremble. */
  bad(el: Element | null | undefined): void {
    if (!el || this.motion.reduced()) {
      return;
    }
    gsap.fromTo(el, { x: -12 }, { x: 0, duration: 0.55, ease: 'elastic.out(1.2, 0.2)', clearProps: 'transform' });
  }

  /** Apparition qui « claque » (compteur de serie, pastille). */
  pop(el: Element | null | undefined, from = 0.4): void {
    if (!el || this.motion.reduced()) {
      return;
    }
    gsap.fromTo(el, { scale: from, rotation: -8 }, { scale: 1, rotation: 0, duration: 0.55, ease: 'back.out(3)', clearProps: 'transform' });
  }

  // --- Moteur --------------------------------------------------------------------

  private async ready(): Promise<Engine | null> {
    if (this.motion.reduced() || typeof window === 'undefined') {
      return null;
    }
    return this.load();
  }

  private load(): Promise<Engine | null> {
    this.engine ??= this.create().catch(() => null);
    return this.engine;
  }

  private async create(): Promise<Engine | null> {
    const PIXI = await import('pixi.js');
    const app = new PIXI.Application();
    await app.init({
      backgroundAlpha: 0,
      resizeTo: window,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: 'webgl',
      autoStart: false,
    });
    const canvas = app.canvas;
    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      pointerEvents: 'none',
      zIndex: '100000',
    });
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    const textures = this.atlas(PIXI, app);
    const layer = new PIXI.ParticleContainer({
      dynamicProperties: { position: true, rotation: true, vertex: true, color: true, uvs: true },
    });
    app.stage.addChild(layer);
    app.ticker.add((ticker) => this.step(ticker.deltaTime, layer, app));
    return { app, layer, textures, ParticleCtor: PIXI.Particle };
  }

  /** Une seule texture (atlas) dessinee au lancement ; chaque forme en est un cadre. */
  private atlas(PIXI: typeof import('pixi.js'), app: Application): Record<Shape, Texture> {
    const cell = 48;
    const shapes: Shape[] = ['rect', 'circle', 'star', 'coin', 'cash', 'spark'];
    const sheet = new PIXI.Container();
    shapes.forEach((shape, i) => {
      const g = new PIXI.Graphics();
      const cx = i * cell + cell / 2;
      const cy = cell / 2;
      switch (shape) {
        case 'rect':
          g.rect(cx - 7, cy - 11, 14, 22).fill(0xffffff);
          break;
        case 'circle':
          g.circle(cx, cy, 8).fill(0xffffff);
          break;
        case 'star':
          g.star(cx, cy, 5, 14, 6).fill(0xffffff);
          break;
        case 'spark':
          g.star(cx, cy, 4, 16, 3).fill(0xffffff);
          break;
        case 'coin':
          g.circle(cx, cy, 20).fill(0xc98a00);
          g.circle(cx, cy - 1, 18).fill(0xffcf2e);
          g.circle(cx, cy - 1, 12).stroke({ width: 3, color: 0xe7a400 });
          g.ellipse(cx - 6, cy - 8, 5, 3).fill({ color: 0xffffff, alpha: 0.7 });
          break;
        case 'cash':
          g.roundRect(cx - 21, cy - 13, 42, 26, 5).fill(0x2f8a0e);
          g.roundRect(cx - 19, cy - 11, 38, 22, 4).fill(0x6fd44a);
          g.circle(cx, cy, 6).stroke({ width: 3, color: 0x2f8a0e });
          break;
      }
      sheet.addChild(g);
    });
    const base = app.renderer.generateTexture({
      target: sheet,
      frame: new PIXI.Rectangle(0, 0, cell * shapes.length, cell),
      resolution: 2,
      antialias: true,
    });
    const textures = {} as Record<Shape, Texture>;
    shapes.forEach((shape, i) => {
      textures[shape] = new PIXI.Texture({ source: base.source, frame: new PIXI.Rectangle(i * cell, 0, cell, cell) });
    });
    return textures;
  }

  private spawn(engine: Engine, shape: Shape, x: number, y: number,
                o: { vx: number; vy: number; vr: number; gravity: number; drag: number; fade: number; flip: number; scale: number; tint: number }): void {
    if (this.bodies.length >= MAX_PARTICLES) {
      return;
    }
    const p = new engine.ParticleCtor({
      texture: engine.textures[shape],
      x,
      y,
      anchorX: 0.5,
      anchorY: 0.5,
      scaleX: o.scale,
      scaleY: o.scale,
      rotation: Math.random() * Math.PI,
      tint: o.tint,
      alpha: 1,
    });
    engine.layer.addParticle(p);
    this.bodies.push({ p, vx: o.vx, vy: o.vy, vr: o.vr, gravity: o.gravity, drag: o.drag, fade: o.fade, flip: o.flip, baseScale: o.scale });
    this.wake(engine);
  }

  private wake(engine: Engine): void {
    if (!engine.app.ticker.started) {
      engine.app.ticker.start();
    }
  }

  /** Physique a pas variable (dt = 1 a 60 i/s), puis arret de la boucle si tout est fini. */
  private step(dt: number, layer: ParticleContainer, app: Application): void {
    const height = window.innerHeight;
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      const drag = Math.pow(b.drag, dt);
      b.vx *= drag;
      b.vy = b.vy * drag + b.gravity * dt;
      b.p.x += b.vx * dt;
      b.p.y += b.vy * dt;
      b.p.rotation += b.vr * dt;
      if (b.flip) {
        b.p.scaleX = b.baseScale * Math.cos(b.p.y * b.flip * 0.1);
      }
      b.p.alpha = Math.max(0, b.p.alpha - b.fade * dt);
      if (b.p.alpha <= 0 || b.p.y > height + 40) {
        layer.removeParticle(b.p);
        this.bodies.splice(i, 1);
      }
    }
    if (!this.bodies.length && !this.tweens) {
      app.render();
      app.ticker.stop();
    }
  }

  private point(target: FxTarget): { x: number; y: number } | null {
    if (!target) {
      return null;
    }
    if (target instanceof Element) {
      const r = target.getBoundingClientRect();
      if (!r.width && !r.height) {
        return null;
      }
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return target;
  }
}
