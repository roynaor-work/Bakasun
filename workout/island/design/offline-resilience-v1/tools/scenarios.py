"""Fault controls and observations. Each scenario receives a fresh local origin."""
import hashlib
import json
import re
import time

BASE = "589b632ee2de36de772a72ce31e38a1010d3abf5"
VERSION = "island-v2-20261107-35"
ISLAND = "workout/island"
KEY = "island.v1"
BOOT = "data/strings.he.json"
TEST_RELEASE = VERSION + "-resilience-test"
PACK = "alien"

READY = "() => window.__islandBooted === true && Boolean(window.__island)"
STATE = """() => {
  const e = window.__island?.engine;
  let raw = localStorage.getItem('island.v1'), disk;
  try { disk = JSON.parse(raw); } catch {}
  return {
    booted: Boolean(window.__islandBooted), online: navigator.onLine,
    controller: new URL(navigator.serviceWorker.controller?.scriptURL || location.href).searchParams.get('v'),
    release: new URL(location.href).searchParams.get('release'),
    memory: e?.state.parts || null, disk: disk?.parts || null,
    diskTimestamp: disk?.updatedAt ?? null, rawLength: raw?.length ?? 0,
    created: e?.state.avatar.created ?? null, storage: e?.storageStatus || null,
    guard: window.__islandSaveGuard?.status() || null,
    splash: Boolean(document.querySelector('[data-boot-splash]')?.getClientRects().length),
    splashText: document.querySelector('[data-boot-text]')?.textContent || null,
    bootButtons: [...document.querySelectorAll('[data-boot-splash] button')].map(b => b.textContent),
    errorText: document.querySelector('.load-error')?.textContent || null,
    saveText: document.querySelector('.save-badge')?.textContent || null,
    saveVisible: Boolean(document.querySelector('.save-badge')?.getClientRects().length),
    recoveryText: document.querySelector('.resilience-recovery')?.innerText ?? null,
    ownerNotice: document.querySelector('dialog.resilience-owner[open]')?.innerText ?? null,
    dialog: [...document.querySelectorAll('.modal h2')].map(h => h.textContent),
  };
}"""
PACK_STATE = """async pack => {
  const m = await (await caches.open('island-assets-island-v2-20261107-35')).keys();
  const panel = document.querySelector('[data-offline-panel]');
  const row = panel.querySelector('[data-game="' + pack + '"]');
  return {
    cacheEntries: m.length, status: panel.querySelector('.offline-status').textContent,
    row: row?.querySelector('.offline-pack-state')?.textContent,
    button: row?.querySelector('button')?.textContent,
    complete: row?.dataset.complete, busy: panel.dataset.busy,
    report: (JSON.parse(localStorage.getItem('island.offline.status'))?.failed || [])
      .map(item => ({path: new URL(item.href).pathname, reason: item.reason})),
  };
}"""


