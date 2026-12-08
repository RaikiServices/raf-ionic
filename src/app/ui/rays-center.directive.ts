import { AfterViewInit, Directive, ElementRef, OnDestroy, inject } from '@angular/core';

/**
 * Rayons de lumiere qui tournent derriere un ecran de fin (`.rays`, enfant direct de
 * l'hote) : leur centre est toujours place derriere la carte marquee
 * `data-rays-center`, pour qu'il reste cache. Sans carte marquee, les rayons sont
 * masques. Recalcule a chaque changement du contenu (etapes de fin de partie,
 * contenu charge apres coup, rotation de l'ecran).
 *
 * Positions lues par offsetTop/offsetLeft : elles ignorent les transformations des
 * animations d'entree (la carte qui grossit), donc le centre vise la place finale.
 */
@Directive({ selector: '[rafRaysCenter]' })
export class RaysCenterDirective implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private resize: ResizeObserver | null = null;
  private mutations: MutationObserver | null = null;
  private frame = 0;

  ngAfterViewInit(): void {
    const root = this.host.nativeElement;
    if (typeof ResizeObserver !== 'undefined') {
      this.resize = new ResizeObserver(() => this.schedule());
      this.resize.observe(root);
    }
    this.mutations = new MutationObserver(() => this.schedule());
    this.mutations.observe(root, { childList: true, subtree: true });
    this.schedule();
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.resize?.disconnect();
    this.mutations?.disconnect();
  }

  private schedule(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.place());
  }

  private place(): void {
    const root = this.host.nativeElement;
    const rays = root.querySelector<HTMLElement>(':scope > .rays');
    if (!rays) {
      return;
    }
    const target = root.querySelector<HTMLElement>('[data-rays-center]');
    const center = target ? offsetCenter(target, root) : null;
    if (!center) {
      rays.classList.remove('placed');
      rays.style.visibility = 'hidden';
      return;
    }
    rays.style.left = `${center.x - rays.offsetWidth / 2}px`;
    rays.style.top = `${center.y - rays.offsetHeight / 2}px`;
    rays.style.visibility = '';
    // Premier placement sans glissement ; ensuite les rayons glissent d'une carte a l'autre.
    if (!rays.classList.contains('placed')) {
      requestAnimationFrame(() => rays.classList.add('placed'));
    }
  }
}

/** Centre de l'element dans le repere de `root` (chaine des offsetParent). */
function offsetCenter(el: HTMLElement, root: HTMLElement): { x: number; y: number } | null {
  let x = el.offsetWidth / 2;
  let y = el.offsetHeight / 2;
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return node === root && el.offsetWidth > 0 ? { x, y } : null;
}
