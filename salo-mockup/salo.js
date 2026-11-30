const stage = document.querySelector('#stage');
const params = new URLSearchParams(location.search);
const screens = [
  ['home', 'Home'],
  ['trip', 'Trip fund'],
  ['pay', 'Pay your share'],
  ['ready', 'Ready to book'],
  ['meals', 'Meal split'],
  ['bills', 'Everyday bills'],
];
const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
});

const trip = { target: 12000, confirmed: 10000, share: 2000, recipient: 'Ana Reyes' };
const members = [
  { name: 'Mika Santos', initials: 'MS', self: true },
  { name: 'Ana Reyes', initials: 'AR', host: true },
  { name: 'Jules Cruz', initials: 'JC' },
  { name: 'Nico Lim', initials: 'NL' },
  { name: 'Bea Flores', initials: 'BF' },
  { name: 'Carlo Tan', initials: 'CT' },
];
const dishes = [
  { name: 'Sizzling sisig', total: 640, split: 2 },
  { name: 'Chicken inasal', total: 580, split: 2 },
  { name: 'Garlic rice', total: 360, split: 4 },
  { name: 'Iced tea', total: 260, split: 4 },
];
const bills = [
  { name: 'Dorm rent', icon: 'key', date: 'Dec 5', share: 2000, total: 8000 },
  { name: 'Electricity', icon: 'bolt', date: 'Dec 10', share: 360, total: 1440 },
  { name: 'Wi-Fi', icon: 'wifi', date: 'Dec 15', share: 120, total: 480 },
];

let view = params.get('view') === 'flow' || matchMedia('(max-width: 640px)').matches
  ? 'flow' : 'board';
let current = screens.some(([id]) => id === params.get('screen')) ? params.get('screen') : 'home';
let toastTimer;
let state = initialState();

function initialState() {
  return {
    payment: 'unpaid',
    wallet: 'GCash',
    mealMode: 'equal',
    selectedDishes: new Set([1, 2, 3]),
    activeBill: 0,
    allMembers: false,
    animateFunding: false,
  };
}

function icon(name, size = 19) {
  return `<span class="icon" aria-hidden="true"><svg width="${size}" height="${size}" viewBox="0 0 24 24" focusable="false">${window.saloIcons[name] || ''}</svg></span>`;
}

function paintStaticIcons() {
  document.querySelectorAll('[data-icon]').forEach((node) => {
    node.outerHTML = icon(node.dataset.icon, 15);
  });
}

function brand() {
  return `<span class="wordmark"><span class="brand-mark" aria-hidden="true"><i></i><i></i></span>salo</span>`;
}

function action(label, type, data, glyph = 'right') {
  return `<button type="button" class="action ${type}" ${data}>${label}${icon(glyph, 17)}</button>`;
}

function iconButton(label, glyph, data) {
  return `<button type="button" class="icon-button" aria-label="${label}" ${data}>${icon(glyph, 18)}</button>`;
}

function topBar(id) {
  if (id === 'home') {
    return `<div class="phone-top">${brand()}<span class="avatar profile" aria-label="Mika Santos">MS</span></div>`;
  }
  const titles = { trip: 'Trip fund', pay: 'Settle up', ready: 'Trip fund', meals: 'Meals', bills: 'Bills' };
  const parent = id === 'pay' || id === 'ready' ? 'trip' : 'home';
  return `<div class="phone-top">
    ${iconButton('Back', 'back', `data-go="${parent}"`)}
    <span class="top-title">${titles[id]}</span>
    ${id === 'trip' ? iconButton('Preview member link', 'share', 'data-go="pay"') : '<span class="top-spacer"></span>'}
  </div>`;
}

function tabs(id) {
  return `<nav class="app-tabs" aria-label="Salo app navigation">
    ${[['home','Home','home'],['trip','Trips','suitcase'],['meals','Meals','meal'],['bills','Bills','bill']]
      .map(([target, label, glyph]) => `<button type="button" data-go="${target}" ${id === target ? 'aria-current="page"' : ''}>${icon(id === target ? glyph + '-active' : glyph, 19)}${label}</button>`).join('')}
  </nav>`;
}

function footer(markup) {
  return `<div class="action-footer">${markup}</div>`;
}