class Run:
    def __init__(self, browser, server, out, mode):
        self.browser = browser
        self.server = server
        self.out = out
        self.pages = []
        self.contexts = []
        self.mode = mode
        self.flags = {"baseline":"", "candidate":"&offlineResilience=1", "rollback":"&offlineResilience=0"}[mode]
        self.evidence = {"pageErrors": [], "blockedExternal": [], "screenshots": []}
        self.url = server.origin + "/" + ISLAND + "/"
        self.manifest = json.loads((server.root / ISLAND / "offline-manifest.json").read_text())

    def context(self, *, save_data=True):
        ctx = self.browser.new_context(
            viewport={"width": 844, "height": 390}, device_scale_factor=1,
            is_mobile=True, has_touch=True, reduced_motion="reduce",
        )
        self.contexts.append(ctx)
        if save_data:
            ctx.add_init_script("Object.defineProperty(navigator.connection, 'saveData', {value:true})")
        def route(request_route):
            url = request_route.request.url
            self.evidence["blockedExternal"].append(url)
            request_route.abort()
        ctx.route(re.compile(r"^https?://(?!" + re.escape(self.server.origin.split("://")[1]) + r"/)"), route)
        return ctx

    def page(self, ctx=None):
        page = (ctx or self.context()).new_page()
        page.set_default_timeout(12000)
        page.on("pageerror", lambda err: self.evidence["pageErrors"].append(str(err)[:260]))
        self.pages.append(page)
        return page

    def open(self, page, extra=""):
        page.bring_to_front()
        page.goto(self.url + "?dev=1&quality=low" + self.flags + extra, wait_until="commit")
        until(page, READY, timeout=25000)
        page.evaluate("() => {window.__island.view.renderWorld();window.__island.view.paused=true;}")

    def prepare(self, page):
        page.evaluate("""() => {
          const {engine, ui, view} = window.__island;
          engine.setAvatar({created:true});
          engine.skipTutorial();
          ui.closeModal();
          view.paused=true;
        }""")

    def capture(self, page, name):
        path = self.out / f"{name}.jpg"
        try:
            page.screenshot(path=path, type="jpeg", quality=64, timeout=12000)
            self.evidence["screenshots"].append(path.name)
        except Exception as error:
            self.evidence.setdefault("captureErrors", {})[name] = str(error).splitlines()[0]


def until(page, expression, arg=None, *, timeout=12000):
    deadline = time.monotonic() + timeout / 1000
    while time.monotonic() < deadline:
        try:
            if value := page.evaluate(expression, arg):
                return value
        except Exception as error:
            if "Execution context was destroyed" not in str(error):
                raise
        page.wait_for_timeout(100)
    raise AssertionError("browser condition timed out: " + expression)


def state(page):
    return page.evaluate(STATE)


def award(page, key, count):
    return page.evaluate("""([k,n]) => {
      const e=window.__island.engine, event=e.grantParts(k,n);
      return {action:event, status:e.storageStatus, value:e.state.parts[k]};
    }""", [key, count])


def cache_names(page):
    return page.evaluate("caches.keys()")


def airtime(run):
    # Establish prior progress, then recreate a browser with an existing save
    # and no service-worker cache (manual cache eviction / fresh shell).
    previous = run.page()
    run.open(previous)
    run.prepare(previous)
    award(previous, "fieldPrior", 3)
    saved = previous.evaluate("(key) => localStorage.getItem(key)", KEY)
    previous.context.close()

    ctx = run.context()
    page = run.page(ctx)
    page.add_init_script(f"""if (!localStorage.getItem('{KEY}'))
      localStorage.setItem('{KEY}', {json.dumps(saved)});""")
    path = f"/{ISLAND}/{BOOT}"
    failures = []
    page.on("requestfailed", lambda req: failures.append([req.url.split("?")[0], req.failure]))
    run.server.arm_cut(path)
    page.goto(run.url + "?dev=1" + run.flags, wait_until="commit")
    deadline = time.monotonic() + 20
    while not run.server.cut_started.is_set() and time.monotonic() < deadline:
        page.wait_for_timeout(80)
    assert run.server.cut_started.is_set(), "boot JSON never started"
    run.evidence["before"] = state(page)
    run.evidence["bytesBeforeCut"] = run.server.cut_bytes
    ctx.set_offline(True)
    run.server.cut_release.set()
    page.wait_for_timeout(2200)
    assert any(BOOT in url for url, _ in failures), "Chromium did not report the cut"
    run.evidence["offline"] = state(page)
    run.capture(page, "airtime-offline")
    retry = page.locator('.resilience-recovery button')
    if retry.count():
        retry.click()
        run.evidence["afterTapWhileOffline"] = state(page)
    if run.mode == "baseline":
        page.wait_for_timeout(24800)
        run.evidence["afterFailsafe"] = state(page)
        run.capture(page, "airtime-failsafe")
    run.server.cut_path = None
    ctx.set_offline(False)
    page.wait_for_timeout(2500)
    run.evidence["restoredWithoutReload"] = state(page)
    retry = page.locator('.resilience-recovery button')
    if retry.count():
        retry.click()
        until(page, READY, timeout=25000)
    else:
        run.open(page)
    run.evidence["manualReload"] = state(page)
    run.evidence["failedBootRequests"] = [
        {"path": url.removeprefix(run.server.origin), "error": error}
        for url, error in failures if BOOT in url
    ]


