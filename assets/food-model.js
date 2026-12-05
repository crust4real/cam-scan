/* =====================================================================
   Cam Scan — the food half: Cam Ai's Model 1 open-vocabulary food model.

   SigLIP base's picture tower (q4f16, about 52 MB, run in the browser by
   transformers.js) turns the photo into a 768-number direction. Cam Ai
   baked its 316 food names into vectors once (assets/model1-words.bin,
   copied from Cam Ai by tools/build-foods.js), so naming the food is just
   arithmetic: the closest name wins, and how far clear it is of the
   runner-up decides whether it is said plainly, offered as a guess, or
   not said at all. Those bars are Cam Ai's, measured there on 380 photos.

   Added here: a short baked list of things that are NOT food
   (assets/notfood-words.bin, tools/bake-notfood.js). Cam Ai's table only
   holds foods, so on its own it names a dish for a photo of anything;
   when a not-food word fits better than every food, Cam Scan says so —
   and if that word is a plant, offers plant mode. tools/gate-bench.js
   measures it.
   ===================================================================== */
'use strict';
(function(root){

const MODEL_NAME = 'Model 1';
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.0';
const CLIP_MODEL = 'Xenova/siglip-base-patch16-224';
const PROMPT = 'a photo of {}';
/* Cam Ai's gate, unchanged (CamAI/assets/app.js, "THE GATE") */
const CLIP_SURE = 0.015;      /* say it plainly */
const CLIP_SOFT = 0.002;      /* offer it, marked as a guess */
const CLIP_FLOOR = 0.03;      /* below this nothing in the list fits at all */
/* Cam Scan's "is it food?" bar: a not-food word must beat the best food
   by more than this. Set from tools/gate-bench.js (see README). */
const NOT_FOOD_BAR = 0;
const MEM_SURE = 0.85;        /* Cam Ai's corrections memory gate */
const MEM_MAX = 100;
const LOAD_BUDGET = 90000;

const dot = (a, b) => { let s = 0; for(let i = 0; i < a.length && i < b.length; i++) s += a[i] * b[i]; return s; };
function unitVec(data){
  const v = Array.from(data);
  let n = 0; for(const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map(x => x / n);
}
function withTimeout(promise, ms, why){
  let t;
  return Promise.race([promise,
    new Promise((_, rej) => { t = setTimeout(() => rej(new Error(why || 'timeout')), ms); })])
    .finally(() => clearTimeout(t));
}
/* int16 per dimension, one row per label, in label order */
function unpackTable(buf, head){
  const raw = new Int16Array(buf), dim = head.dim, out = [];
  if(raw.length !== head.labels.length * dim) throw new Error('word table is the wrong size');
  for(let i = 0; i < head.labels.length; i++){
    const v = new Float32Array(dim);
    let n = 0;
    for(let k = 0; k < dim; k++){ const x = raw[i * dim + k]; v[k] = x; n += x * x; }
    n = Math.sqrt(n) || 1;
    for(let k = 0; k < dim; k++) v[k] /= n;
    out.push(v);
  }
  return out;
}

/* Is it food? gap > NOT_FOOD_BAR means a not-food word fits better than
   every food; plant says whether that word is one of the plant words. */
function judge(embed, foodVecs, notVecs, plantCount){
  let foodBest = -1, notBest = -1, notIdx = -1;
  for(const v of foodVecs){ const s = dot(embed, v); if(s > foodBest) foodBest = s; }
  notVecs.forEach((v, i) => { const s = dot(embed, v); if(s > notBest){ notBest = s; notIdx = i; } });
  return { gap: notBest - foodBest, foodBest, notBest, notIdx, plant: notIdx >= 0 && notIdx < plantCount };
}
/* every food name, best first, and how far clear the best one is */
function rank(embed, foodVecs){
  const ranked = foodVecs.map((v, i) => ({ i, score: dot(embed, v) })).sort((a, b) => b.score - a.score);
  return { ranked, margin: ranked.length > 1 ? ranked[0].score - ranked[1].score : ranked[0].score };
}

/* ---------------- loading ---------------- */
let DATA = null, dataPromise = null;
function loadData(){
  if(DATA) return Promise.resolve(DATA);
  if(dataPromise) return dataPromise;
  dataPromise = (async () => {
    const get = (f, how) => fetch('assets/' + f).then(r => { if(!r.ok) throw new Error(f + ' missing'); return r[how](); });
    const [fh, fb, nh, nb, foods] = await Promise.all([
      get('model1-words.json', 'json'), get('model1-words.bin', 'arrayBuffer'),
      get('notfood-words.json', 'json'), get('notfood-words.bin', 'arrayBuffer'),
      get('foods.json', 'json')]);
    /* the vectors mean nothing without their order: refuse rather than guess */
    if(foods.labels.length !== fh.labels.length || foods.labels.some((l, i) => l.say !== fh.labels[i]))
      throw new Error('foods.json does not match the word table — run tools/build-foods.js');
    return (DATA = { food: unpackTable(fb, fh), not: unpackTable(nb, nh), notHead: nh, foods: foods.labels });
  })().catch(e => { dataPromise = null; throw e; });
  return dataPromise;
}

let visPromise = null, LIBRARY = null;
function loadVision(onProgress){
  if(visPromise) return visPromise;
  visPromise = (async () => {
    const lib = await import(/* webpackIgnore: true */ LIB);
    LIBRARY = lib;
    const progress_callback = p => {
      if(onProgress && p.status === 'progress' && p.file && /\.onnx$/.test(p.file) && p.total) onProgress(p.progress);
    };
    const [model, processor] = await Promise.all([
      lib.SiglipVisionModel.from_pretrained(CLIP_MODEL, { dtype: 'q4f16', progress_callback }),
      lib.AutoProcessor.from_pretrained(CLIP_MODEL)
    ]);
    return { model, processor };
  })().catch(e => { visPromise = null; throw e; });
  return visPromise;
}
async function embedPhoto(dataUrl, onProgress){
  const vis = await withTimeout(loadVision(onProgress), LOAD_BUDGET, 'slow');
  const pic = await LIBRARY.RawImage.fromURL(dataUrl);
  const out = await vis.model(await vis.processor(pic));
  return unitVec(out.pooler_output.data);
}

/* ---------------- what you taught it ----------------
   Cam Ai's idea: a correction files the photo's fingerprint against the
   food you tapped, and a close enough photo next time gets your answer. */
const MEM_KEY = 'camscan.foodMemory';
function packVec(v){
  let s = '';
  for(const x of v) s += String.fromCharCode(Math.max(0, Math.min(254, Math.round(x * 127) + 127)));
  return btoa(s);
}
function unpackVec(s){
  let raw = '';
  try{ raw = atob(s); }catch(e){ return null; }
  return unitVec(Array.from(raw, c => c.charCodeAt(0) - 127));
}
function memory(){
  try{ return JSON.parse(localStorage.getItem(MEM_KEY) || '[]'); }catch(e){ return []; }
}
function teach(embed, i){
  const v = packVec(embed);
  const mem = memory().filter(m => m.v !== v);
  mem.push({ i, v, at: Date.now() });
  while(mem.length > MEM_MAX) mem.shift();
  try{ localStorage.setItem(MEM_KEY, JSON.stringify(mem)); }catch(e){}
}
function recall(embed){
  let best = null;
  for(const m of memory()){
    const v = unpackVec(m.v);
    if(!v) continue;
    const sim = dot(v, embed);
    if(!best || sim > best.sim) best = { i: m.i, sim };
  }
  return best && best.sim >= MEM_SURE ? best : null;
}
function forget(){ try{ localStorage.removeItem(MEM_KEY); }catch(e){} }

/* One scan, one answer object for the screen:
     { kind: 'food', food, sure, taught, guesses, embed }
     { kind: 'unsure', guesses, embed }       nothing clears Cam Ai's bars
     { kind: 'notfood', plant, word, embed }                              */
async function scan(dataUrl, onProgress){
  const [data, embed] = await Promise.all([loadData(), embedPhoto(dataUrl, onProgress)]);
  const { ranked, margin } = rank(embed, data.food);
  const guesses = ranked.slice(0, 6).map(r => ({ i: r.i, ...data.foods[r.i] }));
  const taught = recall(embed);
  if(taught) return { kind: 'food', food: { i: taught.i, ...data.foods[taught.i] }, sure: true, taught: taught.sim, guesses, embed };
  const j = judge(embed, data.food, data.not, data.notHead.plant);
  if(j.gap > NOT_FOOD_BAR) return { kind: 'notfood', plant: j.plant, word: data.notHead.labels[j.notIdx], guesses, embed };
  const best = ranked[0];
  if(margin < CLIP_SOFT || best.score < CLIP_FLOOR) return { kind: 'unsure', guesses, embed };
  return { kind: 'food', food: guesses[0], sure: margin >= CLIP_SURE, taught: null, margin, guesses, embed };
}
function foodAt(i){ return DATA ? { i, ...DATA.foods[i] } : null; }

const api = { MODEL_NAME, LIB, CLIP_MODEL, PROMPT, CLIP_SURE, CLIP_SOFT, CLIP_FLOOR, NOT_FOOD_BAR, MEM_SURE,
              dot, unitVec, unpackTable, judge, rank, packVec, unpackVec,
              loadData, scan, teach, recall, forget, memory, foodAt };
if(typeof module !== 'undefined' && module.exports) module.exports = api;
else root.FoodModel = api;
})(typeof window !== 'undefined' ? window : globalThis);
