/* =====================================================================
   Cam Scan — the plant half: Model 1 Plants, from Cam Plants.

   This is Cam Plants' scanner, unchanged: the same TinyCLIP file at the
   same precision, the same word list for the plant check, the same
   trained head (assets/plant-head.json, copied from Cam Plants) and the
   same bars. Only the screen around it is new. test/plant.test.js loads
   Cam Plants' own assets/plants.js and fails if any of these drift.

   How an answer is reached, in order (as in Cam Plants):
     1. one TinyCLIP pass gives the photo's 512-number fingerprint and
        scores it against a short list of words ("a plant", "a dog"...)
     2. if you corrected a photo like this before, use that
     3. if the words say it is not a plant, say so
     4. otherwise the head scores ice plant / seacliff buckwheat / other
   Nothing is uploaded: the photo is read on the device.
   ===================================================================== */
'use strict';
(function(root){

const MODEL_NAME = 'Model 1 Plants';
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.0';
const CLIP_MODEL = 'onnx-community/TinyCLIP-ViT-39M-16-Text-19M-YFCC15M-ONNX';
const DTYPE = 'q4f16';
const PROMPT = 'a photo of {}';
const PLANT_WORDS = ['a plant', 'a flower', 'a shrub', 'a succulent', 'leaves',
                     'a garden', 'a hillside covered in plants', 'ground cover'];
const OTHER_WORDS = ['a person', 'a face', 'an animal', 'a bird', 'a dog', 'a cat',
                     'a lizard', 'a squirrel', 'a starfish', 'an insect', 'a car',
                     'a building', 'a room', 'a computer screen', 'a phone',
                     'a plate of food', 'a toy', 'text on paper', 'the sky',
                     'a sandy beach', 'the ocean', 'a road'];
const PLANT_SURE = 0.3;     /* below this share of "plant" words, it is not a plant */
const ANSWER_SURE = 0.7;    /* below this, the answer is offered as a guess */
const MEM_SURE = 0.85;      /* same gate as Model 1's corrections memory */
const MEM_MAX = 100;
const LOAD_BUDGET = 90000;  /* first visit downloads ~40 MB; give it time */
/* where "a plate of food" sits in the list above: when the plant check
   says no and this word took most of the score, Cam Scan says it looks like food */
const FOOD_WORD = PLANT_WORDS.length + OTHER_WORDS.indexOf('a plate of food');

const softmax = z => {
  const m = Math.max(...z), e = z.map(x => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0) || 1;
  return e.map(x => x / s);
};
const dot = (a, b) => { let s = 0; for(let i = 0; i < a.length && i < b.length; i++) s += a[i] * b[i]; return s; };
const unitVec = data => {
  const v = Array.from(data);
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map(x => x / n);
};
function withTimeout(promise, ms, why){
  let t;
  return Promise.race([promise,
    new Promise((_, rej) => { t = setTimeout(() => rej(new Error(why || 'timeout')), ms); })])
    .finally(() => clearTimeout(t));
}

/* three weighted sums over the fingerprint, softmaxed — as in Cam Plants */
function scoreHead(head, embed){
  const p = softmax(head.W.map((w, k) => head.scale * dot(w, embed) + head.b[k]));
  return head.classes.map((c, k) => ({ cls: c, score: p[k] })).sort((a, b) => b.score - a.score);
}
function plantShare(logits){
  const p = softmax(Array.from(logits));
  return p.slice(0, PLANT_WORDS.length).reduce((a, b) => a + b, 0);
}

let HEAD = null;
async function loadHead(){
  if(HEAD) return HEAD;
  const res = await fetch('assets/plant-head.json');
  if(!res.ok) throw new Error('head missing');
  return (HEAD = await res.json());
}

/* ---------------- the age estimate (Cam Scan's, not Cam Plants') ----------------
   Not a trained model and not a measurement: the scan's own fingerprint
   compared with baked descriptions of what young, medium and old ice
   plant look like (assets/age-words.json, tools/age-bench.js). The best
   description in each band speaks for it. A flower close-up shows nothing
   about the plant's size, so "closeup" means it can't tell. */
/* age words per plant: ice plant in years-ish bands, seacliff buckwheat in
   growth stages (see tools/age-bench.js) */
const AGE_FILES = { iceplant: 'assets/age-words.json', buckwheat: 'assets/buckwheat-age-words.json' };
const AGE = {};
async function loadAge(cls = 'iceplant'){
  if(AGE[cls]) return AGE[cls];
  const res = await fetch(AGE_FILES[cls]);
  if(!res.ok) throw new Error('age words missing');
  return (AGE[cls] = await res.json());
}
/* band: the best band, which may be "closeup" (size can't be seen);
   guess: the best real stage, ignoring "closeup", so a close-up still gets a
   rough age the screen can show as a guess */
function estimateAge(embed, baked){
  const best = {};
  baked.band.forEach((b, i) => {
    const z = baked.scale * dot(embed, baked.vecs[i]);
    if(!(b in best) || z > best[b]) best[b] = z;
  });
  /* bias: a fixed handicap on a band that over-matches (buckwheat's "old") */
  const bias = baked.bias || {};
  const q = softmax(baked.bands.map(b => best[b] + (bias[b] || 0)));
  const ranked = baked.bands.map((b, i) => ({ band: b, score: q[i] })).sort((x, y) => y.score - x.score);
  const stages = ranked.filter(r => r.band !== 'closeup');
  const rest = stages.reduce((t, r) => t + r.score, 0) || 1;
  return { band: ranked[0].band, score: ranked[0].score, ranked,
           guess: stages[0].band, guessScore: stages[0].score / rest };
}

let clipPromise = null, LIBRARY = null;
function loadClip(onProgress){
  if(clipPromise) return clipPromise;
  clipPromise = (async () => {
    const lib = await import(/* webpackIgnore: true */ LIB);
    LIBRARY = lib;
    return lib.pipeline('zero-shot-image-classification', CLIP_MODEL, {
      dtype: DTYPE,
      progress_callback: p => {
        if(onProgress && p.status === 'progress' && p.file && /\.onnx$/.test(p.file) && p.total)
          onProgress(p.progress);
      }
    });
  })().catch(err => { clipPromise = null; throw err; });
  return clipPromise;
}

async function look(dataUrl, onProgress){
  const pipe = await withTimeout(loadClip(onProgress), LOAD_BUDGET, 'slow');
  const pic = await LIBRARY.RawImage.fromURL(dataUrl);
  const inputs = await pipe.processor(pic);
  const words = [...PLANT_WORDS, ...OTHER_WORDS].map(w => PROMPT.replace('{}', w));
  const toks = pipe.tokenizer(words, { padding: true, truncation: true });
  const out = await pipe.model({ ...toks, ...inputs });
  const logits = Array.from(out.logits_per_image.data);
  return { embed: unitVec(out.image_embeds.data), plant: plantShare(logits),
           food: softmax(logits)[FOOD_WORD] };
}

/* ---------------- what you taught it (as in Cam Plants) ---------------- */
const MEM_KEY = 'camscan.plantMemory';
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
/* extra (Cam Scan): { age, by } — the ice plant's age band, and who taught
   it ('you' or 'openai'), so a recalled photo brings its age back too */
const MEM_AGES = { iceplant: ['young', 'medium', 'old'], buckwheat: ['young', 'grown', 'old'] };
function teach(embed, cls, extra){
  const v = packVec(embed);
  const mem = memory().filter(m => m.v !== v);
  const e = { cls, v, at: Date.now() };
  if(extra && MEM_AGES[cls] && MEM_AGES[cls].includes(extra.age)) e.age = extra.age;
  if(extra && extra.by === 'openai') e.by = 'openai';
  mem.push(e);
  while(mem.length > MEM_MAX) mem.shift();
  try{ localStorage.setItem(MEM_KEY, JSON.stringify(mem)); }catch(e){}
}
function recall(embed){
  let best = null;
  for(const m of memory()){
    const v = unpackVec(m.v);
    if(!v) continue;
    const sim = dot(v, embed);
    if(!best || sim > best.sim) best = { cls: m.cls, sim, age: m.age || null, by: m.by || 'you' };
  }
  return best && best.sim >= MEM_SURE ? best : null;
}
function forget(){ try{ localStorage.removeItem(MEM_KEY); }catch(e){} }

/* the age estimate never stops a scan: if its file is missing, there is no estimate */
async function ageFor(embed, cls){
  if(!AGE_FILES[cls]) return null;
  try{ return estimateAge(embed, await loadAge(cls)); }catch(e){ return null; }
}

/* One scan, one answer object for the screen:
     { kind: 'plant', cls, score, sure, taught, taughtBy, taughtAge, ranked, embed, age }
       taught: likeness to a remembered photo; taughtBy 'you'|'openai'; taughtAge its saved age
       age: { band: 'young'|'medium'|'old'|'closeup', score, ranked } or null
     { kind: 'notplant', food, embed, ranked }                       */
async function scan(dataUrl, onProgress){
  const [head, seen] = await Promise.all([loadHead(), look(dataUrl, onProgress)]);
  const ranked = scoreHead(head, seen.embed);
  const taught = recall(seen.embed);
  if(taught) return { kind: 'plant', cls: taught.cls, score: null, sure: true, taught: taught.sim, taughtBy: taught.by,
                      taughtAge: taught.age, ranked, embed: seen.embed, age: await ageFor(seen.embed, taught.cls) };
  if(seen.plant < PLANT_SURE)
    return { kind: 'notplant', looksLikeFood: seen.food > 0.5, plant: seen.plant, ranked, embed: seen.embed };
  const top = ranked[0];
  return { kind: 'plant', cls: top.cls, score: top.score, sure: top.score >= ANSWER_SURE, taught: null, ranked, embed: seen.embed,
           age: await ageFor(seen.embed, top.cls) };
}

const api = { MODEL_NAME, LIB, CLIP_MODEL, DTYPE, PROMPT, PLANT_WORDS, OTHER_WORDS,
              PLANT_SURE, ANSWER_SURE, MEM_SURE, MEM_MAX, FOOD_WORD,
              scoreHead, plantShare, softmax, packVec, unpackVec, dot,
              loadHead, look, scan, teach, recall, forget, memory, loadAge, estimateAge, ageFor };
if(typeof module !== 'undefined' && module.exports) module.exports = api;
else root.PlantModel = api;
})(typeof window !== 'undefined' ? window : globalThis);