function fundProgress(total, animate = false) {
  const percent = Math.round(total / trip.target * 100);
  const remaining = trip.target - total;
  return `<div class="meter${animate ? ' fill-motion' : ''}" role="progressbar" aria-label="Trip funding" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div>
    <div class="meter-label"><strong>${remaining > 0 ? money.format(remaining) + ' still needed' : 'Fully funded'}</strong><span class="muted">${percent}% funded</span></div>`;
}

function listItem({ target, glyph, title, description, amount, tint = false, attributes }) {
  return `<button type="button" class="list-button" ${attributes || `data-go="${target}"`}>
    <span class="list-icon${tint ? ' tint' : ''}">${icon(glyph, 18)}</span>
    <span class="list-copy"><b>${title}</b><small>${description}</small></span>
    ${amount ? `<span class="list-amount">${amount}</span>` : ''}
    <span class="edge-icon">${icon('right', 14)}</span>
  </button>`;
}

function home() {
  const paid = state.payment === 'confirmed';
  const waiting = state.payment === 'reported';
  const tripText = paid ? 'Ready to book' : waiting ? 'Payment reported' : '5 of 6 shares confirmed';
  return {
    body: `<h2 class="screen-title home-title" tabindex="-1">Hey, Mika.</h2>
      <p class="screen-sub">Here’s what’s coming up.</p>
      <section class="next-up" aria-label="Next payment">
        <div class="next-up-top"><span class="label">${paid ? 'Trip fund' : 'Your trip share'}</span><span class="due">${icon(paid ? 'check' : 'calendar', 13)}${paid ? 'Fully funded' : 'Due Dec 4'}</span></div>
        <div class="amount large">${money.format(paid ? trip.target : trip.share)}</div>
        <div class="next-up-bottom"><p><b>La Union weekend</b><br>${paid ? 'Ready to book' : waiting ? 'Awaiting confirmation' : 'Villa booking'}</p>${iconButton('Open La Union trip', 'arrow', 'data-go="trip"')}</div>
      </section>
      <div class="section-row"><h3 class="section-title">Your groups</h3><small>3 active</small></div>
      <div class="group-list">
        ${listItem({ target: 'trip', glyph: 'suitcase', title: 'La Union weekend', description: tripText, tint: true })}
        ${listItem({ target: 'meals', glyph: 'meal', title: 'Saturday kainan', description: 'Dinner · 4 people', amount: money.format(mealShare()) })}
        ${listItem({ target: 'bills', glyph: 'bill', title: 'Dorm 4B', description: '3 December bills', amount: money.format(2480) })}
      </div>`,
    bottom: tabs('home'),
  };
}

function tripFund() {
  const ready = state.payment === 'confirmed';
  const funding = trip.confirmed + (ready ? trip.share : 0);
  const people = state.allMembers ? members : members.slice(0, 3);
  const markup = people.map((person, index) => {
    const status = person.self
      ? { unpaid: ['Unpaid', 'wait'], reported: ['Sent', 'wait'], confirmed: ['Confirmed', 'good'] }[state.payment]
      : ['Confirmed', 'good'];
    return `<div class="person">
      <span class="avatar ${index === 1 ? 'ink' : index === 2 ? 'paper' : ''}">${person.initials}</span>
      <span class="person-name">${person.name}${person.self ? '<small>You</small>' : person.host ? '<small>Organizer</small>' : ''}</span>
      <span class="status ${status[1]}">${status[0]}</span><span class="list-amount">${money.format(trip.share)}</span>
    </div>`;
  }).join('');
  return {
    body: `<div class="trip-title-block"><div><h2 class="screen-title" tabindex="-1">La Union<br>weekend</h2><p class="screen-sub">Villa booking</p></div><span class="trip-stamp">${icon('suitcase', 25)}</span></div>
      <div class="trip-meta"><span>${icon('calendar', 13)}Due Dec 4</span><span>${icon('users', 13)}6 friends</span></div>
      <section class="fund panel" aria-label="Villa funding">
        <div class="fund-top"><span class="amount-label">Confirmed contributions</span><span class="status ${ready ? 'good' : ''}">${ready ? 'Ready to book' : 'Collecting'}</span></div>
        <div class="amount large">${money.format(funding)}</div><div class="fund-target">of ${money.format(trip.target)} to book</div>
        ${fundProgress(funding, ready && state.animateFunding)}
      </section>
      <div class="section-row"><h3 class="section-title">Barkada</h3><small>${ready ? 6 : 5} of 6 confirmed</small></div>
      <div class="trip-members">${markup}</div>
      <button class="more-members" type="button" data-action="members" aria-expanded="${state.allMembers}">${state.allMembers ? 'Show fewer people' : 'Show all 6 people'}</button>`,
    bottom: footer(ready
      ? action('View confirmation', 'primary', 'data-go="ready"', 'check')
      : action(state.payment === 'reported' ? 'View payment status' : 'Pay my share', 'primary', 'data-go="pay"', state.payment === 'reported' ? 'clock' : 'right')),
  };
}

