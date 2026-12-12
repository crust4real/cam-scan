/* =====================================================================
   Cam Scan — the screens.

   Home → camera → a swipeable story of result cards in the mockup's
   style. The model lives in plant-model.js (Cam Plants' Model 1 Plants);
   the optional OpenAI scan (your own key) is in openai.js. This file only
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
/* Ages per plant.
   Ice plant: rough years. "Under 1 year" follows from shoots growing more than
   1 m a year (Cal-IPC); the other two cut-offs are rough, not sourced.
   Seacliff buckwheat: growth stages, not years: no source gives its age in
   years. Full size is about 1-2 ft tall and 2 ft wide (Theodore Payne plant
   database; Contra Costa Water-Wise). */
const AGE_SETS = {
  iceplant:  { chips: [['young', 'Young'], ['medium', 'Medium'], ['old', 'Old']],
               show: { young: 'Under 1 year', medium: '1–3 years', old: '3+ years' },
               word: { young: 'young', medium: 'medium age', old: 'old' }, whole: 'the whole patch' },
  buckwheat: { chips: [['young', 'Young'], ['grown', 'Grown'], ['old', 'Old']],
               show: { young: 'Young plant', grown: 'Full grown', old: 'Old & woody' },
               word: { young: 'young', grown: 'full grown', old: 'old and woody' }, whole: 'the whole plant' }
};
const ageSet = () => (S.res && S.res.kind === 'plant' && AGE_SETS[S.res.cls]) || null;
/* How to help a seacliff buckwheat at each stage.
   young: Theodore Payne Foundation, "The First Year: Getting Plants Established".
   grown, old: Contra Costa Water-Wise Gardening (Eriogonum parvifolium) and
   Theodore Payne's plant database; "no fertilizer or compost" is Theodore Payne's
   rule for all native plants. */
const BUCKWHEAT_HELP = {
  young: ['Water deep, not often: a long soak, then wait until the top 3–4 inches of soil are dry (often 7–10 days).',
          'Tiny plants dry out faster: water when the top 1–2 inches are dry.',
          'Don\'t let its roots dry out completely while it settles in. Shrubs take about a year.',
          'No fertilizer or compost.',
          'Mulch around it, but keep the mulch 2–3 inches away from the stems.'],
  grown: ['Near the coast it needs almost nothing.',
          'Inland, give it some summer water and afternoon shade.',
          'Prune it once a year for fresh new growth.',
          'No fertilizer or compost.'],
  old:   ['Prune it once a year: it brings back new, vibrant growth.',
          'Near the coast it needs almost nothing. Inland, some summer water and afternoon shade.',
          'No fertilizer or compost.']
};

const PLANTS = {
  iceplant:  { name: 'Iceplant',           tag: 'Invasive',     tone: 'red' },
  buckwheat: { name: 'Seacliff buckwheat', tag: 'Native',       tone: 'green' },
  other:     { name: 'Something else',     tag: 'Not iceplant', tone: 'yellow' }
};
const MB = 40;   /* TinyCLIP, downloaded on the first scan */

const S = { photo: null, res: null, age: null, ageFrom: null, area: '', stream: null, token: 0,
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
    ? 'Model 1 runs on your phone · OpenAI is on: photos also go to OpenAI'
    : 'Runs on your phone · photos are never uploaded';
}

