import { writeFile } from 'node:fs/promises';

export async function cdp(url) {
  const socket = new WebSocket(url);
  const open = Promise.withResolvers();
  socket.addEventListener('open', () => open.resolve(), { once: true });
  socket.addEventListener('error', () => open.reject(new Error('Chromium socket failed')), { once: true });
  await open.promise;
  const requests = new Map();
  const events = [];
  let id = 0;
  socket.addEventListener('message', ({ data }) => {
    const reply = JSON.parse(data);
    if (reply.id) {
      const request = requests.get(reply.id);
      requests.delete(reply.id);
      if (reply.error) request.reject(new Error(JSON.stringify(reply.error)));
      else request.resolve(reply.result);
    } else {
      events.push(reply);
    }
  });
  return {
    events,
    close: () => socket.close(),
    send(method, params = {}, sessionId) {
      const request = Promise.withResolvers();
      requests.set(++id, request);
      socket.send(JSON.stringify({ method, id, params, sessionId }));
      return request.promise;
    },
  };
}

export async function browser(port = 9317) {
  const info = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
  return cdp(info.webSocketDebuggerUrl);
}

export async function create(client, width, height, port = 9317) {
  const { browserContextId } = await client.send('Target.createBrowserContext');
  const { targetId } = await client.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const page = await connect(targetId, port);
  await page.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: true,
    screenOrientation: { type: width > height ? 'landscapePrimary' : 'portraitPrimary', angle: width > height ? 90 : 0 },
  });
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + trace.toString() + ')()' });
  return { ...page, targetId, dispose: () => client.send('Target.disposeBrowserContext', { browserContextId }) };
}

function trace() {
  window.auditTrace = { spoken: [], contacts: [] };
  window.addEventListener('touchstart', event => {
    const target = event.target.closest('button,a,[role=button],[data-press]') ?? event.target;
    auditTrace.contacts.push({ id: target.id, text: target.innerText?.trim(), className: target.getAttribute('class') });
  }, { passive: true, capture: true });
  const speak = speechSynthesis.speak.bind(speechSynthesis);
  speechSynthesis.speak = utterance => {
    const record = { text: utterance.text, language: utterance.lang, events: [] };
    auditTrace.spoken.push(record);
    for (const event of ['start', 'end', 'error']) {
      utterance.addEventListener(event, data => record.events.push(data.error ?? event));
    }
    return speak(utterance);
  };
}

export async function connect(targetId, port = 9317) {
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const tab = tabs.find(item => item.id === targetId);
  if (!tab) throw new Error('Page missing: ' + targetId);
  const client = await cdp(tab.webSocketDebuggerUrl);
  await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map(method => client.send(method)));
  const evaluate = async expression => {
    const response = await client.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    return response.result.value;
  };
  const tap = async (x, y) => {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  return {
    ...client, evaluate, tap,
    async tapSelector(selector) {
      const point = await evaluate('(' + hitPoint.toString() + ')(' + JSON.stringify(selector) + ')');
      if (!point) throw new Error('No usable touch point for ' + selector);
      await tap(...point);
    },
    async shot(file) {
      const { data } = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      await writeFile(file, Buffer.from(data, 'base64'));
    },
    async snapshot() {
      return evaluate('(' + measure.toString() + ')()');
    },
  };
}

function hitPoint(selector) {
  const element = document.querySelector(selector);
  if (!element) return;
  const rect = element.getBoundingClientRect();
  for (const y of [0.5, 0.25, 0.75, 0.1, 0.9]) {
    for (const x of [0.5, 0.25, 0.75, 0.1, 0.9]) {
      const px = Math.round(rect.left + x * rect.width);
      const py = Math.round(rect.top + y * rect.height);
      if (element.contains(document.elementFromPoint(px, py))) return [px, py];
    }
  }
}