def pack(run):
    page = run.page()
    run.open(page)
    run.prepare(page)
    award(page, "fieldPrior", 3)
    until(page, "() => Boolean(navigator.serviceWorker.controller)")
    run.evidence["shellPreparation"] = warm_shell(page)
    page.evaluate("window.__island.games.menu()")
    button = f'[data-action=offline-pack-download][data-game="{PACK}"]'
    page.locator(button).wait_for()
    row = page.locator(f'[data-offline-panel] li[data-game="{PACK}"]')
    row.evaluate("element => element.scrollIntoView({block:'center'})")
    paths = run.manifest["games"][PACK]
    # One of the final, nontrivial package assets. Earlier entries have time to commit.
    asset = next(path for path in reversed(paths) if (run.server.root / ISLAND / path).stat().st_size > 6000)
    target = f"/{ISLAND}/{asset}"
    run.server.arm_cut(target)
    page.locator(button).click()
    deadline = time.monotonic() + 45
    while not run.server.cut_started.is_set() and time.monotonic() < deadline:
        page.wait_for_timeout(80)
    assert run.server.cut_started.is_set(), f"{asset} was never requested"
    run.evidence["target"] = asset
    run.evidence["bytesBeforeCut"] = run.server.cut_bytes
    run.evidence["during"] = page.evaluate(PACK_STATE, PACK)
    page.context.set_offline(True)
    run.server.cut_release.set()
    until(page, """() => document.querySelector('[data-offline-panel]')?.dataset.busy === 'false'""", timeout=45000)
    run.evidence["interrupted"] = page.evaluate(PACK_STATE, PACK)
    page.locator('.offline-status').evaluate("element => element.scrollIntoView({block:'center'})")
    run.capture(page, "pack-interrupted")
    run.server.cut_path = None
    page.context.set_offline(False)
    page.wait_for_timeout(1800)
    run.evidence["onlineBeforeRetry"] = page.evaluate(PACK_STATE, PACK)
    with run.server.lock:
        counts = run.server.requests.copy()
    page.locator(button).click()
    until(page, """pack => document.querySelector('[data-offline-panel] li[data-game="' + pack + '"]')?.dataset.state === 'ready'""", PACK, timeout=45000)
    run.evidence["completed"] = page.evaluate(PACK_STATE, PACK)
    run.evidence["packageFiles"] = len(paths)
    run.evidence["requestedOnRetry"] = [
        path for path in paths if run.server.requests[f"/{ISLAND}/{path}"] > counts[f"/{ISLAND}/{path}"]
    ]
    run.evidence["progressAfter"] = state(page)
    row.evaluate("element => element.scrollIntoView({block:'center'})")
    run.capture(page, "pack-completed")
    page.context.set_offline(True)
    run.open(page)
    run.evidence["offlineReopen"] = state(page)


def fill(page):
    return page.evaluate("""() => {
      const k='island.test.filler';
      let low=0, high=6*1024*1024, error=null;
      while (low+1<high) {
        const n=(low+high)>>1;
        try { localStorage.setItem(k,'x'.repeat(n)); low=n; }
        catch (e) { high=n; error=e.name; }
      }
      return {characters: low, error, directCheck: (() => {
        try { localStorage.setItem('island.test.probe','y'.repeat(4096)); return null; }
        catch (e) { return e.name; }
      })()};
    }""")


