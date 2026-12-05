/* =====================================================================
   Cam Scan — the screens.

   Home → camera (food or plant) → a swipeable story of result cards in
   the mockup's style. The models live in plant-model.js (Cam Plants'
   Model 1 Plants) and food-model.js (Cam Ai's Model 1 food half); the
   optional OpenAI scan (your own key) is in openai.js. This file only
   draws what they say, and files OpenAI's answers in Model 1's memory.
   ===================================================================== */
'use strict';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct = p => Math.round(100 * p) + '%';
const art = (name, cls) => `<div class="art ${cls || name}">${window.ART[name]}</div>`;

const HELP_VIDEO = 'https://www.youtube.com/results?search_query=how+to+remove+ice+plant+by+hand';
/* the mockup's gypsum table, as given */
const GYPSUM = [
  ['young',  'Young iceplant',  '0.15 lbs of gypsum'],
  ['medium', 'Medium',          '0.6–1.2 lbs gypsum'],
  ['old',    'Old',             '2.5–5.0 lbs gypsum'],
  ['area',   'Per square feet', '0.2–0.4 lbs gypsum']
];
const PER_SQFT = [0.2, 0.4];
const AGES = [['young', 'Young'], ['medium', 'Medium'], ['old', 'Old']];
/* Rough years for each band. "Under 1 year" follows from shoots growing more
   than 1 m a year (Cal-IPC); the other two cut-offs are rough, not sourced. */
const AGE_YEARS = { young: 'Under 1 year', medium: '1–3 years', old: '3+ years' };
const AGE_WORD = { young: 'young', medium: 'medium age', old: 'old' };

const PLANTS = {
  iceplant:  { name: 'Iceplant',           tag: 'Invasive',     tone: 'red' },
  buckwheat: { name: 'Seacliff buckwheat', tag: 'Native',       tone: 'green' },
  other:     { name: 'Something else',     tag: 'Not iceplant', tone: 'yellow' }
};
const MB = { food: 52, plant: 40 };

const S = { mode: 'food', photo: null, res: null, resMode: null, age: null, ageFrom: null, area: '', stream: null, token: 0,
            oai: null };   /* oai: { state: 'asking'|'done'|'error', ans, cmp, m1, m1sure, applied, err } */
const OAI = () => window.OpenAIScan;
const oaiOn = () => !!(OAI() && OAI().oaiEnabled());

/* ---------------- screens ---------------- */
function show(id){
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  if(id !== 'camera') stopCamera();
  if(id === 'home') homeFine();
  if(id === 'settings') drawSettings();
}
/* the home page's promise has to stay true when OpenAI is on */
function homeFine(){
  $('#homeFine').textContent = oaiOn()
    ? 'Models run on your phone · OpenAI is on: plant photos also go to OpenAI'
    : 'Runs on your phone · photos are never uploaded';
}
function setMode(mode){
  S.mode = mode;
  $$('.modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  $('#camHint').textContent = mode === 'food' ? 'Fill the box with your food' : 'Get the whole plant patch in the box';
}

/* ---------------- camera ---------------- */
async function openCamera(mode){
  setMode(mode);
  show('camera');
  $('#camNone').hidden = true;
  if(S.stream) return;
  if(!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return noCamera();
  try{
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
    if(!$('#camera').classList.contains('active')){ stream.getTracks().forEach(t => t.stop()); return; }
    S.stream = stream;
    const v = $('#video');
    v.srcObject = stream;
    await v.play().catch(() => {});
  }catch(e){ noCamera(); }
}
function noCamera(){ $('#camNone').hidden = false; }
function stopCamera(){
  if(S.stream) S.stream.getTracks().forEach(t => t.stop());
  S.stream = null;
  const v = $('#video');
  if(v) v.srcObject = null;
}
function shoot(){
  const v = $('#video');
  if(!S.stream || !v.videoWidth){ $('#file').click(); return; }
  const max = 640, s = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  runScan(c.toDataURL('image/jpeg', 0.9), S.mode);
}
/* as in Cam Plants: shrink big phone photos first; the models see 224px */
function readPhoto(blob){
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 640, s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => reject(new Error('not an image'));
    img.src = URL.createObjectURL(blob);
  });
}

