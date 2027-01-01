/**
 * DOM modal window of the in-game shop «Игривый сёрфер».
 *
 * Renders one colorful card per showcase item: hat art, witty description,
 * price, ownership status («Не куплен» / «Куплен» / «Подарен»), availability
 * mark, acquisition date/time and the status button
 * [Купить] / [Куплено] / [Не хватает]. Only «Купить» is clickable.
 */

import { getLang, t } from './i18n';
import { drawHatIcon } from './skinMenu';
import { createBerriesShopCard } from '../minigames/berries3d/shopCard';
import { Skin } from './skins';
import {
  SHOP_CATALOG,
  ShopEntrySource,
  ShopItemDef,
  ShopState,
  buyShopItem,
  formatAcquiredAt,
  isItemOwned,
  itemOwnership,
  itemStatus,
  loadShopState,
  shopButtonState,
} from './shop';

export interface ShopModalHandlers {
  onOpen?: (source: ShopEntrySource) => void;
  onClose?: (source: ShopEntrySource) => void;
  onPurchase?: (skin: Skin) => void;
  /** Enter the «Ягодки-3D» mini-game from its promo card. */
  onOpenMinigame?: () => void;
}

export interface ShopModal {
  isOpen(): boolean;
  source(): ShopEntrySource | null;
  open(source: ShopEntrySource): void;
  close(): void;
  render(): void;
  /** Re-read the shared wallet/ownership and rebuild the cards. */
  refresh(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createShopModal(
  doc: Document,
  handlers: ShopModalHandlers = {},
): ShopModal {
  const modal = doc.getElementById('shopModal');
  const backdrop = doc.getElementById('shopBackdrop');
  const cardsEl = doc.getElementById('shopCards');
  const walletEl = doc.getElementById('shopWalletValue');
  const closeBtn = doc.getElementById('shopClose') as HTMLButtonElement | null;
  const backBtn = doc.getElementById('shopBack') as HTMLButtonElement | null;

  let state: ShopState = loadShopState();
  let open = false;
  let entrySource: ShopEntrySource | null = null;

  function buildCard(def: ShopItemDef): HTMLElement {
    const owned = isItemOwned(state, def.skin);
    const status = itemStatus(state, def.skin);
    const ownership = itemOwnership(state, def.skin);

    const card = el(doc, 'article', 'shop-card');
    card.dataset.skin = def.skin;
    card.style.setProperty('--card-accent', def.accent);
    card.style.setProperty('--card-accent2', def.accent2);
    if (!owned) card.classList.add('shop-card-locked');
    if (status === 'gifted') card.classList.add('shop-card-gifted');

    const top = el(doc, 'div', 'shop-card-top');

    const artWrap = el(doc, 'div', 'shop-card-art-wrap');
    const art = el(doc, 'canvas', 'shop-card-art');
    art.width = 76;
    art.height = 76;
    const artCtx = art.getContext('2d');
    if (artCtx) {
      drawHatIcon(artCtx, def.skin, 38, 40, 54);
    }
    artWrap.appendChild(art);
    artWrap.appendChild(el(doc, 'span', 'shop-card-emoji', def.icon));
    top.appendChild(artWrap);

    const head = el(doc, 'div', 'shop-card-head');
    head.appendChild(el(doc, 'h3', 'shop-card-name', t(def.nameKey)));
    top.appendChild(head);
    card.appendChild(top);

    const chips = el(doc, 'div', 'shop-card-chips');
    chips.appendChild(
      el(doc, 'span', `shop-chip shop-chip--status shop-chip--${status}`, t(`shop.status.${status}`)),
    );
    chips.appendChild(
      el(
        doc,
        'span',
        `shop-chip shop-chip--avail ${owned ? 'is-available' : 'is-locked'}`,
        t(owned ? 'shop.available' : 'shop.unavailable'),
      ),
    );
    card.appendChild(chips);

    card.appendChild(el(doc, 'p', 'shop-card-desc', t(def.descKey)));

    const meta = el(doc, 'div', 'shop-card-meta');
    meta.appendChild(
      el(
        doc,
        'div',
        'shop-card-price',
        def.skin === 'classic' ? t('shop.priceGift') : t('shop.price', { price: def.price }),
      ),
    );
    meta.appendChild(
      el(
        doc,
        'div',
        'shop-card-date',
        ownership
          ? t('shop.acquired', {
              date: formatAcquiredAt(ownership.acquiredAt, getLang()),
            })
          : t('shop.notAcquired'),
      ),
    );
    card.appendChild(meta);

    const btnState = shopButtonState(state, def.skin);
    const btn = el(doc, 'button', `shop-buy-btn shop-buy-btn--${btnState.kind}`, btnState.label);
    btn.type = 'button';
    btn.dataset.skin = def.skin;
    btn.disabled = !btnState.enabled;
    card.appendChild(btn);

    return card;
  }

  function render(): void {
    if (walletEl) {
      walletEl.textContent = t('shop.walletValue', { coins: state.wallet });
    }
    if (!cardsEl) return;
    cardsEl.innerHTML = '';
    for (const def of SHOP_CATALOG) {
      cardsEl.appendChild(buildCard(def));
    }
    cardsEl.appendChild(
      createBerriesShopCard(doc, {
        onOpen: () => handlers.onOpenMinigame?.(),
      }),
    );
  }

  function openModal(source: ShopEntrySource): void {
    state = loadShopState();
    entrySource = source;
    open = true;
    render();
    modal?.classList.add('open');
    backdrop?.classList.add('open');
    modal?.setAttribute('aria-hidden', 'false');
    handlers.onOpen?.(source);
  }

  function closeModal(): void {
    if (!open) return;
    const source = entrySource ?? 'hud';
    open = false;
    entrySource = null;
    modal?.classList.remove('open');
    backdrop?.classList.remove('open');
    modal?.setAttribute('aria-hidden', 'true');
    handlers.onClose?.(source);
  }

  cardsEl?.addEventListener('click', (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    const btn = target?.closest?.('button[data-skin]') as HTMLButtonElement | null;
    if (!btn || btn.disabled) return;
    const skin = btn.dataset.skin as Skin;
    const result = buyShopItem(state, skin, new Date());
    if (!result.ok) {
      render();
      return;
    }
    state = result.state;
    render();
    handlers.onPurchase?.(skin);
  });
  closeBtn?.addEventListener('click', closeModal);
  backBtn?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', closeModal);

  function refresh(): void {
    state = loadShopState();
    render();
  }

  return {
    isOpen: () => open,
    source: () => entrySource,
    open: openModal,
    close: closeModal,
    render,
    refresh,
  };
}