function demoQr() {
  let blocks = '';
  for (let y = 0; y < 23; y++) {
    for (let x = 0; x < 23; x++) {
      const finder = (x < 8 && y < 8) || (x > 14 && y < 8) || (x < 8 && y > 14);
      if (!finder && (x * 17 + y * 13 + x * y * 7) % (state.wallet === 'Maya' ? 13 : 11) < 5) {
        blocks += `<rect x="${x + 2}" y="${y + 2}" width="1" height="1"/>`;
      }
    }
  }
  return `<svg class="qr-code" viewBox="0 0 27 27" aria-hidden="true" shape-rendering="crispEdges" fill="currentColor">
    <path d="M2 2h7v7H2zM18 2h7v7h-7zM2 18h7v7H2z M3 3v5h5V3z M19 3v5h5V3z M3 19v5h5v-5z" fill-rule="evenodd"/>
    <path d="M4 4h3v3H4zM20 4h3v3h-3zM4 20h3v3H4z"/>${blocks}</svg>`;
}

function pay() {
  if (state.payment === 'reported') {
    return {
      body: `<h2 class="screen-title pay-title" tabindex="-1">Payment sent</h2><p class="screen-sub">La Union weekend · Villa booking</p>
      <div class="pay-amount"><span class="amount-label">Reported amount</span><div class="amount large">${money.format(trip.share)}</div></div>
      <div class="panel pending-card">${icon('clock', 30)}<h3 class="section-title">Awaiting confirmation</h3><p class="screen-sub">${trip.recipient} will confirm when the payment arrives in ${state.wallet}.</p></div>`,
      bottom: footer(action('Back to trip fund', 'secondary', 'data-go="trip"')),
    };
  }
  return {
    body: `<h2 class="screen-title pay-title" tabindex="-1">Pay your share</h2><p class="screen-sub">La Union weekend · Villa booking</p>
      <div class="pay-amount"><span class="amount-label">Amount to send</span><div class="amount large">${money.format(trip.share)}</div></div>
      <div class="wallet-picker" role="group" aria-label="Payment wallet">${['GCash', 'Maya'].map((wallet) =>
        `<button type="button" data-wallet="${wallet}" aria-pressed="${state.wallet === wallet}">${wallet}</button>`).join('')}</div>
      <div class="panel qr-panel">${demoQr()}<span class="qr-label">Sample QR</span><span class="pay-recipient">${trip.recipient} · ${state.wallet}</span></div>
      <div class="inline-actions"><button type="button" data-action="preview-qr">${icon('qr', 14)}Save QR</button><button type="button" data-action="copy">${icon('copy', 14)}Copy amount</button></div>
      <p class="pay-hint">Send in your wallet, then return here to report the payment.</p>`,
    bottom: footer(action(state.payment === 'confirmed' ? 'View confirmation' : 'I sent it', 'primary',
      state.payment === 'confirmed' ? 'data-go="ready"' : 'data-action="report"')),
  };
}

function ready() {
  return {
    bodyClass: 'success-body',
    body: `<div class="success-stamp">${icon('check', 44)}</div>
      <h2 class="screen-title success-title" tabindex="-1">Ready to<br>book.</h2><p class="screen-sub">All six shares for the villa are confirmed.</p>
      <div class="panel success-receipt"><span class="amount-label">Your payment</span><div class="amount medium">${money.format(trip.share)}</div><div class="receipt-line"><span>${trip.recipient} · ${state.wallet}</span><strong>Confirmed</strong></div></div>
      <div class="ready-line"><span>${icon('suitcase', 15)}Trip fund</span><strong>${money.format(trip.target)} received</strong></div>`,
    bottom: footer(action('View trip fund', 'primary', view === 'board' || state.payment !== 'confirmed'
      ? 'data-action="open-ready-trip"' : 'data-go="trip"')),
  };
}

