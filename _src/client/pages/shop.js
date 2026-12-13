// The gear shop's kit list. Items are added to a cart kept only in this browser (client/lib/store.js);
// "Review and send" turns it into one request for a quote, the same channel-aware send the planner
// uses (client/lib/backend.js). Nothing here takes payment, holds stock, or promises availability.

import { $, $$, h, on } from '../lib/dom.js';
import * as store from '../lib/store.js';
import { toast, copyText } from '../lib/ui.js';
import { requestChannel, submitGearOrder } from '../lib/backend.js';

const items = $$('.shop-item[data-shop-item]');
if (items.length) init();

function init() {
  const bar = $('[data-shop-bar]');
  const countOut = $('[data-shop-count]');
  let cart = store.get('shop-cart', {}); // id -> { id, name, price, mode, qty }
  let dialog = null;
  let dialogList = null;

  const byId = (id) => items.find((el) => el.dataset.shopItem === id);

  function paintItem(el) {
    const entry = cart[el.dataset.shopItem];
    const stepper = $('[data-shop-stepper]', el);
    const addBtn = $('[data-shop-add]', el);
    const out = $('[data-shop-qty]', el);
    el.classList.toggle('is-added', !!entry);
    stepper.hidden = !entry;
    addBtn.hidden = !!entry;
    if (entry) out.textContent = String(entry.qty);
  }

  function paintBar() {
    const n = Object.keys(cart).length;
    if (bar) bar.hidden = n === 0;
    if (countOut) countOut.textContent = n === 1 ? '1 item in your kit list' : `${n} items in your kit list`;
  }

  function paintDialogList() {
    if (!dialogList) return;
    dialogList.replaceChildren(
      ...Object.values(cart).map((it) =>
        h(
          'li',
          {},
          h('div', { class: 'shop-list-name' }, h('strong', {}, it.name), h('span', {}, it.price)),
          h(
            'div',
            { class: 'stepper' },
            h('button', { type: 'button', class: 'stepper-btn', 'aria-label': `One fewer ${it.name}`, onclick: () => setQty(it.id, it.qty - 1) }, '−'),
            h('output', {}, String(it.qty)),
            h('button', { type: 'button', class: 'stepper-btn', 'aria-label': `One more ${it.name}`, onclick: () => setQty(it.id, it.qty + 1) }, '+'),
          ),
          h('button', { type: 'button', class: 'shop-list-remove', 'aria-label': `Remove ${it.name}`, onclick: () => setQty(it.id, 0) }, '✕'),
        ),
      ),
    );
  }

  function setQty(id, qty, meta) {
    if (qty <= 0) delete cart[id];
    else cart[id] = { ...(meta || cart[id]), id, qty };
    store.set('shop-cart', cart);
    const el = byId(id);
    if (el) paintItem(el);
    paintBar();
    paintDialogList();
  }

  items.forEach(paintItem);
  paintBar();

  on(document, 'click', '[data-shop-add]', (e, btn) => {
    const el = btn.closest('.shop-item');
    setQty(el.dataset.shopItem, 1, { name: el.dataset.shopName, price: el.dataset.shopPrice, mode: el.dataset.shopMode });
    toast(`Added: ${el.dataset.shopName}`);
  });
  on(document, 'click', '[data-shop-step]', (e, btn) => {
    const el = btn.closest('.shop-item');
    const id = el.dataset.shopItem;
    const current = cart[id]?.qty || 0;
    setQty(id, current + Number(btn.dataset.shopStep), { name: el.dataset.shopName, price: el.dataset.shopPrice, mode: el.dataset.shopMode });
  });
  on(document, 'click', '[data-shop-review]', () => {
    if (!dialog) buildDialog();
    paintDialogList();
    dialog.showModal();
  });

  function buildDialog() {
    const channel = requestChannel();
    const saved = store.get('shop-contact', {});
    const status = h('p', { class: 'shop-status', role: 'status', 'aria-live': 'polite', hidden: true });
    dialogList = h('ul', { class: 'shop-list' });

    const field = (id, label, attrs = {}) =>
      h('div', { class: 'field' }, h('label', { for: `shop-${id}` }, label), h('input', { class: 'input', id: `shop-${id}`, name: id, value: saved[id] || '', ...attrs }));

    const submitLabel = channel.kind === 'whatsapp' ? 'Send on WhatsApp' : channel.kind === 'email' ? 'Send by email' : 'Send my kit list';
    const submitBtn = h('button', { type: 'submit', class: 'btn' }, submitLabel);
    const form = h(
      'form',
      { class: 'form-grid', novalidate: true, hidden: !channel.kind || null },
      field('name', 'Your name', { autocomplete: 'name', required: true }),
      field('email', 'Email address', { type: 'email', autocomplete: 'email' }),
      field('whatsapp', 'WhatsApp or phone', { type: 'tel', autocomplete: 'tel' }),
      h('div', { class: 'field span-all' }, h('label', { for: 'shop-message' }, 'Anything we should know?'), h('textarea', { class: 'textarea', id: 'shop-message', name: 'message', rows: '3' })),
      h('label', { class: 'check span-all' }, h('input', { type: 'checkbox', name: 'consent', required: true }), h('span', {}, 'TrekkSewa may use these details to reply to me about this kit list.')),
      h('div', { class: 'span-all' }, status, submitBtn),
    );

    const listText = () => Object.values(cart).map((it) => `${it.name} x${it.qty} (${it.price})`).join('\n');
    const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close' }, '×');

    dialog = h(
      'dialog',
      { class: 'shop-dialog', 'aria-labelledby': 'shop-dialog-h' },
      h('div', { class: 'shop-dialog-head' }, h('h2', { id: 'shop-dialog-h' }, 'Your kit list'), closeBtn),
      dialogList,
      !channel.kind ? h('p', { class: 'small muted' }, 'TrekkSewa is not taking kit-list requests yet. Copy the list below and send it to us by WhatsApp or email instead — the contact details are on the help page.') : null,
      !channel.kind ? h('button', { type: 'button', class: 'btn btn-secondary' }, 'Copy the kit list') : null,
      form,
    );
    closeBtn.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
    const copyBtn = $('.btn-secondary', dialog);
    copyBtn?.addEventListener('click', async () => toast((await copyText(listText())) ? 'Kit list copied.' : 'Could not copy. Write it down instead.'));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!Object.keys(cart).length) return;
      const data = new FormData(form);
      const name = String(data.get('name') || '').trim();
      const email = String(data.get('email') || '').trim();
      const whatsapp = String(data.get('whatsapp') || '').trim();
      if (!name || (!email && !whatsapp) || !data.get('consent')) {
        status.hidden = false;
        status.className = 'shop-status is-error';
        status.textContent = 'Please give your name, an email or WhatsApp number, and tick the consent box.';
        return;
      }
      store.set('shop-contact', { name, email, whatsapp });
      submitBtn.disabled = true;
      status.hidden = false;
      status.className = 'shop-status';
      status.textContent = 'Sending…';
      const res = await submitGearOrder({ name, email, whatsapp, message: String(data.get('message') || '').trim().slice(0, 2000), items: Object.values(cart) });
      submitBtn.disabled = false;
      if (res.ok) {
        status.className = 'shop-status is-ok';
        status.textContent = res.via === 'database' ? 'Sent. We will reply with prices soon.' : 'Opened for you — press send there to finish.';
        cart = {};
        store.remove('shop-cart');
        items.forEach(paintItem);
        paintBar();
        paintDialogList();
        setTimeout(() => dialog.close(), 1600);
      } else {
        status.className = 'shop-status is-error';
        status.textContent = res.message || 'Something went wrong. Please try again.';
      }
    });

    document.body.append(dialog);
  }
}
