/* Boot rescue (28/11/2026, `?updateNow=0` turns it off). The home-screen icon must always open
 * the island. When the page's own code fails to load (a module script errors: a file missing
 * from the device and from the server, a half-replaced release) or the app reports a failed
 * start, and the server answers, this script removes ONLY the island's Cache API entries
 * (island-assets-*) and the island's service worker, then reloads from the network on the live
 * release. With no network it does nothing: the device copy stays. At most once a day per
 * release. Saves are never touched: no localStorage game key, no IndexedDB, no cookie is read,
 * written or cleared here (the one key written is island.offline.rescue, a timestamp).
 * Classic script, loaded before the modules, so it runs even when the module graph is broken. */
(function(){
  'use strict';
  var KEY='island.offline.rescue',DAY=86400000,WAIT=20000,busy=false,waiting=null;
  var root=new URL('./',document.currentScript&&document.currentScript.src||location.href);
  function off(){try{return new URLSearchParams(location.search).get('updateNow')==='0';}catch(e){return false;}}
  /* Update guard (v25.9, `?updateGuard=0` or `?offlineV25=0` turns it off): the device copy is removed only when the
   * server really holds the start of the live release (the page, app.mjs and release.mjs, asked past the worker).
   * A server that is missing the entry file leaves the device copy and its worker in place. */
  function guarded(){try{var q=new URLSearchParams(location.search);return q.get('updateGuard')!=='0'&&q.get('offlineV25')!=='0';}catch(e){return true;}}
  function serverHasStart(){
    function one(path,code){return fetch(new URL(path+'?v25fresh=1&t='+Date.now(),root).href,{cache:'no-store'}).then(function(r){var type=r&&r.headers&&r.headers.get?r.headers.get('content-type')||'':'';return Boolean(r&&r.ok)&&(!code||!/text\/html/i.test(type));},function(){return false;});}
    return Promise.all([one('index.html',false),one('app.mjs',true),one('release.mjs',true)]).then(function(all){return all.every(Boolean);});
  }
  function last(){try{return JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){return null;}}
  function note(text){try{var el=document.querySelector('[data-boot-text]');if(el)el.textContent=text;}catch(e){}}
  function rescue(reason){
    if(busy||off()||window.__islandBooted===true||typeof fetch!=='function')return Promise.resolve(false);
    busy=true;
    return fetch(new URL('release.json?check='+Date.now(),root).href,{cache:'no-store'}).then(function(response){
      if(!response.ok)throw Error('release '+response.status);return response.json();
    }).then(function(json){
      var version=json&&json.version;
      if(typeof version!=='string'||!/^[a-z0-9-]{1,80}$/.test(version))throw Error('version');
      var before=last();
      if(before&&before.version===version&&Date.now()-before.at<DAY)throw Error('already tried');
      return guarded()?serverHasStart().then(function(ok){if(!ok)throw Error('server lacks the start files');return version;}):version;
    }).then(function(version){
      try{localStorage.setItem(KEY,JSON.stringify({version:version,at:Date.now(),reason:String(reason).slice(0,80)}));}catch(e){}
      note('מרענן את האפליקציה מהרשת. השמירות נשארות במכשיר.');
      var jobs=[];
      if(typeof caches!=='undefined')jobs.push(caches.keys().then(function(names){return Promise.all(names.filter(function(n){return n.indexOf('island-assets-')===0;}).map(function(n){return caches.delete(n);}));}));
      if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations)jobs.push(navigator.serviceWorker.getRegistrations().then(function(list){return Promise.all(list.filter(function(r){return r.scope===root.href;}).map(function(r){return r.unregister();}));}));
      /* Unregistering can queue behind a registration that waits for its script: four seconds, then the reload goes on. */
      return Promise.race([Promise.all(jobs.map(function(job){return job.catch(function(){});})),new Promise(function(resolve){setTimeout(resolve,4000);})]).then(function(){
        var url=new URL(location.href);url.searchParams.set('release',version);url.searchParams.set('rescued',Date.now().toString(36));
        location.replace(url.href);return true;
      });
    }).catch(function(){busy=false;return false;});
  }
  window.__islandRescue=rescue;
  if(new URLSearchParams(location.search).get('offlineResilience')==='1'){
    var card=null,caption=null,retry=null;
    function showRecovery(){
      if(window.__islandBooted===true||navigator.onLine!==false)return;
      var ui=document.getElementById('interface');
      if(!ui)return;
      if(!card||!card.isConnected){
        card=document.createElement('section');card.className='load-error resilience-recovery';
        card.setAttribute('aria-label','פתיחת האי');
        caption=document.createElement('p');caption.setAttribute('role','status');
        retry=document.createElement('button');retry.type='button';retry.className='primary-button';
        retry.textContent='נסו שוב';retry.addEventListener('click',function(){if(navigator.onLine!==false)location.reload();});
        card.append(caption,retry);ui.replaceChildren(card);
      }
      caption.textContent='אין חיבור כרגע. אפשר לחזור כשהחיבור חוזר.';
      ui.removeAttribute('aria-hidden');
      var splash=document.querySelector('[data-boot-splash]');
      if(splash){splash.hidden=true;splash.style.display='none';}
    }
    window.addEventListener('offline',showRecovery);
    window.addEventListener('online',function(){
      if(card&&card.isConnected&&window.__islandBooted!==true)
        caption.textContent='אפשר לנסות לפתוח את האי שוב.';
    });
    window.addEventListener('load',function(){if(navigator.onLine===false)showRecovery();},{once:true});
    window.__islandShowBootRecovery=showRecovery;
  }
  /* A module script whose graph could not be fetched fires an error event on its element: rescue at once.
   * A file that arrived but cannot run (a syntax error, a failed start) is an uncaught error on the window
   * from the island's own code: if the city is still not up 20 seconds later, rescue. */
  window.addEventListener('error',function(event){
    var el=event&&event.target;
    if(el&&el.tagName==='SCRIPT'&&el.type==='module'){rescue('script '+(el.getAttribute('src')||''));return;}
    if(el===window&&!waiting&&window.__islandBooted!==true&&String(event.filename||'').indexOf(root.href)===0)
      waiting=setTimeout(function(){waiting=null;rescue('error '+String(event.message||'').slice(0,60));},WAIT);
  },true);
})();