def quota(run, guard=False, keep_full=False):
    page = run.page()
    extra = "&saveGuard=1" if guard else ""
    run.open(page, extra)
    run.prepare(page)
    award(page, "fieldPrior", 3)
    run.evidence["before"] = state(page)
    if keep_full:
        # Deny recovery headroom from the guard's own journal in this synthetic profile.
        page.evaluate("localStorage.removeItem('island.saveGuard.v1')")
    run.evidence["quota"] = fill(page)
    assert run.evidence["quota"]["directCheck"] == "QuotaExceededError"
    # Valid progress would make island.v1 larger than the available bytes.
    page.evaluate("""() => {
      window.__quotaErrors=[];
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        try {return set.call(this,k,v);}
        catch(e){if(k==='island.v1') window.__quotaErrors.push(e.name);throw e;}
      };
    }""")
    run.evidence["award"] = award(page, "fieldQuota", 7)
    run.evidence["during"] = state(page)
    run.evidence["saveExceptions"] = page.evaluate("window.__quotaErrors")
    run.capture(page, "quota-guard" if guard else "quota-full")
    if guard or keep_full:
        page.evaluate("localStorage.removeItem('island.test.filler')")
        run.evidence["flushResult"] = page.evaluate("window.__islandSaveGuard.flush()")
        run.evidence["afterFlush"] = state(page)
    run.open(page, extra)
    run.evidence["afterReload"] = state(page)


def empty_local(run):
    page = run.page()
    run.open(page)
    run.evidence["first"] = state(page)
    run.capture(page, "local-empty")
    run.prepare(page)
    award(page, "fieldPrior", 3)
    run.open(page)
    run.evidence["reopened"] = state(page)