/* ---------------- scanning ---------------- */
async function runScan(dataUrl, mode){
  const token = ++S.token;
  Object.assign(S, { photo: dataUrl, res: null, resMode: mode, age: null, ageFrom: null, oai: null });
  show('story');
  renderDeck([scanningSlide(mode)]);
  const model = mode === 'plant' ? window.PlantModel : window.FoodModel;
  let res;
  try{
    res = await model.scan(dataUrl, p => {
      if(token !== S.token) return;
      const el = $('#pct');
      if(el) el.textContent = p >= 100 ? 'Looking at your photo…' : `Downloading the model… ${Math.round(p)}%`;
    });
  }catch(e){
    if(token === S.token) renderDeck([errorSlide(e)]);
    return;
  }
  if(token !== S.token) return;      /* a newer scan started meanwhile */
  S.res = res;
  /* a remembered photo brings back its saved age; otherwise the photo's age
     estimate fills it in, and a close-up can't show it */
  if(res.taughtAge){ S.age = res.taughtAge; S.ageFrom = 'taught'; }
  else if(res.age && res.age.band !== 'closeup'){ S.age = res.age.band; S.ageFrom = 'photo'; }
  else if(res.age){ S.ageFrom = 'closeup'; }
  renderResult();
  /* a photo Model 1 already remembers needs no OpenAI call (it can still be asked) */
  if(mode === 'plant' && !res.taught && oaiOn()) askOpenAI();
}
function renderResult(){
  const r = S.res;
  if(S.resMode === 'plant'){
    if(r.kind === 'notplant') return renderDeck([notPlantSlide(r)]);
    if(r.cls === 'iceplant') return renderDeck([plantSlide(r), stepsSlide(), seedSlide(), gypsumSlide(), after60Slide()]);
    if(r.cls === 'buckwheat') return renderDeck([plantSlide(r), butterflySlide()]);
    return renderDeck([plantSlide(r)]);
  }
  if(r.kind === 'notfood') return renderDeck([notFoodSlide(r)]);
  if(r.kind === 'unsure') return renderDeck([unsureSlide(r)]);
  return renderDeck([foodSlide(r), nutritionSlide(r.food), goodBadSlide(r.food), rightSlide(r)]);
}

/* ---------------- the deck ---------------- */
function renderDeck(slides){
  const deck = $('#deck');
  deck.innerHTML = slides.join('');
  deck.scrollLeft = 0;
  $('#dots').innerHTML = slides.length > 1 ? slides.map(() => '<i></i>').join('') : '';
  onSlide();
  updateCalc();
}
function slideIndex(){
  const deck = $('#deck');
  return Math.round(deck.scrollLeft / (deck.clientWidth || 1));
}
function onSlide(){
  const i = slideIndex(), slides = $$('#deck .slide');
  slides.forEach((s, k) => { if(k === i) s.classList.add('on'); });
  $$('#dots i').forEach((d, k) => d.classList.toggle('on', k === i));
  /* one card (or still scanning): its own buttons are enough */
  $('.story-nav').classList.toggle('gone', slides.length < 2);
  $('#prevBtn').disabled = i === 0;
  /* the last card carries Scan again / Home itself */
  $('#nextBtn').classList.toggle('gone', i >= slides.length - 1);
}
function go(delta){
  const deck = $('#deck'), n = $$('#deck .slide').length, i = slideIndex();
  if(delta > 0 && i >= n - 1) return;
  const to = Math.max(0, Math.min(n - 1, i + delta));
  deck.scrollTo({ left: to * deck.clientWidth, behavior: 'smooth' });
}
function goTo(i){ const deck = $('#deck'); deck.scrollTo({ left: i * deck.clientWidth, behavior: 'smooth' }); }

/* ---------------- slide parts ---------------- */
const photo = (src, cls) => `<div class="photo ${cls || ''}"><div class="frame"><img src="${esc(src)}" alt="Your photo"></div>
  ${cls && cls.includes('wide') ? '' : `<div class="mag">${window.ART.magnifier}</div>`}</div>`;