function measure() {
  const round = n => Math.round(n * 10) / 10;
  const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const intersect = (a, b) => ({
    left: Math.max(a.left, b.left), top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom),
  });
  const area = rect => Math.max(0, rect.right - rect.left) * Math.max(0, rect.bottom - rect.top);
  const bounds = rect => [rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top].map(round);
  function clip(element, rect, startsAtParent = false) {
    let result = intersect(rect, viewport);
    for (let parent = startsAtParent ? element.parentElement : element; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (style.visibility === 'hidden' || style.display === 'none' || style.contentVisibility === 'hidden' || style.clipPath === 'inset(50%)' || Number(style.opacity) === 0) return null;
      if (parent !== document.body && parent !== document.documentElement &&
          ['hidden', 'clip', 'auto', 'scroll'].some(mode => mode === style.overflowX || mode === style.overflowY)) {
        result = intersect(result, parent.getBoundingClientRect());
      }
    }
    return area(result) > 0 ? result : null;
  }
  const identify = element => ({
    id: element.id, action: element.getAttribute('data-action'), className: element.getAttribute('class') ?? '', tag: element.tagName.toLowerCase(),
  });
  const dialogue = [...document.querySelectorAll('dialog[open],[aria-modal="true"]')]
    .filter(element => clip(element, element.getBoundingClientRect())).at(-1);
  const gate = dialogue?.querySelector('.soccer-rotate:not([hidden]),.shell-countdown,.hoops-loading:not([hidden])');
  const scope = gate ?? dialogue ?? document.body;
  const words = [];
  const otherText = [];
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  const hebrew = /[\u05D0-\u05EA][\u0591-\u05BD\u05BF-\u05C2\u05C4\u05C5\u05C7\u05D0-\u05EA]*(?:['׳״"\u05BE-][\u05D0-\u05EA][\u0591-\u05BD\u05BF-\u05C2\u05C4\u05C5\u05C7\u05D0-\u05EA]*)*/gu;
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const element = node.parentElement;
    if (element.closest('script,style,noscript') || (element.closest('details:not([open])') && !element.closest('summary'))) continue;
    const matches = [...node.data.matchAll(hebrew)];
    if (!matches.length) {
      if (!/[\p{L}\p{N}]/u.test(node.data)) continue;
      range.selectNodeContents(node);
      if (clip(element, range.getBoundingClientRect())) {
        otherText.push({ text: node.data.trim(), font: parseFloat(getComputedStyle(element).fontSize), ...identify(element) });
      }
      continue;
    }
    let count = 0;
    let cut = 0;
    for (const match of matches) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rect = range.getBoundingClientRect();
      const visible = clip(element, rect);
      if (visible) {
        count++;
        if (area(visible) < area(rect) - 0.1) cut++;
      }
    }
    if (count) words.push({
      text: node.data.trim(), count, cut, font: parseFloat(getComputedStyle(element).fontSize), ...identify(element),
    });
  }
  for (const element of [scope, ...scope.querySelectorAll('.tennis-player-dot')]) {
    const style = getComputedStyle(element, '::after');
    if (style.display === 'none' || style.visibility === 'hidden' || !clip(element, element.getBoundingClientRect())) continue;
    const text = style.content.replace(/^"|"$/g, '');
    const count = [...text.matchAll(hebrew)].length;
    if (count) words.push({ text, count, cut: 0, font: parseFloat(style.fontSize), ...identify(element), pseudo: '::after' });
  }
  const elements = scope.querySelectorAll('button,a[href],input,select,textarea,[role=button],[onclick],[data-press],[data-control],[data-game-control],summary,[data-action],.soccer-stick-zone,.soccer-joystick,.alpine-runner-touch,canvas');
  const targets = [];
  for (const element of elements) {
    const rect = element.getBoundingClientRect();
    const visible = clip(element, rect, true);
    if (!visible || (element.closest('details:not([open])') && !element.closest('summary'))) continue;
    const style = getComputedStyle(element);
    const label = (element.getAttribute('aria-label') || element.innerText || element.getAttribute('title') || '').trim();
    const hit = [0.1, 0.5, 0.9].some(y => [0.1, 0.5, 0.9].some(x => {
      const node = document.elementFromPoint(visible.left + x * (visible.right - visible.left), visible.top + y * (visible.bottom - visible.top));
      return element.contains(node);
    }));
    targets.push({
      label, ...identify(element), rect: bounds(rect), visible: bounds(visible), hit,
      disabled: Boolean(element.disabled || element.getAttribute('aria-disabled') === 'true'),
      pointerEvents: style.pointerEvents,
    });
  }
  return {
    viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, scale: visualViewport.scale,
    title: document.title, url: location.href, scope: identify(scope),
    words, otherText, targets, bodyClass: document.body.className, voices: speechSynthesis.getVoices().map(voice => voice.lang),
    trace: window.auditTrace, activeDemo: scope.getAttribute('data-demo'),
    screenData: { ...dialogue?.dataset },
  };
}