/* ---------------- camera ---------------- */
async function openCamera(){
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
  runScan(c.toDataURL('image/jpeg', 0.9));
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
async function runScan(dataUrl){
  const token = ++S.token;
  Object.assign(S, { photo: dataUrl, res: null, age: null, ageFrom: null, oai: null });
  show('story');
  renderDeck([scanningSlide()]);
  let res;
  try{
    res = await window.PlantModel.scan(dataUrl, p => {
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
  else setEstimate(res.age);
  renderResult();
  /* a photo Model 1 already remembers needs no OpenAI call (it can still be asked) */
  if(!res.taught && oaiOn()) askOpenAI();
}
function renderResult(){
  const r = S.res;
  if(r.kind === 'notplant') return renderDeck([notPlantSlide(r)]);
  if(r.cls === 'iceplant') return renderDeck([plantSlide(r), stepsSlide(), seedSlide(), gypsumSlide(), after60Slide()]);
  if(r.cls === 'buckwheat') return renderDeck([plantSlide(r), helpSlide(), butterflySlide()]);
  return renderDeck([plantSlide(r)]);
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

/* ---------------- slide parts ---------------- */
const photo = (src, cls) => `<div class="photo ${cls || ''}"><div class="frame"><img src="${esc(src)}" alt="Your photo"></div>
  ${cls && cls.includes('wide') ? '' : `<div class="mag">${window.ART.magnifier}</div>`}</div>`;
const doneRow = () => `<div class="done-row">
  <button class="chip solid" type="button" data-act="again">Scan again</button>
  <button class="chip" type="button" data-act="home">Home</button></div>`;

function scanningSlide(){
  return `<div class="slide scanning">
    ${photo(S.photo)}
    <p class="status">Scanning your plant…</p>
    <p class="pct" id="pct">Getting the model ready…</p>
    <p class="note">The first scan downloads the model (about ${MB} MB). After that it is quick and works offline.
      ${oaiOn() ? 'Scan with OpenAI is on, so this photo is also sent to OpenAI with your key.' : 'Your photo stays on this phone.'}</p>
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
function ageChips(){
  const set = ageSet();
  return set ? `<div class="age-row">${set.chips.map(([k, l]) =>
    `<button class="chip${S.age === k ? ' on' : ''}" type="button" data-act="age" data-age="${k}">${l}</button>`).join('')}</div>` : '';
}
const ageShown = () => { const set = ageSet(); return (set && S.age && set.show[S.age]) || '?'; };
function plantSlide(r){
  const p = PLANTS[r.cls];
  return `<div class="slide">
    ${photo(S.photo)}
    <p class="big">Plant:</p>
    <p class="big">${esc(p.name)}</p>
    <p class="tag-word ${p.tone}">${esc(p.tag)}</p>
    ${AGE_SETS[r.cls] ? `<p class="big">Age:</p>
      <p class="big" id="ageYears">${ageShown()}</p>
      ${ageChips()}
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
function helpTips(){
  const t = BUCKWHEAT_HELP[S.age];
  return t ? t.map(x => `<li>${esc(x)}</li>`).join('') : '<li>Tap its age to see how to help it.</li>';
}
function helpSlide(){
  return `<div class="slide">
    <p class="huge">How to help it</p>
    <p class="mid" id="helpAge">${ageShown() === '?' ? 'How old is it?' : ageShown()}</p>
    ${ageChips()}
    <ul class="help-list" id="helpTips">${helpTips()}</ul>
    <p class="note">Young plants: Theodore Payne Foundation, <i>The First Year</i>. Grown and old: Contra Costa
      Water-Wise Gardening and Theodore Payne's plant database. The age is a rough estimate: tap the right one.</p>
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
    <p class="small">${r.looksLikeFood ? 'That looks like food. Cam Scan only scans plants.'
      : 'Get closer, so the plant fills most of the photo.'}</p>
    ${oaiBox()}
    <div class="teach">${plantTeach('Or is it one of these?')}</div>
    ${doneRow()}
  </div>`;
}

/* ---------- OpenAI's answer (optional) ---------- */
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
    <p class="oai-answer">${esc(a.label)}${a.age && AGE_SETS[a.cls] ? ' · ' + AGE_SETS[a.cls].word[a.age] : ''}</p>
    <p class="oai-line">${pct(a.confidence)} sure · ${esc(c.text)}${c.plantDiffers ? ` (Model 1: ${esc(m1)})` : ''}</p>
    ${a.evidence ? `<p class="oai-why">${esc(a.evidence)}</p>` : ''}
    ${o.applied ? `<p class="oai-line">${o.applied === 'auto' ? 'Taught to Model 1 automatically' : 'Taught to Model 1'} — next time it answers this photo itself</p>`
      : canUse ? '<button class="chip solid" type="button" data-act="use-oai">Use OpenAI\'s answer</button>' : ''}
    <p class="oai-fine">${esc(a.model || 'OpenAI')} · its accuracy on these plants isn't measured</p>
  </div>`;
}
function drawOai(){ const b = $('#oaiBox'); if(b) b.innerHTML = oaiInner(); }
async function askOpenAI(){
  if(!OAI() || !S.photo || !S.res) return;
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
async function useOpenAI(how){
  const o = S.oai, token = S.token;
  if(!o || !o.ans || !S.res || !OAI_TEACHABLE.includes(o.ans.cls)) return;
  const a = o.ans, changed = S.res.kind !== 'plant' || S.res.cls !== a.cls;
  S.res = { ...S.res, kind: 'plant', cls: a.cls, sure: true, corrected: false, oaiTaught: true,
            oaiChanged: changed || !!S.res.oaiChanged };
  /* OpenAI's age wins unless you set one for this same plant */
  if(a.age && (changed || S.ageFrom !== 'you')){ S.age = a.age; S.ageFrom = 'openai'; }
  else if(changed) await reAge();
  if(token !== S.token) return;
  window.PlantModel.teach(S.res.embed, a.cls, { age: S.age, by: 'openai' });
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
  $('#oaiStatus').textContent = msg || (O.oaiEnabled() ? 'On: photos also go to OpenAI.'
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
    msg = `Works: ${r.model || 'OpenAI'} answered "${r.label}".` + (O.oaiEnabled() ? '' : ' Tick "Scan with OpenAI" and Save to use it.');
  }catch(e){ msg = 'Test failed: ' + e.message; }
  drawSettings(msg);
}

/* ---------------- interactions ---------------- */
function ageNote(){
  if(S.ageFrom === 'you') return 'You set this';
  if(S.ageFrom === 'openai') return 'From OpenAI · tap to change';
  if(S.ageFrom === 'taught') return 'Remembered for this photo · tap to change';
  if(S.ageFrom === 'photo') return 'Estimated from the photo · tap to change';
  if(S.ageFrom === 'guess') return `Rough guess: it's a close-up · photograph ${(ageSet() || AGE_SETS.iceplant).whole}, or tap one`;
  return 'Tap one';
}
/* the photo's estimate: a clear stage, or on a close-up its best guess */
function setEstimate(est){
  if(!est){ S.age = null; S.ageFrom = null; return; }
  if(est.band !== 'closeup'){ S.age = est.band; S.ageFrom = 'photo'; }
  else{ S.age = est.guess; S.ageFrom = 'guess'; }
}
/* the plant changed (you or OpenAI corrected it): estimate the age again for
   the new plant, unless you already set one that fits it */
async function reAge(){
  const set = ageSet();
  if(!set || (S.ageFrom === 'you' && set.show[S.age])) return;
  setEstimate(await window.PlantModel.ageFor(S.res.embed, S.res.cls));
}
function setAge(age){
  S.age = age;
  S.ageFrom = 'you';
  drawAge();
  /* a photo already in Model 1's memory keeps the age you set */
  const r = S.res;
  if(r && r.kind === 'plant' && AGE_SETS[r.cls] && (r.taught || r.corrected || r.oaiTaught))
    window.PlantModel.teach(r.embed, r.cls, { age });
}
function drawAge(){
  $$('[data-act=age]').forEach(b => b.classList.toggle('on', b.dataset.age === S.age));
  $$('#gypsum tr').forEach(tr => tr.classList.toggle('on', tr.dataset.row === S.age));
  const y = $('#ageYears'), n = $('#ageNote'), h = $('#helpTips'), ha = $('#helpAge');
  if(y) y.textContent = ageShown();
  if(n) n.textContent = ageNote();
  if(h) h.innerHTML = helpTips();
  if(ha) ha.textContent = ageShown() === '?' ? 'How old is it?' : ageShown();
}
function updateCalc(){
  const out = $('#lbs');
  if(!out) return;
  const a = parseFloat(S.area);
  out.textContent = a > 0
    ? `${+(a * PER_SQFT[0]).toFixed(1)}–${+(a * PER_SQFT[1]).toFixed(1)} lbs of gypsum`
    : 'Type your patch size';
}
async function teachPlant(cls){
  if(!S.res) return;
  const token = S.token, changed = S.res.kind !== 'plant' || S.res.cls !== cls;
  S.res = { ...S.res, kind: 'plant', cls, score: null, sure: true, taught: null, oaiTaught: false, corrected: true };
  if(changed) await reAge();
  if(token !== S.token) return;
  window.PlantModel.teach(S.res.embed, cls, { age: S.ageFrom === 'you' ? S.age : null });
  renderResult();
}
async function sample(){
  try{
    const blob = await fetch('assets/img/sample-iceplant.jpg').then(r => r.blob());
    runScan(await readPhoto(blob));
  }catch(e){}
}
function memNote(){
  const p = window.PlantModel.memory().length;
  $('#memNote').textContent = p ? `It remembers ${p} plant photo${p === 1 ? '' : 's'} on this phone.` : 'Nothing taught yet.';
}

const ACTS = {
  scan: () => openCamera(),
  shoot,
  home: () => show('home'),
  again: () => openCamera(),
  retry: () => S.photo && runScan(S.photo),
  sample,
  about: () => { memNote(); show('about'); },
  forget: () => { window.PlantModel.forget(); memNote(); },
  prev: () => go(-1),
  next: () => go(1),
  age: b => setAge(b.dataset.age),
  wrong: b => { const w = b.parentElement.querySelector('.wrong'); if(w) w.hidden = !w.hidden; },
  'teach-plant': b => teachPlant(b.dataset.cls),
  settings: () => show('settings'),
  'ask-oai': () => askOpenAI(),
  'use-oai': () => useOpenAI('you')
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
    try{ runScan(await readPhoto(f)); }catch(err){}
  });
  let raf = 0;
  $('#deck').addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(onSlide); });
  document.addEventListener('input', e => {
    if(e.target.id === 'area'){ S.area = e.target.value; updateCalc(); }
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
    if(saveSettings()) drawSettings(OAI().oaiEnabled() ? 'Saved. Photos now also go to OpenAI.' : 'Saved.');
  });
  $('#oaiTest').addEventListener('click', testKey);
  $('#oaiForget').addEventListener('click', () => { OAI().oaiForget(); drawSettings('Key forgotten. Nothing is sent to OpenAI.'); });
  homeFine();
  window.PlantModel.loadHead().then(h => {
    $('#plantAcc').textContent = `Right on ${pct(h.heldOutAccuracy)} of ${h.heldOut} test photos from photographers it never saw.`;
  }).catch(() => {});
  if('serviceWorker' in navigator && location.protocol === 'https:')
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
document.addEventListener('DOMContentLoaded', wire);