def corrupt_local(run):
    page = run.page()
    run.open(page)
    run.prepare(page)
    award(page, "fieldPrior", 3)
    saved = page.evaluate("(key) => localStorage.getItem(key)", KEY)
    # Both forms replace an otherwise valid serialized save on the next load.
    broken = saved[: len(saved) // 2]
    page.add_init_script(f"""if (!sessionStorage.getItem('field.corrupted')) {{
      sessionStorage.setItem('field.corrupted','1');
      localStorage.setItem('{KEY}',{json.dumps(broken)});
    }}""")
    run.open(page)
    run.evidence["afterDamage"] = state(page)
    run.capture(page, "local-corrupt")
    run.prepare(page)
    run.evidence["award"] = award(page, "fieldCorrupt", 7)
    run.evidence["afterAward"] = state(page)
    run.evidence["originalAndBackup"] = page.evaluate("""broken => [
      localStorage.getItem('island.v1') === broken,
      Object.keys(localStorage).filter(k => k.startsWith('island.v1.corrupt.'))
        .some(k => localStorage.getItem(k) === broken)
    ]""", broken)


IDB_PROBE = """() => {
  window.__idbCalls = [];
  for (const method of ['open', 'deleteDatabase', 'databases']) {
    const original = IDBFactory.prototype[method];
    IDBFactory.prototype[method] = function(...args) {
      window.__idbCalls.push(method);
      if (window.__idbReadFault) throw new DOMException('injected', 'UnknownError');
      return original.apply(this, args);
    };
  }
}"""


def idb(run):
    page = run.page()
    page.add_init_script(f"({IDB_PROBE})()")
    run.open(page)
    run.evidence["empty"] = state(page)
    run.evidence["appCallsEmpty"] = page.evaluate("window.__idbCalls.slice()")
    run.evidence["emptyDatabases"] = page.evaluate("indexedDB.databases()")
    run.prepare(page)
    award(page, "fieldPrior", 3)
    await_create = """() => new Promise((resolve, reject) => {
      const r = indexedDB.open('resilience-fixture', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('test');
      r.onerror = () => reject(r.error);
      r.onsuccess = () => {
        const tx=r.result.transaction('test','readwrite');
        tx.objectStore('test').put('{not json', 'row');
        tx.oncomplete=() => {r.result.close();resolve(true);};
        tx.onerror=() => reject(tx.error);
      };
    })"""
    assert page.evaluate(await_create)
    page.add_init_script("window.__idbReadFault = true;")
    run.open(page)
    run.evidence["damaged"] = state(page)
    run.evidence["appCallsDamaged"] = page.evaluate("window.__idbCalls.slice()")
    run.evidence["injection"] = page.evaluate("""() => {
      try {indexedDB.open('resilience-fixture');return null;}
      catch(e){return e.name;}
    }""")
    run.evidence["award"] = award(page, "fieldIDB", 7)
    run.open(page)
    run.evidence["reopened"] = state(page)
    run.capture(page, "idb-damaged")


def close_save(run):
    ctx = run.context()
    evidence = []
    for phase in ["before", "after"]:
        page = run.page(ctx)
        run.open(page)
        run.prepare(page)
        if phase == "before":
            award(page, "fieldPrior", 3)
        initial = state(page)
        cdp = ctx.new_cdp_session(page)
        cdp.send("Debugger.enable")
        browser = run.browser.new_browser_cdp_session()
        target = cdp.send("Target.getTargetInfo")["targetInfo"]["targetId"]
        pauses = []
        cdp.on("Debugger.paused", lambda event: pauses.append(event["reason"]))
        page.evaluate("""phase => {
          const native=Storage.prototype.setItem, marker='close'+phase;
          Storage.prototype.setItem=function(key, value) {
            if(key!=='island.v1'||!JSON.parse(value).parts[marker])return native.call(this,key,value);
            if(phase==='before') debugger;
            native.call(this,key,value);
            if(phase==='after') debugger;
          };
          setTimeout(() => window.__island.engine.grantParts(marker, 7), 80);
        }""", phase)
        deadline = time.monotonic() + 8
        while not pauses and time.monotonic() < deadline:
            page.wait_for_timeout(50)
        assert pauses, f"did not pause {phase} setItem"
        assert browser.send("Target.closeTarget", {"targetId": target})["success"]
        restored = run.page(ctx)
        run.open(restored)
        evidence.append({"phase": phase, "before": initial, "paused": pauses, "reopened": state(restored)})
        if phase == "before":
            run.capture(restored, "close-reopened")
        run.evidence["attempts"] = evidence
        restored.close()
        browser.detach()
    run.evidence["attempts"] = evidence


def tabs(run, guard=False):
    ctx = run.context()
    a = run.page(ctx)
    extra = "&saveGuard=1" if guard else ""
    run.open(a, extra)
    run.prepare(a)
    award(a, "fieldPrior", 3)
    b = run.page(ctx)
    run.open(b, extra)
    run.evidence["before"] = state(b)
    run.evidence["awardA"] = award(a, "fieldTabA", 7)
    run.evidence["afterA"] = state(a)
    run.evidence["awardB"] = award(b, "fieldTabB", 11)
    run.evidence["afterB"] = state(b)
    run.capture(b, "tabs-guard" if guard else "tabs-overwrite")
    # A third page independently reads what B wrote while A and B are both open.
    probe = run.page(ctx)
    run.open(probe, extra)
    run.evidence["thirdPage"] = state(probe)


def clock(run):
    page = run.page()
    page.add_init_script("""(() => {
      const NativeDate=Date;
      function ShiftedDate(...args) {
        if (!new.target) return new NativeDate(ShiftedDate.now()).toString();
        return args.length ? new NativeDate(...args) : new NativeDate(ShiftedDate.now());
      }
      Object.setPrototypeOf(ShiftedDate, NativeDate);
      ShiftedDate.prototype=NativeDate.prototype;
      ShiftedDate.now=() => NativeDate.now()+(window.__clockShift||0);
      window.Date=ShiftedDate;
    })()""")
    run.open(page)
    run.prepare(page)
    award(page, "fieldPrior", 3)
    run.evidence["before"] = state(page)
    run.evidence["clockBefore"] = page.evaluate("Date.now()")
    page.evaluate("window.__clockShift = -48*60*60*1000")
    run.evidence["clockAfter"] = page.evaluate("Date.now()")
    award(page, "fieldClock", 7)
    run.evidence["after"] = state(page)
    run.capture(page, "clock-rollback")
    run.open(page)
    run.evidence["afterReload"] = state(page)


CASES = {
    "airtime": airtime, "pack": pack, "quota": quota,
    "quota-guard": lambda run: quota(run, guard=True),
    "quota-recover": lambda run: quota(run, guard=True, keep_full=True),
    "local-empty": empty_local, "local-corrupt": corrupt_local, "idb": idb,
    "close": close_save, "tabs": tabs, "tabs-guard": lambda run: tabs(run, guard=True),
    "clock": clock,
}

GAME_STATE = """() => {
  const {engine, games} = window.__island;
  const dialog=document.querySelector('.game-screen');
  const canvas=dialog?.querySelector('canvas');
  return {
    active: engine.isMinigameActive(), game: dialog?.dataset.game ?? null,
    heading: dialog?.querySelector('h2')?.textContent ?? null,
    liveText: dialog?.querySelector('.game-status')?.textContent ?? null,
    canvas: canvas ? [canvas.width,canvas.height] : null,
    ready: games.current?.session?.snapshot?.ready ?? null,
    phase: games.current?.session?.chase?.state.phase ?? games.current?.session?.snapshot?.phase ?? null,
    mode: games.current?.session?.snapshot?.mode ?? null,
    level: games.current?.session?.snapshot?.level ?? null,
  };
}"""


def warm_shell(page):
    return page.evaluate("""async () => {
      const mod=await import('./ui/offline.mjs?v=island-v2-20261107-35');
      const r=await mod.downloadGames({games:[],concurrency:10});
      return {fresh:r.fresh,total:r.total,failed:r.failed.map(f=>[new URL(f.href).pathname,f.reason])};
    }""")


def seed_update_cache(page):
    # An interrupted prefetch has already copied the unchanged assets.
    return page.evaluate("""async ([old,next]) => {
      const source=await caches.open('island-assets-'+old);
      const target=await caches.open('island-assets-'+next);
      const paths=(await source.keys()).filter(request =>
        !['release.mjs','offline-manifest.json'].some(name => new URL(request.url).pathname.endsWith('/'+name)));
      for(let at=0;at<paths.length;at+=20)
        await Promise.all(paths.slice(at,at+20).map(async request => target.put(request,await source.match(request))));
      return paths.length;
    }""", [VERSION, TEST_RELEASE])


def publish(run):
    base = run.server.root / ISLAND
    changed = (base / "release.mjs").read_bytes().replace(VERSION.encode(), TEST_RELEASE.encode())
    # The marker release declares one changed module. The real boot-graph
    # verification still traverses the unchanged dependencies in its cache.
    source_manifest = json.loads((base / "offline-manifest.json").read_text())
    digest_width = len(source_manifest["files"]["release.mjs"][0])
    manifest = {"schema":source_manifest["schema"], "core":["offline-manifest.json"],
                "shell":["release.mjs"], "games":source_manifest["games"], "files":{}}
    manifest["files"]["release.mjs"] = [hashlib.sha256(changed).hexdigest()[:digest_width], len(changed)]
    run.server.release_files = {
        f"/{ISLAND}/release.mjs": changed,
        f"/{ISLAND}/offline-manifest.json": json.dumps(manifest, ensure_ascii=False).encode(),
    }
    run.server.release = TEST_RELEASE


def update(run):
    page = run.page(run.context(save_data=False))
    run.open(page, "&howTo=0")
    run.prepare(page)
    award(page, "fieldPrior", 3)
    until(page, "() => Boolean(navigator.serviceWorker.controller)")
    run.evidence["before"] = state(page)
    run.evidence["shellPreparation"] = warm_shell(page)
    run.evidence["unchangedNextCacheEntries"] = seed_update_cache(page)
    page.evaluate("""() => {
      localStorage.setItem('island.catch.kid-practice','1');
      localStorage.setItem('island.catch.help6','1');
      window.__island.games.launch('catchCriminal', undefined, 1);
    }""")
    until(page, "() => window.__island?.games.current?.session?.snapshot?.mode === 'chase'", timeout=45000)
    # Step only the existing countdown on software rendering, leaving the real round active.
    assert page.evaluate("""() => {
      const session=window.__island.games.current.session;
      for(let step=0;step<300&&session.chase.state.phase==='countdown';step++)
        session.debug.stepChase(1/60);
      return session.chase.state.phase==='run';
    }"""), "the round never reached the chase"
    run.evidence["roundBeforePublish"] = page.evaluate(GAME_STATE)
    publish(run)
    request_path = f"/{ISLAND}/release.json"
    with run.server.lock:
        checks = run.server.requests[request_path]
    # Same listener the app uses when the player returns to this page from another app.
    page.evaluate("() => document.dispatchEvent(new Event('visibilitychange'))")
    deadline = time.monotonic() + 12
    while run.server.requests[request_path] <= checks and time.monotonic() < deadline:
        page.wait_for_timeout(100)
    assert run.server.requests[request_path] > checks, "the app did not poll the published release"
    page.wait_for_timeout(1600)
    run.evidence["nextReleaseFileDuringPlay"] = page.evaluate("""async version => {
      const cache=await caches.open('island-assets-'+version);
      return Boolean(await cache.match(new URL('release.mjs',location.href)));
    }""", TEST_RELEASE)
    run.evidence["duringRound"] = state(page)
    run.evidence["roundAfterPublish"] = page.evaluate(GAME_STATE)
    run.evidence["cachesDuringRound"] = cache_names(page)
    run.capture(page, "update-during-round")
    page.evaluate("() => {const app=window.__island;app.ui.closeModal();app.view.paused=true;}")
    until(page, "() => window.__island && !window.__island.engine.isMinigameActive()")
    try:
        until(page, "v => new URL(location.href).searchParams.get('release') === v && Boolean(window.__island)", TEST_RELEASE, timeout=85000)
    except AssertionError:
        run.evidence["handoffTimedOut"] = True
    run.evidence["backInCity"] = state(page)
    run.evidence["cachesAfter"] = cache_names(page)
    run.evidence["prefetch"] = page.evaluate("""() => {
      const r = window.__releasePrefetch;
      return r ? {ready:r.ready, copied:r.copied, fresh:r.downloaded?.fresh,
        missing:r.shell?.missing?.slice(0,20), bad:r.shell?.bad?.slice(0,20),
        failed:r.downloaded?.failed?.map(f=>[new URL(f.href).pathname,f.reason]).slice(0,20)} : null;
    }""")
    run.capture(page, "update-back-in-city")


CASES["update"] = update


def progress_probe(run):
    # Isolate the arithmetic at the exact boundary seen in the real package.
    page = run.page()
    page.goto(run.url + "release.json?fixture=1" + run.flags)
    run.evidence["sequence"] = page.evaluate("""async () => {
      const {downloadSet} = await import('./ui/offline.mjs?v=island-v2-20261107-35');
      const urls = Array.from({length:904}, (_,index) => String(index));
      const ticks = [];
      const result = await downloadSet({urls, concurrency:1, attempts:1,
        cache:{match: async key => Number(key) < 902, put: async () => {}},
        fetcher: async key => {
          if(key === '902') return new Response(null,{status:503});
          return new Response('x');
        },
        onProgress:p=>{if(p.done >= 902)ticks.push({done:p.done,total:p.total,percent:p.percent});}
      });
      return {ticks: ticks, fresh: result.fresh, failed: result.failed.length};
    }""")

CASES["progress"] = progress_probe