function mealShare() {
  return state.mealMode === 'equal' ? 460 : dishes.reduce((sum, dish, index) => (
    state.selectedDishes.has(index) ? sum + dish.total / dish.split : sum
  ), 0);
}

function meals() {
  const byItem = state.mealMode === 'item';
  const rows = dishes.map((dish, index) => {
    if (!byItem) return `<div class="meal-row"><span>${dish.name}</span><strong class="list-amount">${money.format(dish.total)}</strong></div>`;
    const selected = state.selectedDishes.has(index);
    return `<div class="meal-row"><button type="button" data-dish="${index}" aria-pressed="${selected}"><span class="entry"><span class="box">${selected ? icon('check', 12) : ''}</span><span>${dish.name}</span></span><strong class="list-amount">${money.format(dish.total / dish.split)}</strong></button></div>`;
  }).join('');
  return {
    body: `<h2 class="screen-title pay-title" tabindex="-1">Saturday<br>kainan</h2><p class="screen-sub">Dinner · 4 people · Paid by Jules</p>
      <div class="meal-split panel"><div><span class="amount-label">Your share</span><div class="amount large" aria-live="polite">${money.format(mealShare())}</div></div><div class="meal-total"><span class="amount-label muted">Full bill</span><strong>${money.format(1840)}</strong></div></div>
      <div class="segments" role="group" aria-label="How to split the meal"><button type="button" data-meal="equal" aria-pressed="${!byItem}">Split equally</button><button type="button" data-meal="item" aria-pressed="${byItem}">By item</button></div>
      <div class="section-row"><h3 class="section-title">${byItem ? 'Claim your items' : 'On the table'}</h3>${icon('receipt', 18)}</div>
      <div class="meal-list">${rows}</div><p class="meal-caption">${byItem ? 'Amounts show your share of each item.' : 'The total is divided equally among 4 people.'}</p>`,
    bottom: tabs('meals'),
  };
}

function sharedBills() {
  const rows = bills.map((bill, index) => {
    const expanded = state.activeBill === index;
    return `${listItem({
      glyph: bill.icon,
      title: bill.name,
      description: `Due ${bill.date}`,
      amount: money.format(bill.share),
      tint: expanded,
      attributes: `data-bill="${index}" aria-expanded="${expanded}"`,
    })}${expanded ? `<div class="bill-detail"><strong>${money.format(bill.share)} per person</strong> · ${money.format(bill.total)} total<br>Split equally among 4 roommates</div>` : ''}`;
  }).join('');
  return {
    body: `<h2 class="screen-title pay-title" tabindex="-1">Dorm 4B</h2><p class="screen-sub">December bills · 4 roommates</p>
      <div class="bill-total panel"><div><span class="amount-label">Your bills this month</span><div class="amount large">${money.format(2480)}</div></div><span class="list-icon">${icon('bill', 22)}</span></div>
      <div class="section-row"><h3 class="section-title">Due this month</h3><small>3 bills</small></div>
      <div class="group-list">${rows}</div>`,
    bottom: tabs('bills'),
  };
}

const renderers = { home, trip: tripFund, pay, ready, meals, bills: sharedBills };

function phone(id) {
  const { body, bodyClass = '', bottom } = renderers[id]();
  return `<div class="phone">
    <div class="status-bar" aria-hidden="true"><span>9:41</span><span class="signals"><span class="signal"><i></i><i></i><i></i><i></i></span>${icon('wifi', 12)}<span class="battery"><i></i></span></span></div>
    ${topBar(id)}
    <div class="screen-body ${bodyClass}" tabindex="0" aria-label="${screens.find(([key]) => key === id)[1]} screen content">${body}</div>
    ${bottom}<div class="home-indicator" aria-hidden="true"></div>
  </div>`;
}

