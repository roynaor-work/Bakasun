import {openStagesOn} from '../kids-tonight.mjs?v=island-v2-20261107-43';
import {gameEmblem,gameArtwork} from './adventure-emblems.mjs?v=island-v2-20261107-43';
import {quietHelpLine} from '../minigames/quiet-ui-a.mjs?v=island-v2-20261107-43';
import {kitIntro,kitIcon,kitStageLabel,kitResultPanel,kitPrimary,kitRating} from './ui-kit.mjs?v=island-v2-20261107-43';
import {copyForHebrew} from './readable/runtime.mjs?v=island-v2-20261107-43';
/** ?hebrewCopy=1 (v25.14, design/readable-hebrew-v1): the shorter wording for a few literal labels; without the flag the fallback itself. */
const readableCopy=(key,fallback)=>copyForHebrew(key,fallback,{lang:globalThis.document?.documentElement?.lang,search:globalThis.location?.search||''});
import {navalUpgradePanel,ensureNavalTheme} from '../minigames/naval-upgrades.mjs?v=island-v2-20261107-43';
import {fireCertificateBalanceEnabled} from '../activity/fire-certificates.mjs?v=island-v2-20261107-43';
import {hangarAction} from '../activity/hangar.mjs?v=island-v2-20261107-43';
import {hangarPreview} from './hangar-preview.mjs?v=island-v2-20261107-43';
import {createSound} from '../minigames/sound.mjs?v=island-v2-20261107-43';
import {soccerQuietButton} from '../minigames/soccer-v23.mjs?v=island-v2-20261107-43';
import {gameIcon,upgradeCard} from '../minigames/icons.mjs?v=island-v2-20261107-43';
import {availableAlienUpgrades} from '../activity/alien-upgrades.mjs?v=island-v2-20261107-43';
import {createAmmoVisual} from '../minigames/art.mjs?v=island-v2-20261107-43';
import {equipmentOffer} from '../activity/equipment.mjs?v=island-v2-20261107-43';
import {racingStageFeature} from '../minigames/racing-v24-7.mjs?v=island-v2-20261107-43';
import {gameContext} from '../minigames/context.mjs?v=island-v2-20261107-43';
import {gameAvailability} from '../activity/availability.mjs?v=island-v2-20261107-43';
import {GameNavigation,GameShell,gamePresentation} from './game-shell.mjs?v=island-v2-20261107-43';
import {playerCard,rosterCard} from './soccer-card.mjs?v=island-v2-20261107-43';
import {offlinePanel} from './offline-panel.mjs?v=island-v2-20261107-43';
import {rosterCards} from '../activity/soccer-roster.mjs?v=island-v2-20261107-43';
import {leagueMatch} from '../minigames/soccer-campaign.mjs?v=island-v2-20261107-43';
import {soccerTeam} from '../activity/soccer-team.mjs?v=island-v2-20261107-43';
import {hoopsClubPanel,hoopsStartCard,prepareHoopsClubLayout} from './hoops-club.mjs?v=island-v2-20261107-43';
import {watchLoading,RESCUE_GAMES} from './load-rescue.mjs?v=island-v2-20261107-43';
import {noteManualRestart} from './load-report.mjs?v=island-v2-20261107-43';
import {clearGameAssets} from './offline.mjs?v=island-v2-20261107-43';
import {isLowQuality,sampleGameFps} from './device-tier.mjs?v=island-v2-20261107-43';
import {fireBonusMap,fireBonusHome,fireBonusHeading,fireBonusResult} from './fire-bonus-ui.mjs?v=island-v2-20261107-43';
import { kidUx } from '../kid-ux.mjs?v=island-v2-20261107-43';
import { gameGuide, helpReplay } from './kid-ux-help.mjs?v=island-v2-20261107-43';
import './kid-ux-library.mjs?v=island-v2-20261107-43';
import { pinResultActions, wrapResultOffer } from './kid-ux-result.mjs?v=island-v2-20261107-43';
import {howToOn,howToGate,markHowToSeen,howToAll,hasHowTo,showHowTo,howToButton} from './how-to.mjs?v=island-v2-20261107-43';

import {pitAutoEnabled,racingV24Flags} from '../minigames/racing-v24.mjs?v=island-v2-20261107-43';
import {navalRadarV241,navalAirEndV241} from '../minigames/naval-v241.mjs?v=island-v2-20261107-43';
import {navalAimV24} from '../minigames/naval-v24.mjs?v=island-v2-20261107-43';
import {navalLockOn} from '../minigames/naval-lockon.mjs?v=island-v2-20261107-43';
import {navalAirEnabled} from '../minigames/naval-air.mjs?v=island-v2-20261107-43';
import {polishValue} from '../minigames/polish-flag.mjs?v=island-v2-20261107-43';

import {alpineRunnerEnabled,alpineRunnerGoals} from '../minigames/alpine-runner-rules.mjs?v=island-v2-20261107-43';
/** Phone fixes B/D (v24.3) changed the naval lock and the racing pit; `.v241` keys keep the v24.1 text for ?phoneFixB=0 / ?phoneFixD=0 (or ?phoneFixes=0). */
const phoneFixOn=letter=>polishValue('phoneFixes')!=='0'&&polishValue('phoneFix'+letter)!=='0';
/** One key selection for written and spoken instructions; ?reviewHelp=0 restores the v24.1 help. */
const QUIET_HELP_B={navalDuel:'minigame.navalDuel.help.quiet'};
function quietUiB(search=globalThis.location?.search){try{return search!=null&&new URLSearchParams(search).get('quietUi')!=='0';}catch{return true;}}
function helpKeys(id,rescue){
 if(id==='alpineRush'&&!rescue?.alpineLeague&&alpineRunnerEnabled())return [1,2,3].map(i=>`minigame.alpineRush.runner.help.${i}`);
 const keys=[1,2,3].map(i=>`minigame.${id}.help.${i}`);
 if(polishValue('reviewHelp')==='0')return keys;
 if(id==='islandRacing'){
  if(!racingV24Flags().pit)keys[1]+='.noPit';else if(!pitAutoEnabled())keys[1]+='.v24';else if(!phoneFixOn('D'))keys[1]+='.v241';
 }
 // v24.4: the tennis controls moved (tennis-ui2.mjs); `.v243` keeps the v24.3 wording for ?tennisUi=v24.
 if(id==='tennis'&&polishValue('tennisUi')==='v24'){keys[0]+='.v243';keys[1]+='.v243';}
 if(id==='navalDuel'){
  if(!navalLockOn())keys[0]+='.noLock';
  else if(!navalAimV24())keys[0]+='.v23';
  else if(!navalRadarV241())keys[0]+='.v24';
  else if(!phoneFixOn('B'))keys[0]+='.v241';
  if(!navalAirEndV241()||!navalAirEnabled())keys[2]+='.v24';
 }
 // v25.3 quiet UI: the words that left the playing screen are explained on the opening card (?quietUi=0 keeps the words in the game and drops this line).
 if(QUIET_HELP_B[id]&&quietUiB())keys.push(QUIET_HELP_B[id]);
 if(id==='fireRescue'&&quietUiB())keys[2]+='.quiet';
 return keys;
}
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
const button=(text,action,fn,cls='secondary-button')=>{const n=el('button',cls,text);n.type='button';n.dataset.action=action;n.onclick=fn;return n;};
// Today's-task lock: the kit's lock icon in place of the emoji pair; the label text stays in the button.
const TASK_LOCK='משימת היום';
const lockedTaskButton=(action,fn,cls)=>{const n=button(TASK_LOCK,action,fn,cls);n.prepend(kitIcon('lock',20,'ik-icon ik-lock'));return n;};

