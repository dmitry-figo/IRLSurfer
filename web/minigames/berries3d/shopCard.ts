/**
 * Shop announcement card «Как ещё поднять монеты» for «Ягодки-3D».
 * The shop only mounts the returned element and wires `onOpen`, so the
 * mini-game stays self-contained in this folder.
 */

import { getLang } from '../../src/i18n';
import { berriesTexts } from './logic';
import { CHERRIES_SVG } from './markup';
import { ensureBerries3DStyles } from './styles';

export interface BerriesShopCardOptions {
  onOpen: () => void;
}

export function createBerriesShopCard(
  doc: Document,
  options: BerriesShopCardOptions,
): HTMLElement {
  ensureBerries3DStyles(doc);
  const texts = berriesTexts(getLang() === 'en' ? 'en' : 'ru');

  const card = doc.createElement('article');
  card.className = 'shop-card b3d-shop-card';
  card.dataset.minigame = 'berries3d';

  const top = doc.createElement('div');
  top.className = 'shop-card-top';

  const artWrap = doc.createElement('div');
  artWrap.className = 'shop-card-art-wrap';
  artWrap.style.fontSize = '54px';
  artWrap.style.display = 'flex';
  artWrap.style.alignItems = 'center';
  artWrap.style.justifyContent = 'center';
  artWrap.innerHTML = CHERRIES_SVG;
  const icon = artWrap.querySelector('svg');
  if (icon) {
    icon.setAttribute('width', '64');
    icon.setAttribute('height', '64');
  }

  const head = doc.createElement('div');
  head.className = 'shop-card-head';
  const name = doc.createElement('h3');
  name.className = 'shop-card-name b3d-shop-card-title';
  name.textContent = texts.shopCardTitle;
  head.appendChild(name);

  top.appendChild(artWrap);
  top.appendChild(head);
  card.appendChild(top);

  const chips = doc.createElement('div');
  chips.className = 'shop-card-chips';
  const chip = doc.createElement('span');
  chip.className = 'b3d-shop-chip';
  chip.textContent = texts.shopCardBadge;
  chips.appendChild(chip);
  card.appendChild(chips);

  const desc = doc.createElement('p');
  desc.className = 'shop-card-desc';
  desc.textContent = texts.shopCardDesc;
  card.appendChild(desc);

  const btn = doc.createElement('button');
  btn.id = 'berries3dShopEntry';
  btn.type = 'button';
  btn.className = 'b3d-shop-btn';
  btn.textContent = texts.shopCardBtn;
  btn.title = texts.shopCardBtnTitle;
  btn.setAttribute('aria-label', `${texts.shopCardBtn}: ${texts.shopCardBtnTitle}`);
  btn.addEventListener('click', () => options.onOpen());
  card.appendChild(btn);

  return card;
}
