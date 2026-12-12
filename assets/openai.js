/* =====================================================================
   Cam Scan — scan with OpenAI (optional, off by default).

   From Cam Plants' OpenAI second opinion (CamPlants/assets/openai-vision.js),
   with two additions:
   - it also answers the plant's age, from the same visible signs the
     on-device estimate looks for: ice plant young / medium / old, seacliff
     buckwheat young / grown / old (growth stages), or can't tell;
   - its answer can TEACH Model 1 Plants: the photo's fingerprint is filed in
     Model 1's corrections memory with OpenAI's answer, so a close enough photo
     next time is answered on the phone, without OpenAI. That is the honest
     sense in which Model 1 gets smarter — TinyCLIP and the trained head are
     never changed, and only photos very like a taught one are affected.

   The visitor's own API key, never ours:
   - stored only in this browser — for this tab (sessionStorage) unless the
     visitor ticks "remember" (localStorage);
   - sent only to api.openai.com, straight from the browser; Cam Scan has no
     server and never sees it; requests set store:false.
   Anything stored in a browser can be read by scripts running on the page
   (this page also loads transformers.js from jsDelivr), so the settings text
   recommends a project key with a low spending limit.
   ===================================================================== */
'use strict';
(function(root){

const OAI_ENDPOINT = 'https://api.openai.com/v1/responses';
const OAI_DEFAULT_MODEL = 'gpt-5-mini';      // Cam Plants' default; editable, and Test key checks it
const OAI_KEYS = { key: 'camscan.openai.key', model: 'camscan.openai.model', on: 'camscan.openai.on', teach: 'camscan.openai.teach' };
const OAI_TIMEOUT = 45000;
/* OpenAI teaches Model 1 on its own only when it says it is at least this sure */
const OAI_TEACH_SURE = 0.8;

const OAI_TO_CLASS = { iceplant: 'iceplant', seacliff_buckwheat: 'buckwheat', other_plant: 'other',
                       not_a_plant: 'notplant', unsure: 'unsure' };
const OAI_LABEL = { iceplant: 'Iceplant', seacliff_buckwheat: 'Seacliff buckwheat', other_plant: 'Something else',
                    not_a_plant: 'Not a plant', unsure: 'Not sure' };
const OAI_AGES = ['young', 'medium', 'grown', 'old', 'cant_tell'];
/* the ages that mean something for each plant */
const OAI_AGE_FOR = { iceplant: ['young', 'medium', 'old'], seacliff_buckwheat: ['young', 'grown', 'old'] };

const OAI_INSTRUCTIONS = [
  'You identify plants in photos for a California coastal restoration app.',
  'Decide whether the photo shows:',
  '- iceplant: Carpobrotus edulis (highway ice plant): thick, fleshy, finger-long leaves that are sharply',
  '  three-sided; large daisy-like flowers, yellow fading to pink, or pink to magenta; grows as a low mat.',
  '- seacliff_buckwheat: Eriogonum parvifolium: a low, woody, branching shrub with small thick leaves',
  '  (a few mm to about 3 cm) and tiny flowers packed into small round balls, white to pink.',
  '- other_plant: any other plant, including other buckwheats (e.g. Eriogonum fasciculatum,',
  '  Eriogonum latifolium) and other succulents.',
  '- not_a_plant: the photo does not mainly show a plant.',
  '- unsure: the photo is too blurry, far away or ambiguous to tell.',
  'If it is iceplant, also judge how established it looks (age):',
  '- young: one small plant or a few runners with bare ground around it (its shoots grow over 1 m a year).',
  '- medium: a healthy carpet of leaves with no dead material showing.',
  '- old: a thick mat with dead brown leaves or stems underneath, a dying centre, or a whole slope covered.',
  'If it is seacliff_buckwheat, judge its growth stage (age):',
  '- young: a small plant, not yet full size, often with bare ground around it.',
  '- grown: a full, dense, rounded shrub (full size is about 30-60 cm tall and 60 cm wide).',
  '- old: woody and open, with many bare grey or dead stems.',
  '- cant_tell: any other plant, or a close-up that does not show how big the plant is.',
  'Never use medium for buckwheat or grown for iceplant.',
  'Judge only from what is visible. Prefer unsure and cant_tell over guessing.',
  'confidence is your probability (0 to 1) that your plant answer is correct.',
  'evidence: one or two short sentences naming the visible features you used.'
].join('\n');

const OAI_SCHEMA = {
  type: 'object',
  properties: {
    plant: { type: 'string', enum: Object.keys(OAI_TO_CLASS) },
    age: { type: 'string', enum: OAI_AGES },
    confidence: { type: 'number' },
    evidence: { type: 'string' }
  },
  required: ['plant', 'age', 'confidence', 'evidence'],
  additionalProperties: false
};

/* ---------------- pure helpers (tested in test/openai.test.js) ---------------- */
function oaiRequest(dataUrl, model){
  return {
    model: model || OAI_DEFAULT_MODEL,
    store: false,
    max_output_tokens: 2000,       // room for reasoning models' hidden reasoning plus the short JSON answer
    input: [
      { role: 'developer', content: [{ type: 'input_text', text: OAI_INSTRUCTIONS }] },
      { role: 'user', content: [
        { type: 'input_text', text: 'Which of the five answers fits this photo, and how old does it look if it is iceplant or seacliff buckwheat?' },
        { type: 'input_image', image_url: dataUrl, detail: 'auto' }
      ] }
    ],
    text: { format: { type: 'json_schema', name: 'plant_identification', schema: OAI_SCHEMA, strict: true } }
  };
}

/* Pull the structured answer out of a Responses API reply. Throws an Error
   whose message is safe to show (never contains the key). */
function oaiParse(reply){
  if(!reply || typeof reply !== 'object') throw new Error('OpenAI sent an empty reply.');
  if(reply.status === 'incomplete'){
    const why = reply.incomplete_details && reply.incomplete_details.reason;
    throw new Error('OpenAI stopped before answering' + (why ? ' (' + why + ')' : '') + '.');
  }
  for(const item of reply.output || []){
    if(item.type !== 'message') continue;
    for(const c of item.content || []){
      if(c.type === 'refusal') throw new Error('OpenAI declined to answer.');
      if(c.type === 'output_text' && c.text){
        let j;
        try{ j = JSON.parse(c.text); }catch(e){ throw new Error('OpenAI\'s answer was not in the expected format.'); }
        if(!(j.plant in OAI_TO_CLASS)) throw new Error('OpenAI gave an answer outside the five allowed.');
        const conf = Math.max(0, Math.min(1, Number(j.confidence) || 0));
        /* an age only means something for ice plant and buckwheat, each with its own words */
        const age = (OAI_AGE_FOR[j.plant] || []).includes(j.age) ? j.age : null;
        return { plant: j.plant, cls: OAI_TO_CLASS[j.plant], label: OAI_LABEL[j.plant], age,
                 confidence: conf, evidence: String(j.evidence || '').slice(0, 400), model: reply.model || '' };
      }
    }
  }
  throw new Error('OpenAI\'s reply had no answer in it.');
}

/* How OpenAI's answer relates to Model 1's. m1 is Model 1 Plants' class
   (iceplant | buckwheat | other | notplant); m1age is the age on screen. */
function oaiCompare(m1, oai, m1age){
  if(oai.cls === 'unsure') return { agree: null, plantDiffers: false, ageDiffers: false, ageNew: false, text: 'OpenAI couldn\'t tell from this photo' };
  const plantDiffers = oai.cls !== m1;
  const ageGiven = !plantDiffers && !!oai.age;   /* parse only keeps an age that fits the plant */
  const ageDiffers = ageGiven && !!m1age && oai.age !== m1age;   /* both gave an age, and they differ */
  const ageNew = ageGiven && !m1age;                              /* only OpenAI could tell the age */
  return { agree: !plantDiffers, plantDiffers, ageDiffers, ageNew,
           text: plantDiffers ? 'OpenAI disagrees' : ageDiffers ? 'Same plant, different age'
               : ageNew ? 'OpenAI agrees, and adds the age' : 'OpenAI agrees' };
}

/* Should OpenAI's answer be taught to Model 1 without a tap? Only when
   teaching is on, OpenAI names a plant Model 1 knows, says it is sure enough,
   the person hasn't corrected this scan themselves, and it would change
   something: a different plant, a Model 1 answer that was only a guess, or a
   better age than one estimated from the photo. */
function oaiShouldTeach(o){
  const { teach, oai, m1, m1sure, corrected, cmp, ageFromPerson } = o;
  if(!teach || corrected) return false;
  if(!['iceplant', 'buckwheat', 'other'].includes(oai.cls)) return false;
  if(oai.confidence < OAI_TEACH_SURE) return false;
  if(cmp.plantDiffers || !m1sure) return true;
  return (cmp.ageDiffers || cmp.ageNew) && !ageFromPerson;
}

function oaiErrorText(status, body){
  const code = body && body.error && (body.error.code || body.error.type) || '';
  if(status === 401) return 'OpenAI rejected the API key.';
  if(status === 429) return code === 'insufficient_quota'
    ? 'Your OpenAI account has no credit left.' : 'OpenAI is rate-limiting this key; try again shortly.';
  if(status === 404 || code === 'model_not_found') return 'That model name was not found for this key.';
  if(status === 400) return 'OpenAI refused the request — this model may not accept images.';
  return 'OpenAI returned an error (HTTP ' + status + ').';
}

/* ---------------- settings (browser only) ---------------- */
function oaiGet(k){
  try{ return sessionStorage.getItem(OAI_KEYS[k]) || localStorage.getItem(OAI_KEYS[k]) || ''; }catch(e){ return ''; }
}
function oaiSave(key, model, on, remember, teach){
  try{
    for(const s of [sessionStorage, localStorage]) for(const k of Object.values(OAI_KEYS)) s.removeItem(k);
    const s = remember ? localStorage : sessionStorage;
    if(key) s.setItem(OAI_KEYS.key, key);
    s.setItem(OAI_KEYS.model, model || OAI_DEFAULT_MODEL);
    s.setItem(OAI_KEYS.on, on ? '1' : '');
    s.setItem(OAI_KEYS.teach, teach === false ? '0' : '1');
  }catch(e){}
}
function oaiForget(){
  try{ for(const s of [sessionStorage, localStorage]) for(const k of Object.values(OAI_KEYS)) s.removeItem(k); }catch(e){}
}
const oaiEnabled = () => !!(oaiGet('on') && oaiGet('key'));
const oaiTeaches = () => oaiGet('teach') !== '0';
const oaiRemembered = () => { try{ return !!localStorage.getItem(OAI_KEYS.key); }catch(e){ return false; } };

/* ---------------- the call ---------------- */
async function oaiReview(dataUrl){
  const key = oaiGet('key');
  if(!key) throw new Error('No OpenAI key saved.');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), OAI_TIMEOUT);
  let res;
  try{
    res = await fetch(OAI_ENDPOINT, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify(oaiRequest(dataUrl, oaiGet('model') || OAI_DEFAULT_MODEL))
    });
  }catch(e){
    throw new Error(e.name === 'AbortError' ? 'OpenAI took too long to answer.' : 'Could not reach OpenAI — are you offline?');
  }finally{ clearTimeout(t); }
  let body = null;
  try{ body = await res.json(); }catch(e){}
  if(!res.ok) throw new Error(oaiErrorText(res.status, body));
  return oaiParse(body);
}

/* A 16 x 16 green square, to check a key and model without sending a real photo. */
function oaiTestImage(){
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d'); g.fillStyle = '#3c8a3c'; g.fillRect(0, 0, 16, 16);
  return c.toDataURL('image/png');
}

const api = { OAI_ENDPOINT, OAI_DEFAULT_MODEL, OAI_KEYS, OAI_SCHEMA, OAI_TO_CLASS, OAI_LABEL, OAI_INSTRUCTIONS, OAI_TEACH_SURE,
              oaiRequest, oaiParse, oaiCompare, oaiShouldTeach, oaiErrorText,
              oaiGet, oaiSave, oaiForget, oaiEnabled, oaiTeaches, oaiRemembered, oaiReview, oaiTestImage };
if(typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OpenAIScan = api;
})(typeof window !== 'undefined' ? window : globalThis);