export class ActivityInterface {
  constructor({ui,engine,activity,data,t,now=Date.now}) {
    Object.assign(this,{ui,engine,activity,data,t,now});this.current=null;this.closing=false;this.eventOpen=false;
    this.navigation=new GameNavigation({onGameBack:()=>this.shell?.pause('exit'),onMenuBack:()=>this.ui.closeModal(),onMapBack:ui.gamesHome ? undefined : ()=>this.confirmMapExit()});
    let storage;try{storage=window.localStorage;}catch{}
    this.sound=createSound({storage,soccerVoices:data.config.minigames.soccer.sound});this.soundEvents=new AbortController();
    // Soccer v23 (`?soccerTapSound=v22` restores): the action buttons of the match do not chirp; the 580->740 Hz button glide on every steal
    // and slide press was the "kind of whistle when there is a steal" (verification/soccer-v23). Menus and every other button keep it.
    document.addEventListener('pointerdown',event=>{this.sound.unlock();if(event.target.closest('button')&&ui.modalRoot.contains(event.target)&&!soccerQuietButton(event.target))this.sound.play('button');},{capture:true,signal:this.soundEvents.signal});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.sound.suspend();},{signal:this.soundEvents.signal});
    ui.activityInterface=this;
    if (ui.gamesHome) return; // No city buttons, event HUD or economy listeners.
    this.openButton=button(t('minigame.open'),'open-games',()=>this.menu());
    this.openButton.hidden=!data.featureFlags.minigames;ui.cityDetails.append(this.openButton);
    this.teamButton=button(t('minigame.soccer.teamCard'),'open-team',()=>this.team());
    this.teamButton.hidden=!data.featureFlags.soccer;ui.cityDetails.append(this.teamButton);
    this.panel=el('aside','event-panel panel');this.panel.hidden=true;
    this.indicator=button('','toggle-event',()=>{this.eventOpen=!this.eventOpen;this.render();});
    this.indicator.setAttribute('aria-expanded','false');this.details=el('div','event-details');this.details.hidden=true;
    this.panel.append(this.indicator,this.details);ui.root.querySelector('.hud').append(this.panel);
    this.unsubscribe=activity.subscribe(()=>{this.render();ui.refresh();});
    this.unsubscribeEngine=engine.subscribe(()=>this.render());this.render();
  }
  cleanup(eventId) {
    this.closing=true;this.fpsStop?.();this.rescueWatch?.stop();this.rescueWatch=null;const current=this.current;this.current=null;current?.cancel();
    this.shell?.dispose();this.shell=null;
    if(eventId)this.activity.cancel(eventId);
    if(!this.switching)this.navigation.leave();
    this.ui.view.paused=false;this.closing=false;
  }
  soundToggle(){
    const toggle=button('','game-sound',()=>{this.sound.setMuted(!this.sound.muted);render();},'secondary-button sound-toggle');
    const render=()=>{toggle.replaceChildren(gameIcon(this.sound.muted?'muted':'sound'),el('span','',this.t(this.sound.muted?'sound.off':'sound.on')));toggle.setAttribute('aria-label',this.t(this.sound.muted?'sound.unmute':'sound.mute'));toggle.setAttribute('aria-pressed',String(this.sound.muted));};render();return toggle;
  }
  saveAlienUpgrades(ranks){this.engine.state.alienUpgrades={...ranks};const saved=this.engine.save();if(!saved.ok)this.ui.toast(saved.reason);}
  modal(title,subtitle,eventId) {
    this.switching=true;const dialog=this.ui.openModal(title,subtitle);this.switching=false;
    this.navigation.menu();
    this.ui.view.paused=true;
    dialog.append(this.soundToggle());
    this.ui.previousFocus=this.ui.cityToggle;
    this.ui.modalCleanup=()=>this.cleanup(eventId);return dialog;
  }
  enabledGames(){return [...this.engine.registry.minigames.values()].filter(g=>this.data.featureFlags.minigames&&(!g.featureFlag||this.data.featureFlags[g.featureFlag]));}
  availability(id){return gameAvailability(this.engine.state,this.data.config,id);}
  requireDaily(id){if(['soccer','tennis','navalDuel','fireRescue','alienDefense','islandRacing','streetSlam','alpineRush','boarDefense','catchCriminal'].includes(id)&&this.engine.learningStatus().locked){this.ui.learningInterface.daily(id);return true;}return false;}
  requireBuilding(id){if(this.requireDaily(id))return true;const available=this.availability(id);if(available.ok)return false;this.ui.closeModal();this.ui.openBuildingCatalog(available.buildingId);return true;}
  playButton(id,action,play){const available=this.availability(id),locked=this.engine.learningStatus().locked,run=()=>{if(this.requireDaily(id))return;available.ok?play():this.requireBuilding(id);};return locked?lockedTaskButton(action,run,'primary-button'):button(this.t(available.ok?'minigame.play':available.reason),action,run,'primary-button');}
  teamLabel(){const team=this.engine.state.team;return this.t('minigame.soccer.teamRank',{team:this.t(team.nameId),wins:team.wins,rank:this.t(this.data.config.minigames.soccer.teamRanks[team.rank].title)});}
  team(){
    const dialog=this.modal('minigame.soccer.teamCard','minigame.soccer.stagesHint');dialog.dataset.team='soccer';
    dialog.append(el('h3','',this.teamLabel()),el('p','',this.t('minigame.soccer.roster',{players:this.engine.state.players.map(row=>this.t(row.nameId)).join(' · ')})),button(this.t('equipment.shop'),'equipment-shop',()=>this.equipment('soccer')));
    for(const p of this.engine.state.soccerRoster.players){const original=this.engine.state.players.find(x=>x.id===p.id),row=el('div','soccer-name-editor'),name=el('input'),number=el('input'),label=el('label','',this.t(original.nameId)),numberLabel=el('label','',this.t('soccer.number'));name.value=p.name;name.placeholder=this.t(original.nameId);name.maxLength=this.data.config.minigames.soccer.roster.nameMaxLength;name.autocomplete='off';number.type='number';number.min='1';number.max='99';number.value=p.number;label.append(name);numberLabel.append(number);row.append(label,numberLabel,button(this.t('app.save'),'soccer-save-name',()=>{const r=this.engine.editSoccerPlayer(p.id,{name:name.value,number:Number(number.value)});if(r.ok)this.team();else this.ui.result(r);}),button(this.t('soccer.resetName'),'soccer-reset-name',()=>{this.engine.editSoccerPlayer(p.id,{name:'',number:this.data.config.minigames.soccer.roster.numbers[this.engine.state.soccerRoster.players.indexOf(p)]});this.team();}));dialog.append(row);}
    dialog.append(button(this.t('soccer.rosters'),'soccer-rosters',()=>this.rosters()));
  }
  rosters(stage=this.engine.state.minigameProgress.soccer.stage){
    const c=this.data.config.minigames.soccer,state=this.engine.state,ctx={...gameContext(this.engine,this.data.config.minigames,this.now(),'soccer',stage),state},lm=leagueMatch(c,stage),cards=rosterCards(c,soccerTeam(ctx,c),state.soccerCard,lm.leagues?lm.tuning:stage,lm.difficulty||state.soccerCard.difficulty),dialog=this.modal('soccer.rosters','soccer.rostersHint');
    dialog.dataset.rosters='true';const choose=el('select');choose.setAttribute('aria-label',this.t('minigame.stages'));for(let i=1;i<=c.levels.length;i++){const option=el('option','',this.t('minigame.stage',{stage:i}));option.value=i;option.selected=i===stage;choose.append(option);}choose.onchange=()=>this.rosters(Number(choose.value));dialog.append(choose);
    for(const team of [0,1]){dialog.append(el('h3','',this.t(team?'soccer.awayCards':'soccer.homeCards')));const grid=el('div','soccer-roster-grid');for(const card of cards.filter(p=>p.team===team))grid.append(rosterCard(card,this.t));dialog.append(grid);}dialog.append(button(this.t('soccer.editTeam'),'soccer-edit-team',()=>this.team()));
  }
  confirmMapExit(){
    const dialog=this.ui.openModal('soccer.exitIsland','soccer.exitIslandHint');dialog.dataset.mapExit='true';
    const stay=()=>{this.ui.closeModal();this.navigation.stayOnMap();};
    dialog.querySelector('[data-action=close-modal]').onclick=stay;
    const primary=button(this.t('game.stay'),'map-stay',stay,'primary-button');
    dialog.append(primary,button(this.t('game.leave'),'map-exit',()=>this.navigation.exitIsland()));queueMicrotask(()=>primary.focus());
    this.ui.modalCleanup=()=>this.navigation.stayOnMap();
  }
  training(){
    if(this.engine.isMinigameActive()){this.ui.toast('reason.gameBusy');return;}
    if(this.requireBuilding('soccer'))return;
    const dialog=this.modal('soccer.training','soccer.training.hint');dialog.dataset.soccerTraining='true';
    const c=this.data.config.minigames.soccer,state=this.engine.state,r=state.soccerRoster,player=r.players[r.role==='keeper'?2:0];
    dialog.append(playerCard(state,c,this.t));
    const grid=el('div','soccer-drill-choices');
    for(const kind of ['targets','penalties','cones']){const key=kind==='cones'?'pass':'shot',progress=el('progress');progress.max=c.training.pointsPerAttribute;progress.value=player.points[key];progress.setAttribute('aria-label',this.t('soccer.stat.'+key));const row=el('article','');row.append(button(this.t('soccer.drill.'+kind),'soccer-drill',()=>this.launch('soccer',undefined,1,kind),'primary-button'),el('p','',this.t('soccer.practice.progress',{attribute:this.t('soccer.stat.'+key),points:player.points[key],total:c.training.pointsPerAttribute})),progress);row.firstChild.dataset.drill=kind;grid.append(row);}
    dialog.append(grid,el('p','',this.t('soccer.practice.daily',{cap:c.training.dailyCap})),button(this.t('minigame.stages'),'training-stages',()=>this.stages('soccer')));
  }

  menu() {
    const dialog=this.modal('minigame.title','minigame.subtitle');dialog.dataset.gameLibrary='true';
    const heading=dialog.querySelector?.('h2'),subtitle=dialog.querySelector?.('.modal-subtitle');
    if(heading)heading.textContent='משחקי העיר';if(subtitle)subtitle.textContent=readableCopy('chooseGame','בחרו משחק כדי להתחיל.');
    const cards=el('div','adventure-game-grid');cards.setAttribute('aria-label','משחקי העיר');
    // The newest game leads the list with a badge, so a phone shows it without scrolling.
    const games=this.enabledGames(),ordered=[...games.filter(g=>gameArtwork(g.id).isNew),...games.filter(g=>!gameArtwork(g.id).isNew)];
    for(const game of ordered){
      const card=el('article','adventure-game-card');card.dataset.game=game.id;
      if(gameArtwork(game.id).isNew){card.dataset.new='true';card.append(el('span','adventure-new','חדש'));}
      card.append(gameEmblem(game.id),el('p','adventure-game-category',gameArtwork(game.id).category),el('h3','',this.t(game.title)));
      const enter=button('כניסה','game-enter',()=>this.gameHome(game.id),'adventure-enter');enter.dataset.gameId=game.id;enter.setAttribute('aria-label','כניסה · '+this.t(game.title));card.append(enter);cards.append(card);
    }
    dialog.append(cards,offlinePanel({save:()=>this.engine.save(),inGame:()=>this.engine.isMinigameActive()}));
  }
  gameHome(id){
    if(this.data?.config?.minigames?.[id]?.embeddedCampaign){
      return kidUx('005')?this.start(id,undefined,1):this.launch(id,undefined,1);
    }
    const game=this.engine.registry.minigames.get(id),art=gameArtwork(id),dialog=this.modal(game.title,'minigame.subtitle');dialog.dataset.gameHome=id;
    const subtitle=dialog.querySelector?.('.modal-subtitle');if(subtitle)subtitle.textContent=id==='alpineRush'&&alpineRunnerEnabled()?this.t('minigame.alpineRush.runner.description'):art.description;
    const hero=el('div','adventure-game-hero'),opening=kitIntro(id);
    // The kit's opening card leads the game's home screen; the captured frame stays as the fallback and in the library.
    if(opening){const card=el('div','island-kit ik-opening ik-enter');card.dataset.scene=id;opening.onerror=()=>{card.replaceWith(gameEmblem(id));};card.append(opening);hero.append(card);}else hero.append(gameEmblem(id));
    hero.append(el('p','adventure-game-category',art.category));dialog.append(hero);
    const actions=el('div','adventure-home-actions');
    actions.append(kitPrimary(this.playButton(id,'game-play',()=>this.stages(id))),button(readableCopy('help','איך לשחק'),'game-help',()=>this.intro(id)),button('שדרוגים','equipment-shop',()=>this.gameUpgrades(id)));
    if(howToOn()&&hasHowTo(id))actions.append(this.howToReplay(id));
    if(id==='fireRescue')fireBonusHome(this,actions); // 13/11/2026 fire v23: water targets and inside the building (`?fireTargets=0`, `?fireInterior=0`)
    dialog.append(actions,button(readableCopy('library','כל המשחקים'),'game-library-back',()=>this.menu(),'adventure-back'));
  }
  gameUpgrades(id){
    if(id==='islandRacing'&&this.racingLeagueOnly())return this.racingLeagueScreen('shop');
    const game=this.engine.registry.minigames.get(id),dialog=this.modal(game.title,'equipment.hint');dialog.dataset.gameUpgrades=id;
    const level=this.engine.state.minigameLevels[id],next=this.data.config.minigameLevels[id]?.[level];
    dialog.append(gameEmblem(id),el('p','',this.t('minigame.level',{level,difficulty:gameContext(this.engine,this.data.config.minigames,this.now(),id).level})));
    const upgrade=button(next?this.t('minigame.upgrade',{cost:next.cost}):this.t('app.maxLevel'),'game-upgrade',()=>{const result=this.activity.upgrade(id);if(result.ok)this.gameUpgrades(id);else this.ui.result(result);},'primary-button');upgrade.disabled=!next;
    dialog.append(upgrade,button(this.t('equipment.shop'),'equipment-shop',()=>this.equipment(id)),button('חזרה למשחק','game-home-back',()=>this.gameHome(id)));
    if(id==='soccer')dialog.append(button(this.t('soccer.training'),'soccer-training',()=>this.training()));
  }
  equipment(id) {
    if(id==='islandRacing'&&this.racingLeagueOnly())return this.racingLeagueScreen('shop');
    if(id==='navalDuel')return this.stages(id);
    const game=this.engine.registry.minigames.get(id),dialog=this.modal(game.title,'equipment.hint');dialog.dataset.equipment=id;
    dialog.append(el('p','',this.t('minigame.totalStars',{stars:this.engine.state.minigameProgress[id].stars.reduce((sum,n)=>sum+n,0)})));
    const list=el('div','equipment-list');
    for(const [key,track]of Object.entries(this.data.config.minigames[id].equipment)){
      const rank=this.engine.state.minigameEquipment[id][key],offer=equipmentOffer(this.engine.state,this.data,id,key),row=el('article','equipment-row');
      const title=this.t(track.title),hasUpgrade=offer.cost!==undefined;
      const price=hasUpgrade?offer.cost.toLocaleString('he-IL'):undefined;
      const buy=button(this.t(hasUpgrade?'equipment.buyShort':'equipment.ownedShort',{cost:price}),'equipment-buy',()=>{
        const result=this.activity.upgrade(id,key);if(result.ok){this.equipment(id);this.ui.toast('equipment.bought');}else this.ui.result(result);
      });
      buy.setAttribute('aria-label',this.t(hasUpgrade?'equipment.buy':'equipment.owned',{title,level:offer.rank??rank,cost:price}));
      buy.dataset.track=key;buy.disabled=!offer.ok;
      row.append(el('h3','',this.t('equipment.nameRank',{title,level:rank})),buy,el('p','',this.t(track.description)));
      if(!offer.ok&&offer.reason==='reason.money')row.append(el('p','',this.t(offer.reason)));
      if(offer.stars>this.engine.state.minigameProgress[id].stars.reduce((sum,n)=>sum+n,0))row.append(el('p','',this.t('equipment.locked',{stars:offer.stars})));
      list.append(row);
    }
    dialog.append(list,this.playButton(id,'equipment-play',()=>this.stages(id)));
  }
  certificateCard(c,stage){
    const card=el('article','fire-certificate'),stars=el('strong','certificate-stars');
    card.dataset.certificate=String(stage);
    stars.append(kitRating(c.stars,{label:this.t('minigame.stageStars',{stage,stars:c.stars}),size:28}));
    card.append(el('h3','',this.t('fire.certificate')),el('p','',this.t('fire.certificateName',{name:this.engine.state.avatar.name||this.t(this.engine.state.avatar.nameId)})),el('p','',this.t('minigame.stage',{stage})),stars);
    // A credited rescue bit on a stage with no citizens identifies a saved
    // completion star, even when its owner reopens the collection without the flag.
    const noRescueGoal=this.data.config.minigames.fireRescue.levels[stage-1]?.rescueCount===0;
    for(const key of ['fast','rescue','careful']){
      let label='fire.'+key;
      if(key==='rescue'&&noRescueGoal){
        if(c.rescue)label='fire.completedWithoutRescue';
        else if(fireCertificateBalanceEnabled())label='fire.noRescueGoal';
      }
      card.append(el('p',c[key]?'earned':'',this.t(label)));
    }
    return card;
  }
  certificates(){const dialog=this.modal('fire.certificates','minigame.progressHint');let count=0;for(const [i,c]of this.engine.state.fireCertificates.entries())if(c){dialog.append(this.certificateCard(c,i+1));count++;}if(!count)dialog.append(el('p','',this.t('fire.noCertificates')));dialog.append(this.playButton('fireRescue','certificate-play',()=>this.stages('fireRescue')));}
  hangar(){
    const dialog=this.modal('hangar.title','hangar.hint'),h=this.engine.state.hangar,c=this.data.config.minigames.alienDefense,canvas=el('canvas','hangar-preview');dialog.dataset.hangar='true';canvas.width=canvas.height=c.hangar.previewSize;
    const preview=hangarPreview(canvas,c,c.hangar.paints[h.paint]),cleanup=this.ui.modalCleanup;this.ui.modalCleanup=()=>{preview.dispose();cleanup?.();};
    dialog.append(canvas,el('p','',this.t('hangar.stats',{damage:h.damage,coins:h.coins,credits:h.credits})));const actions=el('div','hangar-actions');
    for(const key of ['repair','upgrade','paint']){const choose=button(this.t('hangar.'+key),'hangar-'+key,()=>{if(key==='upgrade'){choices.hidden=false;return;}if(hangarAction(h,key,c.hangar)){this.engine.save();this.hangar();}});if(key==='repair')choose.disabled=!h.damage||h.coins<h.damage*c.hangar.repairCost;actions.append(choose);}
    const choices=el('div','hangar-choices');choices.hidden=true;for(const key of ['rapid','shield']){const choose=button(this.t('hangar.'+key),'hangar-'+key,()=>{if(hangarAction(h,key,c.hangar)){this.engine.save();this.hangar();}});choose.disabled=!h.credits||h[key]>=c.hangar.maxRank;choices.append(choose);}dialog.append(actions,choices,this.playButton('alienDefense','hangar-play',()=>this.stages('alienDefense')));
  }
  /** Three leagues of five matches. Chips switch between opened leagues; only one
   * league's five matches are on screen. Saved progress keeps its 30-stage arrays. */
  soccerLeague(id,p){
    const c=this.data.config.minigames.soccer,L=c.league,per=L.matchesPerLeague,total=L.leagues.length*per,reached=Math.min(total,p.stage);
    // v25.5 open stages: every league and match can be picked; the league the progress reached is still the one shown first. Early stars come from beside the save.
    const openAll=openStagesOn(),early=this.engine.openStages?.stars(id)||{},open=openAll?total:reached;
    const current=Math.floor((open-1)/per);let shown=Number.isInteger(this.soccerLeagueShown)&&this.soccerLeagueShown<=current?this.soccerLeagueShown:Math.floor((reached-1)/per);
    const box=el('section','soccer-league');box.dataset.league=String(shown+1);
    const chips=el('div','soccer-league-chips');chips.setAttribute('role','tablist');
    L.leagues.forEach((row,i)=>{const done=p.stars.slice(i*per,i*per+per).every(n=>n>0),locked=i>current;
      const chip=kitStageLabel(button('','soccer-league-chip',()=>{this.soccerLeagueShown=i;this.stages(id);}),this.t(row.nameId),{locked,done:!locked&&done,stars:null});
      chip.classList.add('soccer-league-chip');chip.dataset.league=String(i+1);chip.disabled=locked;chip.setAttribute('role','tab');chip.setAttribute('aria-selected',String(i===shown));chips.append(chip);});
    const matches=el('div','stage-map soccer-league-matches');
    for(let m=1;m<=per;m++){const stage=shown*per+m,stars=Math.max(p.stars[stage-1]||0,early[stage]||0),locked=stage>open;
      const node=kitStageLabel(button('','stage-play',()=>this.start(id,undefined,stage)),this.t('soccer.league.match',{match:m}),{locked,stars});
      node.dataset.stage=String(stage);node.disabled=locked;node.setAttribute('aria-label',this.t(locked?'minigame.stageLocked':'minigame.stageStars',{stage,stars}));matches.append(node);}
    box.append(chips,matches);
    if(p.stars.slice(0,total).every(n=>n>0))box.append(el('p','soccer-league-champion',this.t('soccer.league.champion')));
    return box;
  }
  stages(id) {
    if(this.data.config.minigames[id]?.embeddedCampaign)return this.launch(id,undefined,1);
    if(this.requireBuilding(id))return;
    const game=this.engine.registry.minigames.get(id),p=this.engine.state.minigameProgress[id];
    const outer=this.modal(game.title,'minigame.progressHint');outer.dataset.stageMap=id;let dialog=outer;
    if(openStagesOn()){const hint=outer.querySelector?.('.modal-subtitle');if(hint)hint.textContent='כל השלבים פתוחים. בוחרים שלב ומשחקים.';}
    // Racing is a league now (racing-v11): no level or stage picker. The saved stages stay in the save untouched; ?racingLevels=1 shows the old map again.
    if(id==='islandRacing'&&this.racingLeagueOnly()&&!openStagesOn()){this.racingLeagueCard(outer);outer.append(button('חזרה למשחק','game-home-back',()=>this.gameHome(id),'adventure-back'));return;}
    let clubLayout;
    // basketball: one card and one button; the club, the stages and the stars fold away
    if(id==='streetSlam'&&this.engine.hoops){
      const play=()=>this.start(id,undefined,p.stage);play.refresh=()=>this.stages(id);
      const more=el('details','hoops-more');more.dataset.hoopsMore='true';more.append(el('summary','',this.t('hoops.start.manage')));
      clubLayout=prepareHoopsClubLayout(outer);
      if(clubLayout)more.firstElementChild.textContent='ניהול הקבוצה';
      (clubLayout?.scroll||outer).append(hoopsStartCard({engine:this.engine,t:this.t,play,actionBar:clubLayout?.actions}),more);dialog=more;
    }
    if(id==='fireRescue')dialog.append(button(this.t('fire.certificates'),'open-certificates',()=>this.certificates()));if(id==='alienDefense')dialog.append(button(this.t('hangar.title'),'open-hangar',()=>this.hangar()));
    dialog.append(el('p','',this.t('minigame.totalStars',{stars:p.stars.reduce((sum,n)=>sum+n,0)})));
    if(id==='streetSlam'&&this.engine.hoops)dialog.append(hoopsClubPanel({engine:this.engine,t:this.t,refresh:()=>this.stages(id),result:r=>this.ui.result(r)}));
    if(id==='navalDuel')dialog.append(navalUpgradePanel({engine:this.engine,activity:this.activity,data:this.data,t:this.t,refresh:()=>this.stages(id)}));
    if(id==='tennis'){const choices=el('fieldset','soccer-difficulties');choices.append(el('legend','',this.t('soccer.difficulty')));for(const key of Object.keys(this.data.config.minigames.tennis.difficulties)){const choose=button(this.t('soccer.difficulty.'+key),'tennis-difficulty',()=>{const r=this.engine.setTennisDifficulty(key);if(r.ok)this.stages(id);else this.ui.result(r);});choose.dataset.difficulty=key;choose.setAttribute('aria-pressed',String(this.engine.state.tennisDifficulty===key));choices.append(choose);}dialog.append(choices);}
    if(id==='soccer'){
      dialog.append(playerCard(this.engine.state,this.data.config.minigames.soccer,this.t));
      const choices=el('fieldset','soccer-difficulties');choices.append(el('legend','',this.t('soccer.difficulty')));
      // League ladder (29/10/2026): no difficulty or keeper choice; the league is the difficulty.
      const league=this.data.config.minigames.soccer.league;
      if(league?.leagues?.length){dialog.append(this.soccerLeague(id,p),button(this.t('soccer.training'),'soccer-training',()=>this.training()),button(this.t('soccer.rosters'),'soccer-rosters',()=>this.rosters()));}
      else{
      for(const key of Object.keys(this.data.config.minigames.soccer.difficulties)){
        const choose=button(this.t(`soccer.difficulty.${key}`),'soccer-difficulty',()=>{const r=this.engine.setSoccerDifficulty(key);if(r.ok)this.stages(id);else this.ui.result(r);});choose.dataset.difficulty=key;choose.setAttribute('aria-pressed',String(this.engine.state.soccerCard.difficulty===key));choices.append(choose);
      }dialog.append(choices,button(this.t('soccer.training'),'soccer-training',()=>this.training()),button(this.t('soccer.rosters'),'soccer-rosters',()=>this.rosters()));
      const roles=el('fieldset','soccer-role-choice');roles.append(el('legend','',this.t('soccer.chooseRole')));for(const role of ['field','keeper']){const choice=button(this.t('soccer.playRole.'+role),'soccer-role',()=>{this.engine.setSoccerRole(role);this.stages(id);});choice.dataset.role=role;choice.setAttribute('aria-pressed',String(this.engine.state.soccerRoster.role===role));roles.append(choice);}dialog.append(roles);
      }
    }
    if(id==='islandRacing'&&this.leagueOn())this.racingLeagueCard(outer);
    if(id==='alpineRush'&&this.alpineLeagueOn())this.alpineLeagueCard(outer);
    for(const bonus of this.data.config.minigames.starBonuses)dialog.append(el('p','',this.t('minigame.starBonus',{stars:bonus.stars,level:bonus.upgradeLevel})));
    if(id==='soccer'&&this.data.config.minigames.soccer.league?.leagues?.length){outer.append(button('חזרה למשחק','game-home-back',()=>this.gameHome(id),'adventure-back'));return;}
    const map=el('div','stage-map'),runner=id==='alpineRush'&&alpineRunnerEnabled();
    // v25.5 open stages (`?openStages=0` restores the locks): every stage is a button; stars of early stages are read from beside the save.
    const openAll=openStagesOn(),early=this.engine.openStages?.stars(id)||{};map.dataset.openStages=String(openAll);
    p.stars.forEach((saved,i)=>{
      const stage=i+1,locked=!openAll&&stage>p.stage,stars=Math.max(saved,early[stage]||0);
      const node=kitStageLabel(button('','stage-play',()=>this.start(id,undefined,stage)),this.t('minigame.stage',{stage}),{locked,stars});
      node.title=runner?this.t(`minigame.alpineRush.runner.stage.${stage}`,{distance:alpineRunnerGoals(stage)[0]}):this.t(this.data.config.minigames[id].levels[i].feature);if(id==='islandRacing')node.title=racingStageFeature(stage,node.title);node.append(el('small','stage-feature',node.title));node.dataset.stage=stage;node.disabled=locked;node.setAttribute('aria-label',this.t(locked?'minigame.stageLocked':'minigame.stageStars',{stage,stars}));map.append(node);
    });dialog.append(map);if(id==='fireRescue')fireBonusMap(this,dialog);(clubLayout?.actions||outer).append(button('חזרה למשחק','game-home-back',()=>this.gameHome(id),'adventure-back'));
  }
  autoLaunch(choice) {
    if(this.requireDaily(choice.gameId)){this.activity.cancel(choice.eventId);return;}
    this.eventOpen=false;
    const highest=this.engine.state.minigameProgress[choice.gameId].stage;
    const stage=Math.max(1,Math.min(highest,highest+this.data.config.events.eventStageOffset));
    // Keep the event reservation when the first visit uses the illustrated guide.
    if(kidUx('005')&&!this.engine.state.instructionsSeen.includes(choice.gameId)){
      this.intro(choice.gameId,choice.eventId,stage);
      return;
    }
    this.launch(choice.gameId,choice.eventId,stage);
  }
  narrateHelp(id,rescue) {for(const key of helpKeys(id,rescue)){this.engine.narration.announce(key);this.ui.narrate(key);}}
  helpLines(id,rescue) {
    const lines=el('div','game-help-lines'),keys=helpKeys(id,rescue);
    const leagueHelp=kidUx('015')&&id==='soccer'&&this.data.config.minigames.soccer.league?.leagues?.length;
    if(leagueHelp)lines.dataset.kidUxSoccerLeagueHelp='';
    keys.forEach((key,i)=>{
      const copy=leagueHelp&&i===2
        ?'בְּמַפַּת הַלִּיגָה בּוֹחֲרִים מִשְׂחָק פָּתוּחַ. אֶפְשָׁר לְהִתְאַמֵּן בְּ״אִמּוּן שַׂחְקָן״ וּלְהַכִּיר אֶת הַשַּׂחְקָנִים בְּכַרְטִיסֵי הַקְּבוּצוֹת.'
        :this.t(key);
      lines.append(el('p','',copy));
    });
    return lines;
  }
  /** Quiet game screens (?quietUi=0): what left the playing screen is written on the opening card, under the help lines. */
  quietHelp(id,rescue) {
    const line=quietHelpLine(id==='alpineRush'&&!rescue?.alpineLeague&&alpineRunnerEnabled()?'alpineRunner':id);
    if(!line)return '';
    const p=el('p','quiet-help-line',line);p.dataset.quietHelp='';p.style.cssText='margin:8px 0;font-size:14px;line-height:1.45';return p;
  }
  soccerHandedness(id='soccer'){
    const c=this.data.config.minigames[id].controls,label=el('label','soccer-hand-setting'),toggle=el('input'),text=el('span');toggle.type='checkbox';toggle.setAttribute('role','switch');toggle.dataset.action=id+'-hand';
    let right=c.rightHanded;try{const saved=localStorage.getItem(c.handednessKey);if(saved!==null)right=saved==='right';}catch{}
    const render=()=>{toggle.checked=right;text.textContent=this.t(right?'soccer.leftStick':'soccer.rightStick');};
    toggle.onchange=()=>{right=toggle.checked;try{localStorage.setItem(c.handednessKey,right?'right':'left');}catch{}render();};render();label.append(toggle,text);return label;
  }
  intro(id,eventId,stage,rescue) {
    if(id==='navalDuel')ensureNavalTheme();
    const game=this.engine.registry.minigames.get(id),dialog=this.modal(game.title,'minigame.subtitle',eventId);
    dialog.dataset.intro=id;
    const play=this.playButton(id,'game-understood',()=>{
      this.activity.instructions(id);
      this.launch(id,eventId,stage,undefined,rescue);
    });
    // ?hebrewCopy=1: "מתחילים" on the opening button only when it starts the game (a locked or stage-choosing button keeps its own text)
    const startCopy=readableCopy('start',null);if(startCopy&&play.textContent===this.t('minigame.play'))play.textContent=startCopy;
    const again=button(this.t('minigame.helpAgain'),'game-help-again',()=>this.narrateHelp(id,rescue));
    // The illustrated guide shows the ski race; the three-lane runner has its own written help.
    const runnerIntro=id==='alpineRush'&&!rescue?.alpineLeague&&alpineRunnerEnabled();
    const guide=kidUx('005')&&!runnerIntro?gameGuide(id):null;
    if(guide){
      dialog.dataset.kidUxHelp='';
      const details=el('details','kid-ux-intro-details');
      details.append(el('summary','','הוראות נוספות'),this.helpLines(id,rescue),this.quietHelp(id,rescue));
      const actions=el('div','kid-ux-intro-actions');
      actions.append(play,again);
      if(howToOn()&&hasHowTo(id))actions.append(this.howToReplay(id));
      dialog.append(guide.node,details,actions);
    }else{
      const opening=kitIntro(id);
      if(opening){
        const card=el('div','island-kit ik-opening ik-opening-small');
        card.append(opening);dialog.append(card);
      }
      dialog.append(this.helpLines(id,rescue),this.quietHelp(id,rescue),play,again);
      if(howToOn()&&hasHowTo(id))dialog.append(this.howToReplay(id));
    }
    if(kidUx('006')){
      const stop=helpReplay({
        dialog,gameId:id,guide,play,again,
        isMuted:()=>this.sound.muted,
        readText:()=>[...dialog.querySelectorAll('.game-help-lines p')].map(line=>line.textContent).join(' '),
      });
      const cleanup=this.ui.modalCleanup;
      this.stopHelp=stop;
      this.ui.modalCleanup=()=>{
        stop();
        this.stopHelp=null;
        cleanup();
      };
    }else{
      this.narrateHelp(id,rescue);
    }
  }
  start(id,eventId,stage) {
    if(this.requireBuilding(id))return;
    if(!this.engine.state.instructionsSeen.includes(id))this.intro(id,eventId,stage);else this.launch(id,eventId,stage);
  }
  /** How-to demos without words (ui/how-to.mjs, ?howTo=0 off): before a stage whose demos were not seen yet, a looping
   * demo player covers the screen and the game launches when it ends or is skipped. Not for restarts, drills or fire bonus modes. */
  howToBefore(id,eventId,stageNumber,drill,rescue){
    if(!howToOn()||drill||rescue?.attempts||rescue?.howToDone)return false;
    const league=Boolean(rescue?.alpineLeague);
    const stage=league?rescue.alpineLeague:rescue?.league?1:(stageNumber??this.engine.state.minigameProgress?.[id]?.stage??1);
    const {ids,key}=howToGate(id,stage,{league});
    if(!ids.length)return false;
    markHowToSeen(key);
    this.stopHelp?.();this.stopHelp=null;
    this.howToShown=showHowTo({root:this.ui.modalRoot,ids,onDone:()=>{this.howToShown=null;this.launch(id,eventId,stageNumber,drill,{...rescue,howToDone:true});}});
    return true;
  }
  howToReplay(id){return howToButton(id,()=>{this.howToShown?.close?.();this.howToShown=showHowTo({root:this.ui.modalRoot,ids:howToAll(id),replay:true,onDone:()=>{this.howToShown=null;}});});}
  launch(id,eventId,stageNumber,drill,rescue={attempts:0,lite:false}) {
    if(id==='navalDuel')ensureNavalTheme();
    // The outcome of the last launch, read by the simple city (v25.13): a refusal that opened another screen counts as redirected.
    this.lastLaunch={ok:false,reason:'reason.locked',redirected:true};
    if(this.requireBuilding(id))return;
    if(this.howToBefore(id,eventId,stageNumber,drill,rescue))return;
    // Switching from instructions must retain the event's playing state.
    this.stopHelp?.();
    this.stopHelp=null;
    this.ui.modalCleanup=null;
    const game=this.engine.registry.minigames.get(id),dialog=this.modal(game.title,'minigame.subtitle',eventId);
    dialog.classList.add('game-screen');dialog.dataset.game=id;
    const close=dialog.querySelector('[data-action="close-modal"]');close.remove();
    const header=el('header','game-header'),heading=dialog.querySelector('h2');
    dialog.querySelector('.modal-subtitle').remove();
    const pause=button(this.t('game.pause'),'game-pause',()=>{},'secondary-button game-pause');pause.setAttribute('aria-label',this.t('game.pause'));header.append(heading,dialog.querySelector('.sound-toggle'),pause);
    const status=el('p','game-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const stage=el('div','game-stage'),canvas=el('canvas','minigame-canvas');canvas.setAttribute('aria-label',this.t(game.title));canvas.tabIndex=0;stage.append(canvas);
    const controls=el('div','game-controls'),balance=this.data.config.minigames[id];
    const control=(key,label)=>{const node=button(label,`control-${key}`,()=>{});node.dataset.gameControl=key;return node;};
    let gauges,turnLabel,novaButton,spreadButton,ammoButtons,fleetMeters,upgradePanel,upgradeButtons,warning;let fireSummary,racingSummary,alpineSummary;
    if(id==='alienDefense'){upgradePanel=el('div','game-upgrade-panel');upgradePanel.hidden=true;upgradePanel.setAttribute('role','group');upgradePanel.setAttribute('aria-label',this.t('minigame.chooseUpgrade'));upgradePanel.append(el('h3','',this.t('minigame.chooseUpgrade')));upgradeButtons=Array.from({length:balance.campaign.choiceCount},()=>button('','run-upgrade',()=>{}));upgradePanel.append(...upgradeButtons);stage.append(upgradePanel);spreadButton=control('spread',this.t('minigame.spreadReady'));controls.append(spreadButton);novaButton=control('nova',this.t('minigame.nova'));novaButton.prepend(gameIcon('nova'));novaButton.title=this.t('minigame.novaHint');const zone=el('div','soccer-stick-zone'),stick=el('div','soccer-joystick'),knob=el('span','soccer-knob');stick.id='joystick';knob.id='knob';stick.append(knob);zone.append(stick);const fire=control('fire',this.t('minigame.fire'));fire.id='shoot';novaButton.id='pass';spreadButton.id='sprint';controls.append(zone,fire,novaButton);}
    if(id==='fireRescue') {
      const zone=el('div','soccer-stick-zone'),stick=el('div','soccer-joystick'),knob=el('span','soccer-knob');stick.id='joystick';knob.id='knob';stick.append(knob);zone.append(stick);controls.append(zone);gauges={};for(const key of ['water','pressure']){const label=el('label','game-gauge',this.t(`minigame.${key}`)),meter=el('progress');meter.max=1;meter.value=1;label.append(meter);controls.append(label);gauges[key]=meter;}
      const refill=control('refill',this.t('minigame.refill')),pump=control('charge',this.t('minigame.charge'));refill.prepend(gameIcon('tap'));pump.prepend(gameIcon('pump'));const rescue=control('rescue',this.t('minigame.rescue')),spray=control('fire',this.t('minigame.spray'));rescue.id='pass';spray.id='shoot';rescue.prepend(gameIcon('ladder'));controls.append(spray,refill,pump,rescue);
    }
    if(id==='navalDuel') {
      const zone=el('div','naval-stick-zone soccer-stick-zone'),stick=el('div','naval-stick soccer-joystick'),knob=el('span','naval-knob soccer-knob');stick.id='joystick';knob.id='knob';stick.hidden=true;stick.append(knob);zone.append(stick);controls.append(zone);const fire=control('fire',this.t('minigame.launch'));fire.id='shoot';fire.prepend(gameIcon('cannon'));controls.append(fire);
      const rack=el('div','ammo-rack');ammoButtons=balance.ammo.map((ammo,i)=>{const node=control('ammo-select','');node.append(gameIcon(['shell','double','torpedo','absorb','cannon','ladder'][i]),el('span','ammo-copy'));node.dataset.ammoIndex=i;node.setAttribute('aria-label',this.t(ammo.title));node.setAttribute('aria-pressed',String(i===0));rack.append(node);return node;});controls.append(rack);
      fleetMeters={};for(const [key,title]of [['player','minigame.fleet'],['enemy','minigame.enemyFleet']]){const label=el('label','game-gauge',this.t(title)),meter=el('progress');meter.max=1;meter.value=1;label.append(meter);controls.append(label);fleetMeters[key]=meter;}turnLabel=el('p','game-turn');controls.append(turnLabel);
    }
    warning=el('p','game-warning');warning.hidden=true;warning.setAttribute('role','alert');stage.append(warning);
    dialog.replaceChildren(header,status,stage,controls);
    this.ui.view.paused=true;
    const context=gameContext(this.engine,this.data.config.minigames,this.now(),id,stageNumber);
    // simple city (`?simpleCity=1`, ui/simple-city.mjs): the session skips its own opening stop; a session-only easy preset for tennis and hoops
    const simple=Boolean(rescue.simple);if(simple){context.simpleCity=true;if(rescue.simpleDifficulty)context.simpleDifficulty=rescue.simpleDifficulty;dialog.dataset.simpleCity='';}
    if(simple && this.ballModes && !drill){
      const mode=this.ballModes(id,dialog);
      if(mode){
        context.ballPlay=mode;
        context.simpleDifficulty=mode.difficulty;
      }
    }
    if(id==='soccer'&&drill){context.drill=drill;dialog.dataset.drill=drill;}
    if(id==='fireRescue'&&drill?.fireMode){context.fireMode=drill.fireMode;context.fireBonusLevel=drill.level;dialog.dataset.fireBonus=drill.fireMode;}
    if(id==='navalDuel')context.previousFleet=this.lastNavalFleet;
    if(id==='fireRescue')controls.querySelector('[data-game-control=rescue]').disabled=context.level<3;
    heading.textContent=balance.embeddedCampaign?this.t(game.title):context.fireMode?fireBonusHeading(this,drill):this.t('minigame.stageTitle',{title:this.t(game.title),stage:context.level});
    dialog.dataset.stage=context.level;
    this.navigation.game();
    this.shell=new GameShell({dialog,stage,controls,pauseButton:pause,sound:this.sound,t:this.t,onExit:()=>this.ui.closeModal(),landscape:gamePresentation(this.data.config,id).orientation==='landscape'});
    if(context.ballPlay)this.shell.ballPlay=context.ballPlay;
    const eventBonuses=eventId?this.activity.bonuses():{};
    // Progress board (assets/progress-board-v1, `?progressBoard=0` leaves this hook unset): one record per finished run the child really played.
    const progressRun=this.onProgressResult?{runId:globalThis.crypto?.randomUUID?.()??`${this.now()}-${Math.random().toString(36).slice(2)}`,played:false}:null;
    if(progressRun){const remember=event=>{if(event.isTrusted)progressRun.played=true;};stage.addEventListener('pointerdown',remember,{passive:true});controls.addEventListener('pointerdown',remember,{passive:true});canvas.addEventListener('keydown',event=>{if(!['Tab','Escape'].includes(event.key))remember(event);});}
    if(rescue.lite||isLowQuality())context.lite=true;
    if(rescue.league&&id==='islandRacing'){context.league=true;const next=this.engine.racingLeague.next();if(next){heading.textContent=`ליגה · מרוץ ${next.race+1}${next.total?` מתוך ${next.total}`:''} · ${next.track}${next.tags?.length?' · '+next.tags.join(' · '):''}`;dialog.dataset.stage=next.stage;dialog.dataset.league='true';}}
    // Ski league (v23): league stage n runs as game stage 3 + n; the engine builds the run from the league, not from the stage map.
    if(rescue.alpineLeague&&id==='alpineRush'){context.alpineLeague=rescue.alpineLeague;const s=this.engine.alpineLeague?.stage(rescue.alpineLeague);if(s){heading.textContent=`ליגת הסקי · שלב ${s.number} · ${s.name}`;dialog.dataset.stage=s.number;dialog.dataset.alpineLeague=String(s.n);}}
    const response=this.engine.startMinigame(id,{...context,bonuses:{...context.bonuses,...eventBonuses},config:this.data.config.minigames,canvas,controls,status,dialog,gauges,warning,turnLabel,novaButton,spreadButton,ammoButtons,fleetMeters,upgradePanel,upgradeButtons,gameId:id,t:this.t,sound:event=>this.sound.play(event),onUpgrade:ranks=>this.saveAlienUpgrades(ranks),
      onFireSummary:summary=>{fireSummary=summary;},onRacingSummary:summary=>{racingSummary=summary;},onAlpineSummary:summary=>{alpineSummary=summary;},onError:reason=>this.ui.toast(reason),
      onFinish:result=>{
        this.current=null;
        this.shell?.dispose();this.shell=null;
        if(result.cancelled){if(!this.closing)this.ui.closeModal();return;}
        const fireCall=progressRun&&eventId&&this.engine.state.events.active?.id===eventId&&this.engine.state.events.active.typeId==='fire';
        const resolved=eventId?this.activity.resolve(eventId,result):null;
        this.showResult(id,eventId,result,fireSummary,racingSummary,alpineSummary,simple);
        // ?simpleCityV2=1: the child's v2 result screen has no progress-board ribbon (adult, event and flag-off paths keep it)
        if(progressRun&&!(simple&&!eventId&&this.simpleCityV2))this.onProgressResult({...progressRun,gameId:id,eventId,result,fireSummary,at:this.now(),resolvedFireEvent:Boolean(fireCall&&resolved?.ok),drillAttempts:this.data.config.minigames.soccer.training.drillAttempts,tennisDifficulty:this.engine.state.tennisDifficulty,equipmentLevel:context.upgradeLevel,hoopsProfile:this.engine.state.hoops?.profile},this.progressTarget(id,result));
      }
    });
    if(!response.ok){this.ui.closeModal();this.ui.result(response);this.lastLaunch=response;return response;}
    this.current=response;if(id==='navalDuel')this.lastNavalFleet=response.session.snapshot.composition;
    this.shell.bind(response.session);
    // ?simpleCityV2=1: the embedded boar campaign settles its own save, then the same v2 result screen is shown
    if(simple&&id==='boarDefense'&&this.simpleCityV2){const frame=dialog.querySelector('iframe.boar-game-frame');if(frame)this.simpleCityV2.watchSimpleBoarResult(this,frame);}
    if(RESCUE_GAMES[id]){this.rescueWatch?.stop();this.rescueWatch=watchLoading({session:response.session,dialog,t:this.t,attempts:rescue.attempts,autoLite:!rescue.lite&&rescue.attempts===0,
      onRestart:()=>this.rescueRestart({id,eventId,stageNumber,drill,rescue},'restart'),onLite:()=>this.rescueRestart({id,eventId,stageNumber,drill,rescue},'lite'),onClear:()=>this.rescueRestart({id,eventId,stageNumber,drill,rescue},'clear'),
      onReady:()=>{this.fpsStop?.();this.fpsStop=sampleGameFps();},
      onBack:()=>{this.ui.closeModal();this.menu();}});}
    if(id==='navalDuel')status.textContent=this.t('minigame.aimCircle');
    canvas.focus();
    this.lastLaunch={ok:true};
    return {ok:true};
  }
  /** "Stuck? Restart the game": a clean cancel of the current session (dispose frees WebGL and workers)
   * and the same game again with the same stage, drill and event. Attempt 2 offers the light version,
   * attempt 3 clears only this game's asset cache. Saves and localStorage are never touched. */
  async rescueRestart({id,eventId,stageNumber,drill,rescue},kind){
    const key=id==='alpineRush'&&!rescue.alpineLeague&&alpineRunnerEnabled()?'alpineRunner':RESCUE_GAMES[id];
    const next={...(rescue.simple?{simple:true,howToDone:true,...(rescue.simpleDifficulty?{simpleDifficulty:rescue.simpleDifficulty}:{})}:{}),attempts:rescue.attempts+1,lite:rescue.lite||kind==='lite',...(rescue.league?{league:true}:{}),...(rescue.alpineLeague?{alpineLeague:rescue.alpineLeague}:{})};
    this.closing=true;
    try{this.fpsStop?.();this.rescueWatch?.stop();this.rescueWatch=null;const current=this.current;this.current=null;current?.cancel();this.shell?.dispose();this.shell=null;}finally{this.closing=false;}
    let count=0;
    if(kind==='clear'){try{count=await clearGameAssets(key);}catch{}this.ui.toast('rescue.cleared',{count});}
    noteManualRestart(key,this.t('rescue.report.'+kind,{n:next.attempts,count}));
    this.launch(id,eventId,stageNumber,drill,next);
  }
  outdoorPrompt(dialog){
    const phrases=this.data.config.minigames.soccer.training.outdoorMessages,index=this.engine.state.soccerRoster.training.completed+(this.engine.state.minigameWins.soccer||0);
    dialog.append(el('p','soccer-outdoor-message',this.t(phrases[(index||0)%phrases.length])),button(this.t('soccer.practice.outdoor'),'soccer-outdoor',()=>{const r=this.engine.soccerOutdoorPractice();this.ui.toast(r.ok?'soccer.practice.outdoorThanks':r.reason);dialog.querySelector('[data-action=soccer-outdoor]').disabled=true;}));
  }
  /** The dialog that shows a finished result, where the progress board puts its ribbon (league screens open once their module has loaded). */
  progressTarget(id,result){
    const dialog=()=>this.ui.modalRoot.querySelector('.modal'),pending=id==='islandRacing'&&result.league?this.leagueLoad:id==='alpineRush'&&result.alpineLeague?this.alpineLeagueLoad:null;
    return pending?pending.then(dialog,()=>null):dialog();
  }
  showResult(id,eventId,result,fireSummary,racingSummary,alpineSummary,simple=false) {
    // ?simpleCityV2=1 (design/simple-city-v2): the child's result, league races included, before every other branch
    if(simple&&!eventId&&this.simpleCityV2){this.simpleCityV2.showSimpleCityV2Result(this,id,result);return;}
    if(id==='islandRacing'&&result.league){this.racingLeagueResult(result);return;}
    if(id==='fireRescue'&&result.fireBonus){
      const dialog=fireBonusResult(this,result,eventId);
      pinResultActions(dialog,()=>this.ui.closeModal());
      return;
    }
    if(id==='alpineRush'&&result.alpineLeague){this.alpineLeagueResult(result,alpineSummary);return;}
    if(result.drill){this.ui.modalCleanup=null;const dialog=this.modal('soccer.practice.done','soccer.practice.doneHint');dialog.dataset.drillResult=result.drill.kind;dialog.append(el('p','',this.t('soccer.practice.score',{hits:result.drill.hits,total:result.drill.attempts})),el('p','soccer-practice-gain',result.practice.ok?this.t('soccer.practice.progress',{attribute:this.t('soccer.stat.'+result.practice.key),points:result.practice.points,total:result.practice.required}):this.t(result.practice.reason)),playerCard(this.engine.state,this.data.config.minigames.soccer,this.t),button(this.t('soccer.training'),'soccer-training',()=>this.training(),'primary-button'));if(result.practice.gained)dialog.classList.add('soccer-card-improved');this.outdoorPrompt(dialog);pinResultActions(dialog,()=>this.ui.closeModal());return;}
    const game=this.engine.registry.minigames.get(id);
    if(simple&&!eventId){this.simpleResult(id,result,game);return;}
    this.ui.modalCleanup=null;
    const dialog=this.modal(result.outcome==='win'?'minigame.win':'minigame.lose','minigame.resultHint',eventId);
    dialog.dataset.result=id;this.sound.play(result.outcome==='win'?'win':'lose');
    const summary=el('div','game-result');
    for(const key of ['score','money','parts','stars']){const row=el('p','result-row'),value=el('bdi','',String(result[key]));row.append(el('span','',this.t(`minigame.result.${key}`)),value);summary.append(row);}
    if(id==='fireRescue'&&fireSummary)for(const key of ['out','rescued','water']){const row=el('p','result-row');row.dataset.fireSummary=key;row.append(el('span','',this.t(`minigame.result.${key}`)),el('bdi','',String(fireSummary[key])));summary.append(row);}
    if(id==='islandRacing'&&racingSummary)for(const [key,value]of [['rank',racingSummary.rank],['time',`${Number(racingSummary.durationSeconds).toFixed(1)} שנ׳`],['laps',racingSummary.laps]]){const row=el('p','result-row');row.dataset.racingSummary=key;row.append(el('span','',this.t(`racing.result.${key}`)),el('bdi','',String(value)));summary.append(row);}
    if(id==='alpineRush'&&alpineSummary)this.alpineResult(dialog,summary,alpineSummary);
    if(id==='fireRescue'&&result.certificate)dialog.append(this.certificateCard(result.certificate,result.stage));
    const stars=Number(result.stars)||0,panel=kitResultPanel({win:result.outcome==='win',stars,ratingLabel:this.t('minigame.stageStars',{stage:result.stage,stars})},summary);
    dialog.append(el('h3','',this.t(game.title)),panel,
      kitPrimary(button(this.t('minigame.again'),'game-again',()=>{
        const active=this.engine.state.events.active;
        if(eventId&&active?.id===eventId){
          this.ui.modalCleanup=null;this.ui.closeModal();
          const choice=this.activity.choose('play');if(!choice.ok){this.ui.view.paused=false;this.ui.result(choice);return;}
        }
        this.start(id,active?.id===eventId?eventId:undefined,result.stage);
      },'primary-button')),button(this.t('minigame.exit'),'game-exit',()=>this.ui.closeModal()));
    if(id==='soccer')this.outdoorPrompt(dialog);
    if(id==='soccer')dialog.insertBefore(playerCard(this.engine.state,this.data.config.minigames.soccer,this.t,{starsAdded:result.trainingStars}),panel);
    if(id==='soccer'&&result.penalties){const line=el('p','soccer-penalty-result',this.t('soccer.penalties.result',{hits:result.penalties.hits,attempts:result.penalties.attempts,money:result.penalties.money}));line.dataset.penalties=`${result.penalties.hits}/${result.penalties.attempts}`;dialog.insertBefore(line,panel);}
    dialog.append(button(this.t('minigame.stages'),'game-stages',()=>this.stages(id)),button(this.t('equipment.shop'),'equipment-shop',()=>this.equipment(id)));
    if(result.outcome==='win'&&result.stage<(openStagesOn()?this.engine.state.minigameProgress[id].stars.length:this.engine.state.minigameProgress[id].stage)&&!(id==='soccer'&&this.data.config.minigames.soccer.league&&result.stage>=this.data.config.minigames.soccer.league.leagues.length*this.data.config.minigames.soccer.league.matchesPerLeague))dialog.append(button(this.t('minigame.continue'),'game-next-stage',()=>id==='navalDuel'?this.stages(id):this.start(id,undefined,result.stage+1),'primary-button'));
    if(id==='alienDefense')dialog.append(button(this.t('hangar.title'),'open-hangar',()=>this.hangar()));
    pinResultActions(dialog,()=>this.ui.closeModal());
    this.offerUpgrade(id,result,host=>{if(panel.isConnected)panel.after(host);});
    this.engine.narration.announce(result.outcome==='win'?'minigame.win':'minigame.lose');
    this.engine.narration.announce('minigame.result',result);
  }
  /** simple city (`?simpleCity=1`): a short result for the child and a way back to the city. Offers, upgrades, stages and details stay in the adult area. */
  simpleResult(id,result,game){
    this.ui.modalCleanup=null;
    const dialog=this.modal(result.outcome==='win'?'minigame.win':'minigame.lose','minigame.resultHint');
    dialog.dataset.result=id;dialog.dataset.simpleCity='';this.sound.play(result.outcome==='win'?'win':'lose');
    const summary=el('div','game-result');
    for(const key of ['money','stars']){const row=el('p','result-row');row.append(el('span','',this.t(`minigame.result.${key}`)),el('bdi','',String(result[key])));summary.append(row);}
    const stars=Number(result.stars)||0,panel=kitResultPanel({win:result.outcome==='win',stars,ratingLabel:this.t('minigame.stageStars',{stage:result.stage,stars})},summary);
    dialog.append(el('h3','',this.t(game.title)),panel,
      kitPrimary(button(this.t('minigame.again'),'game-again',()=>{this.ui.modalCleanup=null;this.ui.closeModal();this.simpleAgain?.(id);},'primary-button')),
      button('חזרה לעיר','game-exit',()=>this.ui.closeModal()));
    pinResultActions(dialog,()=>this.ui.closeModal());
    this.engine.narration.announce(result.outcome==='win'?'minigame.win':'minigame.lose');
    this.engine.narration.announce('minigame.result',result);
  }
  /** Upgrade offer after a stage (ui/upgrade-offer.mjs, loaded on first use). Silent on any failure; ?upgradeOffer=0 turns it off. */
  offerUpgrade(id,result,place){
    import('./upgrade-offer.mjs?v=island-v2-20261107-43').then(m=>m.offerUpgrade({engine:this.engine,activity:this.activity,data:this.data,t:this.t,gameId:id,result,place:host=>place(wrapResultOffer(host)),sound:e=>this.sound.play(e)})).catch(()=>{});
  }
  /** Racing league (ui/racing-league.mjs, loaded on first use). ?racingLeague=0 removes every entry point. */
  racingLeagueOnly(){return this.leagueOn()&&new URLSearchParams(globalThis.location?.search||'').get('racingLevels')!=='1';}
    leagueOn(){return Boolean(this.engine.racingLeague?.enabled())&&this.data.featureFlags.minigames;}
  leagueModule(){return this.leagueLoad??=import('./racing-league.mjs?v=island-v2-20261107-43').catch(error=>{this.leagueLoad=null;throw error;});}
  leagueActions(){return {go:()=>this.racingLeagueGo(),season:()=>this.racingLeagueScreen('season'),shop:()=>this.racingLeagueScreen('shop'),refresh:()=>this.stages('islandRacing')};}
  racingLeagueGo(){
    if(this.requireBuilding('islandRacing'))return;
    if(!this.engine.racingLeague.next())return;
    const rescue={attempts:0,lite:false,league:true};
    if(kidUx('005')&&!this.engine.state.instructionsSeen.includes('islandRacing')){
      this.intro('islandRacing',undefined,undefined,rescue);
      return;
    }
    this.launch('islandRacing',undefined,undefined,undefined,rescue);
  }
  racingLeagueCard(outer){
    this.leagueModule().then(m=>{if(!outer.isConnected)return;const card=m.leagueCard({engine:this.engine,...this.leagueActions()});outer.querySelector('.modal-subtitle')?.after(card);}).catch(()=>{});
  }
  racingLeagueScreen(kind,result){
    this.leagueModule().then(m=>{
      const dialog=this.modal('minigame.islandRacing.title','minigame.subtitle');dialog.dataset.racingLeagueScreen=kind;
      const titles={season:'ליגת המרוצים · עונה וטבלה',shop:'ליגת המרוצים · שדרוג הרכב',result:'ליגת המרוצים · תוצאת המרוץ'};
      const heading=dialog.querySelector('h2'),subtitle=dialog.querySelector('.modal-subtitle');if(heading)heading.textContent=titles[kind];if(subtitle)subtitle.hidden=true;
      const again={engine:this.engine,...this.leagueActions()};
      const body=kind==='shop'?m.shopBody({...again,refresh:()=>this.racingLeagueScreen('shop')}):kind==='result'?m.resultBody({...again,result}):m.seasonBody({...again,refresh:()=>this.racingLeagueScreen('season')});
      dialog.append(body,button('חזרה לליגה','racing-league-back',()=>this.stages('islandRacing'),'adventure-back'));
      if(kind==='result'){
        pinResultActions(dialog,()=>this.ui.closeModal());
        this.offerUpgrade('islandRacing',result,host=>{if(!body.isConnected)return;const actions=body.querySelector('.rl-actions');if(actions)actions.before(host);else body.append(host);});
      }
    }).catch(()=>this.ui.result({ok:false,reason:'reason.gameStart'}));
  }
  racingLeagueResult(result){
    this.ui.modalCleanup=null;this.sound.play(result.outcome==='win'?'win':'lose');
    this.racingLeagueScreen('result',result);
    this.engine.narration.announce(result.outcome==='win'?'minigame.win':'minigame.lose');
  }
  /** Ski league (ui/alpine-league.mjs, loaded on first use). ?alpineLeague=0 removes every entry point: the ski game is then v22.1. */
  alpineLeagueOn(){return Boolean(this.engine.alpineLeague?.enabled())&&this.data.featureFlags.minigames;}
  alpineLeagueModule(){return this.alpineLeagueLoad??=import('./alpine-league.mjs?v=island-v2-20261107-43').catch(error=>{this.alpineLeagueLoad=null;throw error;});}
  alpineLeagueActions(){return {go:n=>this.alpineLeagueGo(n),season:()=>this.alpineLeagueScreen('season'),shop:()=>this.alpineLeagueScreen('shop'),refresh:()=>this.stages('alpineRush')};}
  alpineLeagueGo(n){
    if(this.requireBuilding('alpineRush'))return;
    const setup=this.engine.alpineLeague?.setup(n);if(!setup)return;
    const rescue={attempts:0,lite:false,alpineLeague:setup.n};
    if(!this.engine.state.instructionsSeen.includes('alpineRush')){this.intro('alpineRush',undefined,undefined,rescue);return;}
    this.launch('alpineRush',undefined,undefined,undefined,rescue);
  }
  alpineLeagueCard(outer){
    this.alpineLeagueModule().then(m=>{if(!outer.isConnected)return;const card=m.leagueCard({engine:this.engine,...this.alpineLeagueActions()});outer.querySelector('.modal-subtitle')?.after(card);}).catch(()=>{});
  }
  alpineLeagueScreen(kind,result,summary){
    this.alpineLeagueModule().then(m=>{
      const dialog=this.modal('minigame.alpineRush.title','minigame.subtitle');dialog.dataset.alpineLeagueScreen=kind;
      const titles={season:'ליגת הסקי · עונה וטבלה',shop:'ליגת הסקי · ציוד',result:'ליגת הסקי · תוצאת השלב'};
      const heading=dialog.querySelector('h2'),subtitle=dialog.querySelector('.modal-subtitle');if(heading)heading.textContent=titles[kind];if(subtitle)subtitle.hidden=true;
      const actions=this.alpineLeagueActions(),again=()=>this.alpineLeagueGo(result?.alpineLeague?.n);
      const body=kind==='shop'?m.shopBody({engine:this.engine,refresh:()=>this.alpineLeagueScreen('shop')}):kind==='result'?m.resultBody({engine:this.engine,result,summary,...actions,again}):m.seasonBody({...actions,engine:this.engine,refresh:()=>this.alpineLeagueScreen('season')});
      dialog.append(body,button('חזרה לליגה','alpine-league-back',()=>this.stages('alpineRush'),'adventure-back'));
      if(kind==='result')pinResultActions(dialog,()=>this.ui.closeModal());
    }).catch(()=>this.ui.result({ok:false,reason:'reason.gameStart'}));
  }
  alpineLeagueResult(result,summary){
    this.ui.modalCleanup=null;this.sound.play(result.outcome==='win'?'win':'lose');
    this.alpineLeagueScreen('result',result,summary);
    this.engine.narration.announce(result.outcome==='win'?'minigame.win':'minigame.lose');
  }
  alpineResult(dialog,summary,a){
    if(a.mode==='runner'){
      const best=a.best?.score??a.best;
      const rows=[['distance',this.t('minigame.alpineRush.runner.distance',{distance:a.distance.toLocaleString('he-IL')})],['time',this.t('minigame.alpineRush.runner.seconds',{time:(a.elapsed/1000).toFixed(1)})],['coins',a.coins]];
      if(Number.isSafeInteger(best))rows.push([a.newBest?'newBest':'best',best]);
      for(const [key,value] of rows){const row=el('p','result-row');row.dataset.alpineSummary=key;row.append(el('span','',this.t(`minigame.alpineRush.runner.result.${key}`)),el('bdi','',String(value)));summary.append(row);}
      return;
    }
    // Design result card: rank medal, time, peak speed, trick score, coins and the course record.
    const time=ms=>{const c=Math.round(ms/10);return `${String(Math.floor(c/6000)).padStart(2,'0')}:${String(Math.floor(c/100)%60).padStart(2,'0')}.${String(c%100).padStart(2,'0')}`;};
    const css=el('link');css.rel='stylesheet';css.href=new URL('../minigames/alpine.css?v=island-v2-20261107-43',import.meta.url).href;dialog.append(css);
    dialog.classList.add('alpine-result');const medal=el('div','alpine-medal',String(a.rank).padStart(2,'0'));medal.setAttribute('aria-label',this.t('alpine.result.rank')+' '+a.rank);dialog.append(medal);
    const rows=[['rank',`${a.rank} / ${a.totalRiders}`],['time',time(a.elapsedMs)],['peak',String(a.peakKmh)],['trickScore',(a.trickScore||0).toLocaleString('en-US')],['coins',`${a.coins||0} / ${a.coinTotal??'-'}`]];
    if(a.bestMs)rows.push([a.newBest?'newBest':'best',time(a.bestMs)]);
    for(const [key,value]of rows){const row=el('p','result-row');row.dataset.alpineSummary=key;const v=el('bdi','',value);v.dir='ltr';row.append(el('span','',this.t(`alpine.result.${key}`)),v);summary.append(row);}
  }
  render() {
    if (this.engine.cityMissions) { this.panel.hidden = true; return; }
    const event=this.engine.state.events.active;this.panel.hidden=!event||!this.data.featureFlags.events||(event&&!this.data.featureFlags[this.data.config.events.types[event.typeId].featureFlag]);
    if(!event){this.eventOpen=false;this.signature=null;return;}
    const type=this.data.config.events.types[event.typeId],seconds=Math.max(0,Math.ceil((event.warningUntil-this.now())/this.data.config.events.millisecondsPerSecond));
    this.indicator.textContent=`${type.icon} ${this.t(type.titleId)}${event.phase==='warning'?` · ${this.t('event.shortTime',{seconds})}`:''}`;
    const countdown=event.phase==='warning'?this.t('event.warningTime',{seconds}):this.t('event.ready');
    const signature=JSON.stringify([event,this.eventOpen,this.engine.state.events.repairs,this.availability(type.gameId)]);
    if(signature===this.signature){this.countdown.textContent=countdown;return;}this.signature=signature;
    this.indicator.setAttribute('aria-expanded',String(this.eventOpen));this.details.hidden=!this.eventOpen;
    this.countdown=el('p','',countdown);
    this.details.replaceChildren(el('p','',this.t(type.warningId)),this.countdown);
    if(this.activity.bonuses().fireWater)this.details.append(el('p','',this.t('event.bonus')));
    this.details.append(button(this.t('event.go'),'event-go',()=>{
      const target=this.engine.state.buildings.find(b=>b.id===event.targetId);
      this.ui.view.focusCell(target?.x??0,target?.z??Math.floor(this.engine.state.world.size/2));
      this.eventOpen=false;this.signature=null;this.render();
    }));
    for(const action of this.data.config.events.actions){
      const available=this.availability(type.gameId);
      const taskLocked=action.id==='play'&&this.engine.learningStatus().locked,b=button(taskLocked?TASK_LOCK:this.t(action.id==='play'&&!available.ok?available.reason:action.labelId),`event-${action.id}`,()=>{
        if(action.id==='play'&&this.requireDaily(type.gameId))return;
        if(action.id==='play'&&!available.ok){this.requireBuilding(type.gameId);return;}
        const result=this.activity.choose(action.id);if(!result.ok){this.ui.result(result);return;}
        if(result.gameId){this.eventOpen=false;this.start(result.gameId,result.eventId);}
        else this.ui.toast(result.deferred?'event.deferred':'event.handled');this.render();
      });
      if(taskLocked)b.prepend(kitIcon('lock',20,'ik-icon ik-lock'));
      b.disabled=event.phase==='playing'||(action.id==='defer'?event.deferred:event.phase!=='ready');this.details.append(b);
    }
  }
  decorateInfo(instance,actions) {
    for(const game of this.enabledGames())if(this.data.config.minigames[game.id].requiresBuilding===instance.typeId)actions.append(this.engine.learningStatus().locked?lockedTaskButton(`${instance.typeId}-building-play`,()=>this.stages(game.id),'primary-button'):button(this.t('minigame.soccer.play'),`${instance.typeId}-building-play`,()=>this.stages(game.id),'primary-button'));
    if(instance.typeId==='soccer')actions.append(button(this.t('soccer.training'),'soccer-training',()=>this.training()));
    if(instance.typeId==='cityHall'){
      const metrics=el('div','city-hall-metrics');
      const values=this.engine.metrics();
      for(const metric of this.engine.registry.metrics.values()){const value=values[metric.id];if(value!==undefined)metrics.append(el('p','',`${metric.icon} ${this.t(metric.title)}: ${Math.round(value.value??value)}`));}
      this.ui.info.append(metrics,el('p','team-rank',this.teamLabel()));
      actions.append(button(this.t('minigame.open'),'city-hall-games',()=>this.menu(),'primary-button'),button(this.t('minigame.soccer.teamCard'),'city-hall-team',()=>this.team()));
    }
    if(this.engine.city||!(this.engine.state.events.repairs[instance.id]>this.now()))return;
    this.ui.info.append(el('p','repair-status',this.t('event.repair')));
    actions.append(button(this.t('event.repairNow',{cost:this.data.config.events.repairCost}),'repair-building',()=>{const result=this.activity.repair(instance.id);if(result.ok){this.ui.drawInfo();this.ui.toast('event.repaired');}else this.ui.result(result);}));
  }
  dispose(){this.soundEvents.abort();this.cleanup();this.navigation.dispose();this.sound.dispose();this.unsubscribe?.();this.unsubscribeEngine?.();this.panel?.remove();this.openButton?.remove();this.teamButton?.remove();}
}