const doneRow = () => `<div class="done-row">
  <button class="chip solid" type="button" data-act="again">Scan again</button>
  <button class="chip" type="button" data-act="home">Home</button></div>`;

function scanningSlide(mode){
  return `<div class="slide scanning">
    ${photo(S.photo)}
    <p class="status">Scanning your ${mode}…</p>
    <p class="pct" id="pct">Getting the model ready…</p>
    <p class="note">The first ${mode} scan downloads its model (about ${MB[mode]} MB). After that it is quick and works offline.
      ${mode === 'plant' && oaiOn() ? 'Scan with OpenAI is on, so this photo is also sent to OpenAI with your key.' : 'Your photo stays on this phone.'}</p>
  </div>`;
}
function errorSlide(e){
  const slow = e && e.message === 'slow';
  return `<div class="slide">
    ${photo(S.photo)}
    <p class="big">${slow ? 'That took too long' : 'The model couldn\'t load'}</p>
    <p class="small">You may be offline, or this network blocks the download. Try again on another connection.</p>
    <div class="done-row"><button class="chip solid" type="button" data-act="retry">Try again</button>
      <button class="chip" type="button" data-act="home">Home</button></div>
  </div>`;
}

/* ---------- plants ---------- */
function sureLine(r, modelName){
  if(r.corrected) return 'Got it — I\'ll remember this photo';
  if(r.oaiTaught) return (r.oaiChanged ? 'OpenAI\'s answer' : 'Model 1 and OpenAI agree') + ' · Model 1 will remember this photo';
  if(r.taught) return `${r.taughtBy === 'openai' ? 'OpenAI' : 'You'} taught me this one (${pct(r.taught)} alike)`;
  if(r.sure) return `${modelName} · ${Math.min(99, Math.round(100 * r.score))}% sure`;
  return `Not sure · my best guess, ${pct(r.score)}`;
}
function plantTeach(q){
  return `<p class="small">${q}</p><div class="chips">
    <button class="chip bad" type="button" data-act="teach-plant" data-cls="iceplant">Iceplant</button>
    <button class="chip good" type="button" data-act="teach-plant" data-cls="buckwheat">Buckwheat</button>
    <button class="chip meh" type="button" data-act="teach-plant" data-cls="other">Something else</button></div>`;
}
function plantSlide(r){
  const p = PLANTS[r.cls];
  return `<div class="slide">
    ${photo(S.photo)}
    <p class="big">Plant:</p>
    <p class="big">${esc(p.name)}</p>
    <p class="tag-word ${p.tone}">${esc(p.tag)}</p>
    ${r.cls === 'iceplant' ? `<p class="big">Age:</p>
      <p class="big" id="ageYears">${S.age ? AGE_YEARS[S.age] : '?'}</p>
      <div class="age-row">${AGES.map(([k, l]) => `<button class="chip${S.age === k ? ' on' : ''}" type="button" data-act="age" data-age="${k}">${l}</button>`).join('')}</div>
      <p class="sure" id="ageNote">${ageNote()}</p>` : ''}
    ${r.cls === 'buckwheat' ? '<p class="mid">Leave it!</p>' : ''}
    ${r.cls === 'other' ? '<p class="small">Model 1 Plants only knows iceplant and seacliff buckwheat. Try a closer photo of the leaves.</p>' : ''}
    <p class="sure" id="sureLine">${esc(sureLine(r, window.PlantModel.MODEL_NAME))}</p>
    ${oaiBox()}
    <div class="teach">
      <button class="link-btn small" type="button" data-act="wrong">Wrong?</button>
      <div class="wrong" hidden>${plantTeach('Tap what it really is:')}</div>
    </div>
  </div>`;
}
function stepsSlide(){
  return `<div class="slide">
    <div class="steps-wrap">
      ${art('bag')}
      <ol class="steps">
        <li>Put a bag on top of the plant</li>
        <li>Grip and pull at the base</li>
        <li>Remove the scraps</li>
        <li>Check 2 weeks later if ice plant is coming back</li>
      </ol>
      ${art('flower')}
    </div>
    <a class="help" href="${HELP_VIDEO}" target="_blank" rel="noopener">Vid if need help</a>
    <p class="note">On a protected site, ask the people who look after it before you pull anything.</p>
  </div>`;
}
function seedSlide(){
  return `<div class="slide">
    <div class="map" role="img" aria-label="Your spot"><div class="grid"></div>
      <div class="pin"><img src="${esc(S.photo)}" alt=""></div></div>
    <div class="seed-wrap">
      <p class="plant-seed" style="margin:0">And plant<br>the seacliff<br>buckwheat<br>seed</p>
      ${art('sprig')}
    </div>
  </div>`;
}
function gypsumSlide(){
  return `<div class="slide">
    ${art('bottle')}
    <p class="small">Spray the gypsum<br>ask us for the sprayer<br>if you don't have it</p>
    <table class="table" id="gypsum">${GYPSUM.map(([k, a, b]) =>
      `<tr data-row="${k}"${S.age === k ? ' class="on"' : ''}><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
    <div class="calc">
      <label for="area">Your patch (square feet)</label>
      <input id="area" type="number" min="0" step="1" inputmode="decimal" placeholder="0" value="${esc(S.area)}">
      <output id="lbs" for="area"></output>
    </div>
  </div>`;
}
function after60Slide(){
  return `<div class="slide">
    <p class="huge">This is what<br>happens<br>after 60 days</p>
    ${photo('assets/img/buckwheat-60-days.jpg', 'wide pop')}
    <p class="huge">This is <span class="green">good</span></p>
    ${doneRow()}
  </div>`;
}
function butterflySlide(){
  return `<div class="slide">
    <p class="huge">This is <span class="green">good</span></p>
    ${art('butterfly')}
    <p class="mid">The El Segundo blue butterfly lives on it</p>
    <p class="small">Its caterpillars eat it, and the grown butterflies feed on its flowers.</p>
    <p class="note">Source: Essig Museum of Entomology, UC Berkeley.</p>
    ${doneRow()}
  </div>`;
}
function notPlantSlide(r){
  return `<div class="slide">
    ${photo(S.photo)}
    <p class="big">That's not a plant</p>
    ${r.looksLikeFood
      ? `<p class="mid">Looks like <span class="green">food!</span></p>
         <div class="done-row"><button class="chip solid" type="button" data-act="switch" data-mode="food">Scan it as food</button></div>`
      : '<p class="small">Get closer, so the plant fills most of the photo.</p>'}
    ${oaiBox()}
    <div class="teach">${plantTeach('Or is it one of these?')}</div>
    ${doneRow()}
  </div>`;
}

/* ---------- OpenAI's answer (plant mode, optional) ---------- */
const OAI_TEACHABLE = ['iceplant', 'buckwheat', 'other'];
function oaiBox(){ return `<div class="oai" id="oaiBox">${oaiInner()}</div>`; }
function oaiInner(){
  const o = S.oai;
  if(!OAI()) return '';
  if(!o) return `<button class="link-btn small" type="button" data-act="${oaiOn() ? 'ask-oai' : 'settings'}">Ask OpenAI</button>`;
  if(o.state === 'asking') return '<p class="oai-line pulse">Asking OpenAI…</p>';
  if(o.state === 'error') return `<p class="oai-line">OpenAI: ${esc(o.err)}</p>
    <p><button class="link-btn small" type="button" data-act="ask-oai">Try again</button>
       <button class="link-btn small" type="button" data-act="settings">Settings</button></p>`;
  const a = o.ans, c = o.cmp;
  const tone = c.agree === null ? '' : c.plantDiffers ? 'meh' : 'good';
  const m1 = o.m1 === 'notplant' ? 'not a plant' : PLANTS[o.m1].name;
  const canUse = !o.applied && OAI_TEACHABLE.includes(a.cls) && (c.plantDiffers || c.ageDiffers || c.ageNew || !o.m1sure);
  return `<div class="oai-card ${tone}">
    <p class="oai-head">OpenAI says</p>
    <p class="oai-answer">${esc(a.label)}${a.age ? ' · ' + AGE_WORD[a.age] : ''}</p>
    <p class="oai-line">${pct(a.confidence)} sure · ${esc(c.text)}${c.plantDiffers ? ` (Model 1: ${esc(m1)})` : ''}</p>
    ${a.evidence ? `<p class="oai-why">${esc(a.evidence)}</p>` : ''}
    ${o.applied ? `<p class="oai-line">${o.applied === 'auto' ? 'Taught to Model 1 automatically' : 'Taught to Model 1'} — next time it answers this photo itself</p>`
      : canUse ? '<button class="chip solid" type="button" data-act="use-oai">Use OpenAI\'s answer</button>' : ''}
    <p class="oai-fine">${esc(a.model || 'OpenAI')} · its accuracy on these plants isn't measured</p>
  </div>`;
}
function drawOai(){ const b = $('#oaiBox'); if(b) b.innerHTML = oaiInner(); }
async function askOpenAI(){
  if(!OAI() || !S.photo || !S.res || S.resMode !== 'plant') return;
  const token = S.token;
  S.oai = { state: 'asking' };
  drawOai();
  let ans;
  try{ ans = await OAI().oaiReview(S.photo); }
  catch(e){
    if(token === S.token){ S.oai = { state: 'error', err: e.message }; drawOai(); }
    return;
  }
  if(token !== S.token) return;      /* a newer scan started meanwhile */
  const r = S.res;
  const m1 = r.kind === 'notplant' ? 'notplant' : r.cls, m1sure = r.kind === 'plant' && !!r.sure;
  const cmp = OAI().oaiCompare(m1, ans, S.age);
  S.oai = { state: 'done', ans, cmp, m1, m1sure };
  if(OAI().oaiShouldTeach({ teach: OAI().oaiTeaches(), oai: ans, m1, m1sure, corrected: !!r.corrected,
                            cmp, ageFromPerson: S.ageFrom === 'you' })) return useOpenAI('auto');
  drawOai();
}
/* Show OpenAI's answer and file it in Model 1's memory (plant + age). */
function useOpenAI(how){
  const o = S.oai;
  if(!o || !o.ans || !S.res || !OAI_TEACHABLE.includes(o.ans.cls)) return;
  const a = o.ans, changed = S.res.kind !== 'plant' || S.res.cls !== a.cls;
  if(a.cls === 'iceplant' && a.age && S.ageFrom !== 'you'){ S.age = a.age; S.ageFrom = 'openai'; }
  window.PlantModel.teach(S.res.embed, a.cls, { age: a.cls === 'iceplant' ? S.age : null, by: 'openai' });
  S.res = { ...S.res, kind: 'plant', cls: a.cls, sure: true, corrected: false, oaiTaught: true,
            oaiChanged: changed || !!S.res.oaiChanged };
  o.applied = how;
  if(changed) return renderResult();
  drawAge(); drawOai();
  const sl = $('#sureLine'); if(sl) sl.textContent = sureLine(S.res, window.PlantModel.MODEL_NAME);
}

/* ---------------- settings: Scan with OpenAI ---------------- */
function drawSettings(msg){
  const O = OAI(); if(!O) return;
  const has = !!O.oaiGet('key');
  $('#oaiKey').value = '';
  $('#oaiKey').placeholder = has ? 'Key saved — paste a new one to replace it' : 'sk-…';
  $('#oaiModel').value = O.oaiGet('model') || O.OAI_DEFAULT_MODEL;
  $('#oaiOn').checked = !!O.oaiGet('on');
  $('#oaiTeach').checked = O.oaiTeaches();
  $('#oaiRemember').checked = has && O.oaiRemembered();
  $('#oaiStatus').textContent = msg || (O.oaiEnabled() ? 'On: plant photos also go to OpenAI.'
    : has ? 'Key saved, but scanning with OpenAI is off.' : 'Off. Nothing is sent to OpenAI.');
}
/* returns false when there is nothing to save */
function saveSettings(){
  const O = OAI(), k = $('#oaiKey').value.trim() || O.oaiGet('key');
  if($('#oaiOn').checked && !k){ $('#oaiStatus').textContent = 'Paste your API key first.'; return false; }
  O.oaiSave(k, $('#oaiModel').value.trim(), $('#oaiOn').checked, $('#oaiRemember').checked, $('#oaiTeach').checked);
  return true;
}
async function testKey(){
  const O = OAI();
  if(!($('#oaiKey').value.trim() || O.oaiGet('key'))){ $('#oaiStatus').textContent = 'Paste your API key first.'; return; }
  if(!saveSettings()) return;
  drawSettings('Testing with a tiny green square (not a photo)…');
  let msg;
  try{
    const r = await O.oaiReview(O.oaiTestImage());
    msg = `Works: ${r.model || 'OpenAI'} answered "${r.label}".` + (O.oaiEnabled() ? '' : ' Tick "Scan plants with OpenAI" and Save to use it.');
  }catch(e){ msg = 'Test failed: ' + e.message; }
  drawSettings(msg);
}

/* ---------- food ---------- */
function verdict(score){
  if(score == null) return { word: 'No data', tone: 'yellow' };
  if(score >= 7) return { word: 'Good', tone: 'green' };
  if(score >= 5) return { word: 'Okay', tone: 'yellow' };
  if(score >= 3) return { word: 'Treat', tone: 'red' };
  return { word: 'Rarely', tone: 'red' };
}
function foodChips(list, skip){
  return `<div class="chips">${list.filter(g => g.i !== skip).map(g =>
    `<button class="chip" type="button" data-act="pick-food" data-i="${g.i}">${esc(g.name)}</button>`).join('')}</div>`;
}
function typeFood(){
  return `<div class="calc"><label for="foodType">Not there? Type it</label>
    <input id="foodType" list="foodList" placeholder="Pizza…" style="width:220px" autocomplete="off">
    <datalist id="foodList">${(window.FOODS_ALL || []).map(f => `<option value="${esc(f.name)}">`).join('')}</datalist></div>`;
}
function foodSlide(r){
  const f = r.food, v = verdict(f.score), n = f.n;
  return `<div class="slide">
    ${photo(S.photo)}
    <p class="big">Food:</p>
    <p class="big">${esc(f.name)}</p>
    <p class="tag-word ${v.tone}">${v.word}</p>
    <p class="big">Calories:</p>
    <p class="big">${n ? n.kcal : '?'}</p>
    ${n ? `<p class="sure">per ${esc(n.serving)}</p>` : ''}
    <p class="sure">${esc(r.corrected ? 'Got it — I\'ll remember this photo'
      : r.taught ? `You taught me this one (${pct(r.taught)} alike)`
      : r.sure ? `${window.FoodModel.MODEL_NAME} · clear answer` : `${window.FoodModel.MODEL_NAME} · my best guess`)}</p>
    <div class="teach"><button class="link-btn small" type="button" data-act="goto" data-to="3">Wrong?</button></div>
  </div>`;
}
function nutritionSlide(f){
  const n = f.n;
  if(!n) return `<div class="slide">
    <p class="huge">What's in it</p>
    <p class="mid" style="margin-top:30px">No numbers for ${esc(f.name)} yet</p>
    <p class="small">Cam Ai hasn't looked this one up. Check the packet, or try a closer photo.</p>
  </div>`;
  const rows = [['Calories', n.kcal, ''], ['Protein', n.protein, ' g'], ['Carbs', n.carbs, ' g'], ['Sugar', n.sugar, ' g'],
                ['Fiber', n.fiber, ' g'], ['Fat', n.fat, ' g'], ['Saturated fat', n.sat, ' g'], ['Sodium', n.sodium, ' mg']];
  const v = verdict(f.score);
  return `<div class="slide">
    <p class="huge">What's in it</p>
    <p class="small">per ${esc(n.serving)}</p>
    <table class="table nutri">${rows.filter(r => r[1] != null).map(([a, b, u]) => `<tr><td>${a}</td><td>${esc(b)}${u}</td></tr>`).join('')}</table>
    <p class="score">Health score: <span class="${v.tone}">${f.score}</span> / 10</p>
    <p class="note">Nutrition: USDA FoodData Central. Health score: Cam Ai's.</p>
  </div>`;
}
function goodBadSlide(f){
  const n = f.n;
  const allergens = !n ? 'Unknown — check the label'
    : n.allergenSource === 'curated' ? (n.allergens.length ? 'Contains ' + n.allergens.join(', ') : 'None of the major ones')
    : 'Unknown — check the label';
  const li = (a, none) => a && a.length ? a.map(x => `<li>${esc(x)}</li>`).join('') : `<li>${none}</li>`;
  return `<div class="slide">
    <p class="huge">The good<br>&amp; the bad</p>
    <div class="pair">
      <div class="box good"><h3 class="green">Good</h3><ul class="list">${li(f.plus, n ? 'Not much' : 'No data')}</ul></div>
      <div class="box bad"><h3 class="red">Watch out</h3><ul class="list">${li(f.minus, n ? 'Nothing big' : 'No data')}</ul></div>
      <div class="box meh"><h3 class="yellow">Allergens</h3><p class="small">${esc(allergens)}</p></div>
    </div>
  </div>`;
}
function rightSlide(r){
  return `<div class="slide">
    <p class="huge">Was I right?</p>
    <p class="small">If not, tap what it really is.<br>I'll remember this photo.</p>
    ${foodChips(r.guesses, r.food.i)}
    ${typeFood()}
    ${doneRow()}
  </div>`;
}
function unsureSlide(r){
  return `<div class="slide">
    ${photo(S.photo)}
    <p class="big">Not sure what food that is</p>
    <p class="small">Is it one of these?</p>
    ${foodChips(r.guesses.slice(0, 5))}
    ${typeFood()}
    ${doneRow()}
  </div>`;
}
function notFoodSlide(r){
  return `<div class="slide">
    ${photo(S.photo)}
    <p class="big">That doesn't look like food</p>
    ${r.plant
      ? `<p class="mid">Looks like a <span class="green">plant!</span></p>
         <div class="done-row"><button class="chip solid" type="button" data-act="switch" data-mode="plant">Scan it as a plant</button></div>`
      : `<p class="small">Looks more like ${esc(r.word)}.</p>`}
    <p class="small" style="margin-top:16px">It is food? Pick it:</p>
    ${foodChips(r.guesses.slice(0, 4))}
    ${doneRow()}
  </div>`;
}

/* ---------------- interactions ---------------- */
function ageNote(){
  if(S.ageFrom === 'you') return 'You set this';
  if(S.ageFrom === 'openai') return 'From OpenAI · tap to change';
  if(S.ageFrom === 'taught') return 'Remembered for this photo · tap to change';
  if(S.ageFrom === 'photo') return 'Estimated from the photo · tap to change';
  if(S.ageFrom === 'closeup') return 'Can\'t tell from a close-up · photograph the whole patch, or tap one';
  return 'Tap one';
}
function setAge(age){
  S.age = age;
  S.ageFrom = 'you';
  drawAge();
  /* a photo already in Model 1's memory keeps the age you set */
  const r = S.res;
  if(r && r.kind === 'plant' && r.cls === 'iceplant' && (r.taught || r.corrected || r.oaiTaught))
    window.PlantModel.teach(r.embed, 'iceplant', { age });
}
function drawAge(){
  $$('[data-act=age]').forEach(b => b.classList.toggle('on', b.dataset.age === S.age));
  $$('#gypsum tr').forEach(tr => tr.classList.toggle('on', tr.dataset.row === S.age));
  const y = $('#ageYears'), n = $('#ageNote');
  if(y) y.textContent = S.age ? AGE_YEARS[S.age] : '?';
  if(n) n.textContent = ageNote();
}
function updateCalc(){
  const out = $('#lbs');
  if(!out) return;
  const a = parseFloat(S.area);
  out.textContent = a > 0
    ? `${+(a * PER_SQFT[0]).toFixed(1)}–${+(a * PER_SQFT[1]).toFixed(1)} lbs of gypsum`
    : 'Type your patch size';
}
function teachPlant(cls){
  if(!S.res) return;
  window.PlantModel.teach(S.res.embed, cls, { age: cls === 'iceplant' && S.ageFrom === 'you' ? S.age : null });
  S.res = { ...S.res, kind: 'plant', cls, score: null, sure: true, taught: null, oaiTaught: false, corrected: true };
  renderResult();
}
function pickFood(i){
  if(!S.res || !(i >= 0)) return;
  window.FoodModel.teach(S.res.embed, i);
  S.res = { ...S.res, kind: 'food', food: window.FoodModel.foodAt(i), sure: true, taught: null, corrected: true };
  renderResult();
}
async function sample(){
  try{
    const blob = await fetch('assets/img/sample-iceplant.jpg').then(r => r.blob());
    runScan(await readPhoto(blob), 'plant');
  }catch(e){}
}
function memNote(){
  const p = window.PlantModel.memory().length, f = window.FoodModel.memory().length;
  $('#memNote').textContent = p + f ? `It remembers ${f} food and ${p} plant photo${p + f === 1 ? '' : 's'} on this phone.` : 'Nothing taught yet.';
}

const ACTS = {
  scan: b => openCamera(b.dataset.mode),
  mode: b => setMode(b.dataset.mode),
  shoot,
  home: () => show('home'),
  again: () => openCamera(S.resMode || S.mode),
  retry: () => S.photo && runScan(S.photo, S.resMode || S.mode),
  switch: b => runScan(S.photo, b.dataset.mode),
  sample,
  about: () => { memNote(); show('about'); },
  forget: () => { window.PlantModel.forget(); window.FoodModel.forget(); memNote(); },
  prev: () => go(-1),
  next: () => go(1),
  goto: b => goTo(+b.dataset.to),
  age: b => setAge(b.dataset.age),
  wrong: b => { const w = b.parentElement.querySelector('.wrong'); if(w) w.hidden = !w.hidden; },
  'teach-plant': b => teachPlant(b.dataset.cls),
  settings: () => show('settings'),
  'ask-oai': () => askOpenAI(),
  'use-oai': () => useOpenAI('you'),
  'pick-food': b => pickFood(+b.dataset.i)
};

function wire(){
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if(b && ACTS[b.dataset.act]){ e.preventDefault(); ACTS[b.dataset.act](b); }
  });
  $('#file').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if(!f) return;
    try{ runScan(await readPhoto(f), S.mode); }catch(err){}
  });
  let raf = 0;
  $('#deck').addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(onSlide); });
  document.addEventListener('input', e => {
    if(e.target.id === 'area'){ S.area = e.target.value; updateCalc(); }
  });
  document.addEventListener('change', e => {
    if(e.target.id !== 'foodType') return;
    const want = e.target.value.trim().toLowerCase();
    const hit = (window.FOODS_ALL || []).find(f => f.name.toLowerCase() === want);
    if(hit) pickFood(hit.i);
  });
  document.addEventListener('keydown', e => {
    if(!$('#story').classList.contains('active') || /input/i.test(e.target.tagName)) return;
    if(e.key === 'ArrowRight') go(1);
    if(e.key === 'ArrowLeft') go(-1);
    if(e.key === 'Escape') show('home');
  });
  $$('[data-art]').forEach(el => el.innerHTML = window.ART[el.dataset.art]);
  $('#oaiForm').addEventListener('submit', e => {
    e.preventDefault();
    if(saveSettings()) drawSettings(OAI().oaiEnabled() ? 'Saved. Plant photos now also go to OpenAI.' : 'Saved.');
  });
  $('#oaiTest').addEventListener('click', testKey);
  $('#oaiForget').addEventListener('click', () => { OAI().oaiForget(); drawSettings('Key forgotten. Nothing is sent to OpenAI.'); });
  homeFine();
  /* the food list for "type it", sorted by name */
  window.FoodModel.loadData().then(d => {
    window.FOODS_ALL = d.foods.map((f, i) => ({ i, name: f.name })).sort((a, b) => a.name.localeCompare(b.name));
  }).catch(() => {});
  window.PlantModel.loadHead().then(h => {
    $('#plantAcc').textContent = `Right on ${pct(h.heldOutAccuracy)} of ${h.heldOut} test photos from photographers it never saw.`;
  }).catch(() => {});
  setMode('food');
  if('serviceWorker' in navigator && location.protocol === 'https:')
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
document.addEventListener('DOMContentLoaded', wire);
