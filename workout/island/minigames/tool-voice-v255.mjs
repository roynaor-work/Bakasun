/** v25.5 behaviour proof (29/11/2026). Roy on the phone (22/11/2026, ships): "why does he talk during the game? it should not be like that".
 * v24.9 silenced the ships' weapon picker (naval-hud.mjs, ?navalVoice=1). The speech proof in a real browser
 * (tests/behavior-proof-v25-5-browser.mjs PROOF=speech) found the same pattern in two more games: the kid tool pickers read a sentence aloud
 * through the device's speech synthesis (kidSpeak) at every tool choice in the middle of play:
 *  - fire rescue (fire-v24-session.mjs, KUX-031): the hose / foam / axe sentence at every tool tap;
 *  - catch the criminal (catch-session6.mjs, KUX-036): the net's sentence at every net tap while aiming.
 * Default now: no speech during play; the picture and the short written line stay. Speech stays on the opening card and the result card.
 * ?toolVoice=1 brings the spoken sentences back exactly. Pure: no DOM. */
export function toolVoiceEnabled(search=globalThis.location?.search||''){try{return new URLSearchParams(search).get('toolVoice')==='1';}catch{return false;}}