function render() {
  for (const button of document.querySelectorAll('[data-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  }
  document.querySelector('[data-action="reset"]').hidden = view === 'board';

  if (view === 'board') {
    stage.innerHTML = `<div class="board">${screens.map(([id, label]) => `<section class="board-card" aria-label="${label}">
      <button type="button" class="board-label" data-go="${id}" aria-label="Open ${label}">${label}${icon('arrow', 15)}</button>${phone(id)}</section>`).join('')}</div>`;
    return;
  }

  const pending = state.payment === 'reported';
  const confirmationControl = `<p>Act as the organizer to confirm Mika’s payment.</p>${action('Confirm receipt', 'dark', 'data-action="confirm"', 'check')}`;
  stage.innerHTML = `<div class="flow${pending ? ' has-pending' : ''}"><aside class="flow-aside" aria-label="Prototype screens">
    <ul class="flow-menu">${screens.map(([id, label]) => `<li><button type="button" data-go="${id}" ${current === id ? 'aria-current="page"' : ''} ${id === 'ready' && state.payment !== 'confirmed' ? 'aria-label="Preview ready-to-book screen"' : ''}>${label}${icon('right', 15)}</button></li>`).join('')}</ul>
    ${pending ? `<div class="demo-controls desktop-controls">${confirmationControl}</div>` : ''}
  </aside><div class="flow-phone">${phone(current)}</div>
  ${pending ? `<div class="demo-controls mobile-controls">${confirmationControl}</div>` : ''}</div>`;
}

function navigate(screen, showConfirmed = false) {
  const fromBoard = view === 'board';
  view = 'flow';
  current = screen;
  if (showConfirmed) state.payment = 'confirmed';
  render();
  stage.querySelector('.screen-title').focus({ preventScroll: true });
  if (fromBoard || matchMedia('(max-width: 640px)').matches) window.scrollTo({ top: 0, behavior: 'instant' });
}

function refreshControl(control) {
  const fromBoard = view === 'board';
  if (fromBoard) {
    const cardIndex = [...stage.querySelectorAll('.board-card')].indexOf(control.closest('.board-card'));
    const screen = screens[cardIndex]?.[0];
    if (screen) {
      current = screen;
      view = 'flow';
    }
  }
  render();
  if (fromBoard) window.scrollTo({ top: 0, behavior: 'instant' });
  const attributes = ['data-wallet', 'data-meal', 'data-dish', 'data-bill', 'data-action'];
  const selector = attributes.find((attribute) => control.hasAttribute(attribute));
  if (selector) stage.querySelector(`[${selector}="${control.getAttribute(selector)}"]`)?.focus({ preventScroll: true });
}

function notify(message) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    document.body.append(toast);
  }
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.remove(), 2600);
}

document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { go, view: nextView, action: task, wallet, meal, dish, bill } = button.dataset;

  if (nextView) {
    if (nextView === 'flow') navigate(current);
    else {
      view = 'board';
      state = initialState();
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    return;
  }
  if (go) {
    if (go === 'ready' && state.payment !== 'confirmed') navigate(go, true);
    else navigate(go);
    return;
  }
  if (wallet) {
    state.wallet = wallet;
    refreshControl(button);
  } else if (meal) {
    state.mealMode = meal;
    refreshControl(button);
  } else if (dish !== undefined) {
    const choice = Number(dish);
    if (state.selectedDishes.has(choice)) state.selectedDishes.delete(choice);
    else state.selectedDishes.add(choice);
    refreshControl(button);
  } else if (bill !== undefined) {
    state.activeBill = state.activeBill === Number(bill) ? null : Number(bill);
    refreshControl(button);
  } else if (task === 'members') {
    state.allMembers = !state.allMembers;
    refreshControl(button);
  } else if (task === 'report') {
    state.payment = 'reported';
    navigate('pay');
  } else if (task === 'confirm') {
    if (state.payment !== 'reported') return;
    state.payment = 'confirmed';
    state.animateFunding = true;
    navigate('ready');
  } else if (task === 'open-ready-trip') {
    state.animateFunding = true;
    navigate('trip', true);
  } else if (task === 'preview-qr') {
    notify('This sample QR is for the mockup.');
  } else if (task === 'copy') {
    try {
      await navigator.clipboard.writeText(String(trip.share));
      notify('₱2,000 copied');
    } catch {
      notify('Amount to copy: ₱2,000');
    }
  } else if (task === 'reset') {
    state = initialState();
    navigate('home');
  }
});

paintStaticIcons();
render();
