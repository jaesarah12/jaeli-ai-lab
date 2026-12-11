// ===========================================================
// Coachly - script.js
// JavaScript = the part that DOES things: handles taps, saves data, and
// builds the screens. A "function" is a named block of reusable instructions.
// "localStorage" is a small storage box in the visitor's browser that keeps
// data even after the page is closed. "JSON" is a text format for saving objects.
// This whole file is wrapped in (function(){ ... })() so its names stay private.
// Comment syntax in JavaScript looks like this.
// ===========================================================
(function(){
"use strict";

/* ---------- Plan & exercise library (apartment gym: racks, dumbbells, cables, kettlebells, med balls, rope) ---------- */
const LIB = {
  "Upper Push": [["Dumbbell Bench Press",25,10],["Incline Dumbbell Press",20,10],["Dumbbell Shoulder Press",15,10],["Cable Chest Fly",15,12],["Lateral Raise",8,12],["Rope Triceps Pushdown",20,12]],
  "Lower Push": [["Goblet Squat",35,10],["Barbell Back Squat",65,8],["Bulgarian Split Squat",15,10],["Dumbbell Step-Up",15,10],["Walking Lunge",15,12]],
  "Upper Pull": [["Lat Pulldown",50,10],["Seated Cable Row",45,10],["Single-Arm Dumbbell Row",25,10],["Rope Face Pull",20,12],["Dumbbell Biceps Curl",15,10],["Hammer Curl",15,10]],
  "Lower Pull": [["Romanian Deadlift",65,10],["Hip Thrust",85,10],["Kettlebell Swing",26,15],["Single-Leg RDL",20,10],["Cable Pull-Through",30,12]],
  "Core & More": [["Dead Bug",0,10],["Pallof Press",15,10],["Side Plank (sec)",0,30],["Bird Dog",0,10],["Med Ball Slam",10,12]]
};
const TYPES = Object.keys(LIB);
const SPLIT = {1:"Upper Push",2:"Lower Push",3:"Upper Pull",4:"Lower Pull",5:"Core & More"}; // by getDay()
const REST_SECONDS = 90;
// KEY is the name under which all your data is stored in localStorage.
const KEY = "coachly.v1";
const LEVELS = ["Walk-On","Starter","Varsity","Captain","All-Conference","All-American","Legend"];
const XP_PER_LEVEL = 1000;

/* ---------- Small helpers ---------- */
// Helper that builds an HTML element (a tag) in JavaScript, with its attributes and contents.
function h(tag, attrs, ...kids){
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs){
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()){ if (c == null || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); }
  return el;
}
const svgNS = "http://www.w3.org/2000/svg";
// Same idea as h(), but for SVG elements (used for the step ring and charts).
function s(tag, attrs, ...kids){ const el = document.createElementNS(svgNS, tag); for (const k in attrs||{}) el.setAttribute(k, attrs[k]); for (const c of kids) el.append(c instanceof Node ? c : document.createTextNode(String(c))); return el; }
const pad = n => String(n).padStart(2,"0");
const dkey = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const fromKey = k => { const [y,m,d] = k.split("-").map(Number); return new Date(y, m-1, d); };
const addDays = (d,n) => { const x = new Date(d); x.setDate(x.getDate()+n); return x; };
const fmt = n => Math.round(n).toLocaleString();
const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const LONGDAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const shortDate = k => { const d = fromKey(k); return d.toLocaleDateString(undefined,{month:"short",day:"numeric"}); };
const clampNum = (v, min, max) => { const n = parseFloat(v); if (!isFinite(n)) return 0; return Math.min(max, Math.max(min, n)); };
const uid = () => Math.random().toString(36).slice(2,10);
const libEntry = name => { for (const t of TYPES) for (const e of LIB[t]) if (e[0] === name) return e; return null; };

/* ---------- State ---------- */
// Creates fake example data so a brand-new user can see how the app looks before adding real workouts.
function sampleState(){
  const today = new Date(); today.setHours(0,0,0,0);
  const workouts = [];
  let week = 0;
  for (let i = 22; i >= 1; i--){
    const d = addDays(today, -i);
    const wd = d.getDay();
    if (wd === 0 || wd === 6) continue;
    if (i === 10 || i === 17) continue; // a couple of missed days, like real life
    if (wd === 1) week++;
    const type = SPLIT[wd];
    const exercises = LIB[type].slice(0,4).map(([name, base, reps]) => {
      const w = base === 0 ? 0 : base + Math.floor(week/1) * (base >= 50 ? 5 : 2.5);
      return { name, sets: [0,1,2].map(j => ({ w, r: Math.max(5, reps - (j===2?2:0)) })) };
    });
    workouts.push({ id: uid(), date: dkey(d), type, minutes: 48 + ((i*7)%17), exercises });
  }
  const steps = {};
  const sampleSteps = [9200,10450,7800,11230,6400,9800,8650];
  for (let i = 7; i >= 1; i--) steps[dkey(addDays(today,-i))] = sampleSteps[7-i];
  steps[dkey(today)] = 6420;
  return { workouts, steps, active: null, sample: true };
}
// Reads your saved data back out of localStorage (the browser's storage) when the app opens.
function load(){
  try { const raw = localStorage.getItem(KEY); if (raw){ const st = JSON.parse(raw); if (st && Array.isArray(st.workouts) && st.steps) return st; } } catch(e){}
  return sampleState();
}
// Saves all your data into localStorage so it is still there after you refresh or close the app.
function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} }
// S is the single object holding ALL app data (your "state"). Everything reads and writes to S.
let S = load();
let view = "today";
let restEnd = 0, restTotal = REST_SECONDS, restTick = null;
let armed = null; // id of a two-step destructive button that is waiting for its second tap
let formMsg = "";

/* ---------- Derived numbers ---------- */
// Returns your workouts sorted by date (oldest to newest).
function sorted(){ return S.workouts.slice().sort((a,b)=> a.date < b.date ? -1 : a.date > b.date ? 1 : 0); }
// Crunches your data into useful numbers: personal bests, PRs, total volume, and XP.
function analyze(){
  const best = {}, prs = [], prByWorkout = {};
  let volume = 0, sets = 0;
  for (const w of sorted()){
    prByWorkout[w.id] = [];
    for (const ex of w.exercises){
      const top = Math.max(0, ...ex.sets.map(x=>x.w));
      for (const st of ex.sets){ volume += st.w * st.r; sets++; }
      if (best[ex.name] != null && top > best[ex.name].w){ prs.push({name:ex.name, w:top, date:w.date}); prByWorkout[w.id].push(ex.name); }
      if (best[ex.name] == null || top > best[ex.name].w) best[ex.name] = { w: top, date: w.date };
    }
  }
  const tenK = Object.values(S.steps).filter(v => v >= 10000).length;
  const xp = sets*10 + S.workouts.length*50 + prs.length*25 + tenK*20;
  return { best, prs, prByWorkout, volume, sets, tenK, xp };
}
// Counts how many days in a row you have worked out (weekends do not break it).
function streak(){
  const done = new Set(S.workouts.map(w=>w.date));
  let d = new Date(); d.setHours(0,0,0,0);
  let n = 0, first = true;
  for (let i = 0; i < 400; i++){
    const wd = d.getDay(), k = dkey(d);
    if (done.has(k)) n++;
    else if (wd !== 0 && wd !== 6 && !first) break; // weekends are rest days and never break a streak
    first = false;
    d = addDays(d, -1);
  }
  return n;
}
// Figures out the Monday that starts the week a date belongs to.
function weekStart(d){ const x = new Date(d); x.setHours(0,0,0,0); const wd = x.getDay(); return addDays(x, wd === 0 ? -6 : 1 - wd); }
// Looks up how you did an exercise last time, so it can show "last 25 x 10".
function lastPerf(name){
  const list = sorted();
  for (let i = list.length-1; i >= 0; i--){ const ex = list[i].exercises.find(e=>e.name===name); if (ex) return ex.sets; }
  return null;
}
// Turns your XP into a level name (Walk-On, Starter, Varsity...) and progress to the next one.
function level(xp){ const i = Math.min(LEVELS.length-1, Math.floor(xp / XP_PER_LEVEL)); return { name: LEVELS[i], idx: i, pct: i === LEVELS.length-1 ? 100 : (xp % XP_PER_LEVEL) / XP_PER_LEVEL * 100, toNext: XP_PER_LEVEL - (xp % XP_PER_LEVEL) }; }

/* ---------- Shell ---------- */
const ICONS = {
  today: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  log: "M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11",
  progress: "M4 19V5M4 19h16M8 15l3-4 3 2 5-6",
  history: "M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4"
};
// Builds the four bottom tab buttons and highlights the one you are on.
function renderTabs(){
  const tabs = document.getElementById("tabs");
  tabs.replaceChildren(...[["today","Today"],["log", S.active ? "Workout •" : "Workout"],["progress","Progress"],["history","History"]].map(([id,label]) => {
    const svg = s("svg",{viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"2","stroke-linecap":"round","stroke-linejoin":"round"}, s("path",{d:ICONS[id]}));
    return h("button",{type:"button","aria-current": view===id ? "page" : null, onclick:()=>go(id)}, svg, label);
  }));
}
// Builds the little streak and level pills in the top bar.
function renderPills(a){
  const lv = level(a.xp);
  document.getElementById("pills").replaceChildren(
    h("span",{class:"pill num",title:"Workout streak (weekends don't break it)"}, h("i",{class:"dot"}), streak()+" day streak"),
    h("span",{class:"pill lvl",title:a.xp+" XP"}, h("i",{class:"dot"}), lv.name)
  );
}
// Switches which screen/tab you are viewing and re-draws the page.
function go(v){ view = v; armed = null; formMsg = ""; render(); window.scrollTo({top:0}); }
// The main function that re-draws the whole screen whenever something changes.
function render(){
  const a = analyze();
  renderPills(a); renderTabs();
  const app = document.getElementById("app");
  const views = { today: viewToday, log: viewLog, progress: viewProgress, history: viewHistory };
  app.replaceChildren(views[view](a));
  renderRest();
  document.getElementById("exlist").replaceChildren(...TYPES.flatMap(t => LIB[t].map(e => h("option",{value:e[0]}))));
}
// Makes a "tap twice to confirm" button so you don't delete things by accident.
function twoStep(id, label, armedLabel, action, cls){
  const on = armed === id;
  return h("button",{type:"button", class:"btn small warn "+(cls||"")+(on?" armed":""), onclick:()=>{ if (on){ armed = null; action(); } else { armed = id; render(); } }}, on ? armedLabel : label);
}

/* ---------- Today ---------- */
// Picks the motivational coach message shown at the top of the Today screen.
function coachLine(a){
  const now = new Date(), wd = now.getDay(), k = dkey(now);
  if (S.active) return ["You're mid-workout.","Finish strong. Your sets are waiting."];
  if (S.workouts.some(w=>w.date===k)) return ["Today's work is done.","Rest up, eat well, and close out your steps."];
  if (wd === 0 || wd === 6) return ["Rest day.","Recovery is part of training. A walk still counts."];
  const lines = [
    ["The hard worker does something about it.","Let's get today's session in."],
    ["Show up first.","Motivation usually catches up by the second set."],
    ["One more rep than last time is a win.","Check the numbers from your last session below."],
    ["Small sessions add up.","Forty minutes today beats a perfect plan tomorrow."]
  ];
  return lines[now.getDate() % lines.length];
}
// Builds the entire "Today" screen (coach message, week strip, plan, steps, stats).
function viewToday(a){
  const now = new Date(), wd = now.getDay(), k = dkey(now);
  const [line, sub] = coachLine(a);
  const kids = [];
  if (S.sample){
    kids.push(h("div",{class:"banner"}, h("span",null,"These are sample workouts so you can see how Coachly works."),
      twoStep("clear","Start fresh","Tap again to clear", ()=>{ S = {workouts:[],steps:{},active:null,sample:false}; restEnd = 0; save(); render(); })));
  }
  kids.push(h("section",{class:"coach"}, h("div",{class:"eyebrow"}, LONGDAYS[wd]+" · "+now.toLocaleDateString(undefined,{month:"long",day:"numeric"})), h("p",{class:"line"}, line), h("p",{class:"muted"}, sub)));

  // week strip
  const ws = weekStart(now), done = new Set(S.workouts.map(w=>w.date));
  kids.push(h("section",{class:"week","aria-label":"This week"}, ...[0,1,2,3,4,5,6].map(i => {
    const d = addDays(ws,i), dk = dkey(d), dw = d.getDay(), isRest = dw===0||dw===6;
    const cls = "day"+(done.has(dk)?" done":isRest?" off":"")+(dk===k?" today":"");
    return h("div",{class:cls, title: isRest ? "Rest day" : SPLIT[dw]}, DAYS[dw], h("b",{class:"num"}, d.getDate()), h("span",{class:"mark"}, done.has(dk) ? "✓" : isRest ? "–" : ""));
  })));

  // plan
  const type = SPLIT[wd];
  const doneToday = S.workouts.find(w=>w.date===k);
  const plan = h("section",{class:"card plan"});
  if (S.active){
    plan.append(h("div",{class:"eyebrow"},"In progress"), h("h2",{class:"big"}, S.active.type), h("p",{class:"muted"}, S.active.exercises.length+" exercises · started "+new Date(S.active.start).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"})),
      h("div",{style:"height:12px"}), h("button",{type:"button",class:"btn primary block",onclick:()=>go("log")},"Resume workout"));
  } else if (doneToday){
    plan.append(h("div",{class:"eyebrow"},"Completed today"), h("h2",{class:"big"}, doneToday.type), h("p",{class:"muted"}, doneToday.exercises.reduce((n,e)=>n+e.sets.length,0)+" sets · "+fmt(doneToday.exercises.reduce((v,e)=>v+e.sets.reduce((x,st)=>x+st.w*st.r,0),0))+" lb moved"));
  } else if (!type){
    plan.append(h("div",{class:"eyebrow"},"Today's plan"), h("h2",{class:"big"},"Rest day"), h("p",{class:"muted"},"Want to train anyway? Pick any session."), h("div",{style:"height:12px"}), h("button",{type:"button",class:"btn ghost block",onclick:()=>go("log")},"Choose a workout"));
  } else {
    plan.append(h("div",{class:"eyebrow"},"Today's plan"), h("h2",{class:"big"}, type),
      h("ul",{class:"exlist"}, ...LIB[type].slice(0,4).map(([name]) => {
        const lp = lastPerf(name);
        return h("li",null, h("span",null,name), h("span",{class:"muted num"}, lp ? "last "+lp[0].w+" × "+lp[0].r : "new"));
      })),
      h("button",{type:"button",class:"btn primary block",onclick:()=>startWorkout(type)},"Start "+type));
  }
  kids.push(plan);

  // steps
  const steps = S.steps[k] || 0, pct = Math.min(1, steps/10000), R = 48, C = 2*Math.PI*R;
  const ring = h("div",{class:"ring"});
  ring.append(s("svg",{viewBox:"0 0 112 112"},
    s("circle",{cx:56,cy:56,r:R,fill:"none",stroke:"var(--surface-2)","stroke-width":10}),
    s("circle",{cx:56,cy:56,r:R,fill:"none",stroke: pct>=1 ? "var(--good)" : "var(--accent-2)","stroke-width":10,"stroke-linecap":"round","stroke-dasharray":C,"stroke-dashoffset":C*(1-pct)})),
    h("div",{class:"center"}, h("b",{class:"num"}, fmt(steps)), h("small",null,"of 10,000")));
  const stepIn = h("input",{type:"number",id:"stepsExact",inputmode:"numeric",min:"0",max:"100000",placeholder:"Set total",value: steps || ""});
  kids.push(h("section",{class:"card stepscard"}, ring, h("div",{class:"stack",style:"min-width:0"},
    h("div",null, h("h3",null,"Daily steps"), h("p",{class:"muted",style:"font-size:13px"}, pct>=1 ? "Goal hit. 10K Club! 🎉" : fmt(10000-steps)+" to go")),
    h("div",{class:"stepbtns"}, ...[500,1000,2500].map(n => h("button",{type:"button",class:"btn small",onclick:()=>setSteps(steps+n)},"+"+fmt(n)))),
    h("div",{class:"stepinput"}, stepIn, h("button",{type:"button",class:"btn small ghost",onclick:()=>setSteps(stepIn.value)},"Save")))));

  // stats
  const wkCount = S.workouts.filter(w => fromKey(w.date) >= ws).length;
  const lv = level(a.xp);
  kids.push(h("section",{class:"stats"},
    h("div",{class:"stat"}, h("b",{class:"num"}, streak()), h("span",null,"day streak")),
    h("div",{class:"stat"}, h("b",{class:"num"}, wkCount+"/5"), h("span",null,"this week")),
    h("div",{class:"stat"}, h("b",{class:"num"}, a.prs.length), h("span",null,"PRs set"))));
  kids.push(h("section",{class:"card"}, h("div",{class:"row between"}, h("h3",null,"Level: "+lv.name), h("span",{class:"muted num",style:"font-size:13px"}, fmt(a.xp)+" XP")),
    h("div",{class:"bar"}, h("i",{style:"width:"+lv.pct+"%"})),
    h("p",{class:"muted",style:"font-size:13px;margin-top:6px"}, lv.idx === LEVELS.length-1 ? "Top level reached." : fmt(lv.toNext)+" XP to "+LEVELS[lv.idx+1]+". Every set, PR and 10K day earns XP.")));
  return h("div",{class:"view"}, ...kids);
}
// Updates your step count for today, saves it, and celebrates if you hit 10,000.
function setSteps(v){
  const k = dkey(new Date()), before = S.steps[k] || 0, n = Math.round(clampNum(v,0,100000));
  S.steps[k] = n; save(); render();
  if (before < 10000 && n >= 10000) confetti(80);
}

/* ---------- Workout ---------- */
let chosenType = null;
// Starts a new workout session of the chosen type and switches to the Workout screen.
function startWorkout(type){
  S.active = { type, start: Date.now(), exercises: LIB[type].slice(0,4).map(([name,base,reps]) => newExercise(name, base, reps)) };
  save(); ensureTick(); go("log");
}
// Sets up one exercise with its sets, pre-filling weights from last time if possible.
function newExercise(name, base, reps){
  const lp = lastPerf(name);
  const e = libEntry(name);
  const w = lp ? lp[0].w : (base != null ? base : e ? e[1] : 0);
  const r = lp ? lp[0].r : (reps != null ? reps : e ? e[2] : 10);
  return { name, sets: [0,1,2].map(()=>({ w, r, done:false })) };
}
// Builds the "Workout" screen where you log your sets, weights, and reps.
function viewLog(a){
  if (!S.active){
    const today = SPLIT[new Date().getDay()];
    if (!chosenType) chosenType = today || TYPES[0];
    return h("div",{class:"view"},
      h("div",null, h("div",{class:"eyebrow"},"New workout"), h("h2",{class:"big"},"What are we training?")),
      h("div",{class:"typegrid"}, ...TYPES.map(t => h("button",{type:"button",class:"typebtn","aria-pressed": String(chosenType===t), onclick:()=>{ chosenType = t; render(); }}, t, h("small",null, t===today ? "Today's plan" : LIB[t].length+" exercises")))),
      h("button",{type:"button",class:"btn primary block",onclick:()=>startWorkout(chosenType)},"Start "+chosenType));
  }
  const act = S.active;
  const kids = [h("div",{class:"row between",style:"align-items:flex-end"},
    h("div",null, h("div",{class:"eyebrow"},"Workout in progress"), h("h2",{class:"big"}, act.type)),
    h("div",{style:"text-align:right"}, h("div",{class:"eyebrow"},"Time"), h("div",{id:"elapsed",class:"num",style:"font-family:var(--display);font-size:28px;font-weight:800"}, elapsed())))];

  act.exercises.forEach((ex, ei) => {
    const lp = lastPerf(ex.name);
    const best = a.best[ex.name];
    const grid = h("div",{class:"sets"}, h("span",{class:"hd"},"Set"), h("span",{class:"hd"},"Last"), h("span",{class:"hd"},"lb"), h("span",{class:"hd"},"Reps"), h("span",{class:"hd"},"Done"));
    ex.sets.forEach((st, si) => {
      const prev = lp && lp[si] ? lp[si].w+" × "+lp[si].r : "—";
      const wIn = h("input",{type:"number",id:`w-${ei}-${si}`,inputmode:"decimal",min:"0",max:"2000",step:"2.5",value:st.w,"aria-label":ex.name+" set "+(si+1)+" weight",oninput:e=>{ st.w = clampNum(e.target.value,0,2000); save(); }});
      const rIn = h("input",{type:"number",id:`r-${ei}-${si}`,inputmode:"numeric",min:"0",max:"500",value:st.r,"aria-label":ex.name+" set "+(si+1)+" reps",oninput:e=>{ st.r = Math.round(clampNum(e.target.value,0,500)); save(); }});
      const isPR = st.done && best && st.w > best.w;
      grid.append(
        h("span",{class:"num"+(st.done?" setrow-done":""),style:"text-align:center;padding:9px 0"}, si+1),
        h("span",{class:"prev num"}, prev, isPR ? h("span",{class:"tag"},"PR") : null),
        wIn, rIn,
        h("button",{type:"button",class:"check"+(st.done?" on":""),"aria-pressed":String(st.done),"aria-label":"Mark set "+(si+1)+" done",onclick:()=>{
          st.done = !st.done; save();
          if (st.done){ startRest(); if (best && st.w > best.w) confetti(40); }
          render();
        }}, "✓"));
    });
    kids.push(h("section",{class:"card ex"},
      h("div",{class:"row between"}, h("span",{class:"name"}, ex.name), best ? h("span",{class:"muted num",style:"font-size:13px"},"Best "+best.w+" lb") : h("span",{class:"muted",style:"font-size:13px"},"First time")),
      grid,
      h("div",{class:"exfoot"},
        h("button",{type:"button",class:"btn small ghost",onclick:()=>{ const last = ex.sets[ex.sets.length-1] || {w:0,r:10}; ex.sets.push({w:last.w,r:last.r,done:false}); save(); render(); }},"+ Add set"),
        h("div",{class:"row",style:"gap:6px"},
          ex.sets.length > 1 ? h("button",{type:"button",class:"btn small ghost",onclick:()=>{ ex.sets.pop(); save(); render(); }},"− Set") : null,
          twoStep("rmex-"+ei,"Remove","Tap to remove", ()=>{ act.exercises.splice(ei,1); save(); render(); })))));
  });

  const exInput = h("input",{type:"text",id:"addExercise",list:"exlist",maxlength:"40",placeholder:"Add exercise (type or pick)",autocomplete:"off"});
  const addIt = () => {
    const name = exInput.value.replace(/\s+/g," ").trim().slice(0,40);
    if (!name){ formMsg = "Type an exercise name first."; render(); return; }
    act.exercises.push(newExercise(name)); formMsg = ""; save(); render();
  };
  exInput.addEventListener("keydown", e => { if (e.key === "Enter"){ e.preventDefault(); addIt(); } });
  kids.push(h("section",{class:"stack"},
    h("div",{class:"addex"}, exInput, h("button",{type:"button",class:"btn small",onclick:addIt},"Add")),
    formMsg ? h("p",{class:"msg",role:"alert"}, formMsg) : null,
    h("button",{type:"button",class:"btn primary block",onclick:finishWorkout},"Finish workout"),
    h("div",{style:"text-align:center"}, twoStep("discard","Discard workout","Tap again to discard", ()=>{ S.active = null; restEnd = 0; save(); go("today"); }))));
  return h("div",{class:"view"}, ...kids);
}
// Returns how long the current workout has been going, as a timer string.
function elapsed(){ if (!S.active) return "0:00"; const sec = Math.floor((Date.now()-S.active.start)/1000); const m = Math.floor(sec/60); return (m>=60 ? Math.floor(m/60)+":"+pad(m%60) : m)+":"+pad(sec%60); }
// Saves the finished workout, calculates PRs and XP, and shows the summary pop-up.
function finishWorkout(){
  const act = S.active;
  const exercises = act.exercises.map(ex => ({ name: ex.name, sets: ex.sets.filter(st=>st.done).map(st=>({w:st.w, r:st.r})) })).filter(ex=>ex.sets.length);
  if (!exercises.length){ formMsg = "Check off at least one set before finishing."; render(); return; }
  const before = analyze();
  const minutes = Math.max(1, Math.round((Date.now()-act.start)/60000));
  const w = { id: uid(), date: dkey(new Date()), type: act.type, minutes, exercises };
  S.workouts.push(w); S.active = null; restEnd = 0; formMsg = ""; save();
  const after = analyze();
  const prs = after.prByWorkout[w.id] || [];
  const sets = exercises.reduce((n,e)=>n+e.sets.length,0);
  const vol = exercises.reduce((v,e)=>v+e.sets.reduce((x,st)=>x+st.w*st.r,0),0);
  const lvBefore = level(before.xp), lvAfter = level(after.xp);
  view = "today"; render();
  showSummary({ type: w.type, sets, vol, minutes, prs, xp: after.xp - before.xp, levelUp: lvAfter.idx > lvBefore.idx ? lvAfter.name : null });
  confetti(prs.length ? 160 : 90);
}
// Shows the "workout complete" pop-up with your sets, weight moved, and any PRs.
function showSummary(x){
  const close = () => m.remove();
  const m = h("div",{class:"modal",role:"dialog","aria-modal":"true","aria-label":"Workout summary",onclick:e=>{ if (e.target === m) close(); }},
    h("div",{class:"sheet"},
      h("div",{class:"eyebrow"}, x.type+" complete"),
      h("h2",{class:"big"}, x.levelUp ? "Level up: "+x.levelUp+"!" : x.prs.length ? "New PR"+(x.prs.length>1?"s":"")+"!" : "Session in the books."),
      h("div",{class:"sumgrid"},
        h("div",null, h("b",{class:"num"}, x.sets), h("span",null,"sets")),
        h("div",null, h("b",{class:"num"}, fmt(x.vol)), h("span",null,"lb moved")),
        h("div",null, h("b",{class:"num"}, x.minutes), h("span",null,"minutes"))),
      x.prs.length ? h("p",null, "Personal records: ", x.prs.join(", ")) : h("p",{class:"muted"},"No PR today, but consistency is how PRs happen."),
      h("p",{class:"num",style:"font-weight:700;color:var(--accent-2)"}, "+"+fmt(x.xp)+" XP"),
      h("button",{type:"button",class:"btn primary block",onclick:close},"Done")));
  document.body.append(m);
  m.querySelector("button").focus();
}

/* ---------- Rest timer ---------- */
// Starts the rest timer countdown after you finish a set.
function startRest(){ restTotal = REST_SECONDS; restEnd = Date.now() + REST_SECONDS*1000; ensureTick(); }
// Makes sure the once-a-quarter-second timer loop is running.
function ensureTick(){ if (!restTick) restTick = setInterval(tick, 250); }
// Runs several times a second to update the workout timer and rest countdown.
function tick(){
  const el = document.getElementById("elapsed"); if (el) el.textContent = elapsed();
  if (restEnd){
    const left = restEnd - Date.now();
    if (left <= 0){ restEnd = 0; beep(); renderRest(); }
    else updateRest(left);
  }
  if (!restEnd && !S.active){ clearInterval(restTick); restTick = null; }
}
// Draws (or hides) the rest-timer bar at the bottom of the screen.
function renderRest(){
  const slot = document.getElementById("restSlot");
  if (!restEnd){ slot.replaceChildren(); return; }
  slot.replaceChildren(h("div",{class:"rest",role:"timer","aria-label":"Rest timer"}, h("div",{class:"inner"},
    h("span",{class:"t num",id:"restT"},"1:30"),
    h("div",{class:"grow"}, h("div",{style:"font-size:13px;font-weight:600"},"Rest. Breathe. Next set soon."), h("div",{class:"track"}, h("i",{id:"restBar",style:"width:100%"}))),
    h("button",{type:"button",onclick:()=>{ restEnd = Math.max(Date.now()+1000, restEnd-15000); restTotal = Math.max(1,restTotal-15); }},"−15"),
    h("button",{type:"button",onclick:()=>{ restEnd += 15000; restTotal += 15; }},"+15"),
    h("button",{type:"button",onclick:()=>{ restEnd = 0; renderRest(); }},"Skip"))));
  updateRest(restEnd - Date.now());
}
// Updates the rest timer's numbers and progress bar each tick.
function updateRest(left){
  const t = document.getElementById("restT"), b = document.getElementById("restBar");
  if (!t) return;
  const sec = Math.ceil(left/1000);
  t.textContent = Math.floor(sec/60)+":"+pad(sec%60);
  b.style.width = Math.max(0, Math.min(100, left/(restTotal*1000)*100))+"%";
}
let audioCtx = null;
// Plays a short beep sound when the rest timer finishes.
function beep(){
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + 0.25);
  } catch(e){}
}

/* ---------- Progress ---------- */
let chartEx = null;
// Builds the "Progress" screen: the strength chart, personal bests, and badges.
function viewProgress(a){
  const names = Object.keys(a.best).sort();
  const kids = [h("div",null, h("div",{class:"eyebrow"},"Progress"), h("h2",{class:"big"},"Getting stronger"))];
  if (!names.length){
    kids.push(h("div",{class:"card"}, h("p",null,"Finish your first workout and your lifts will chart here."), h("div",{style:"height:10px"}), h("button",{type:"button",class:"btn primary",onclick:()=>go("log")},"Start a workout")));
  } else {
    if (!chartEx || !a.best[chartEx]) chartEx = names.includes("Goblet Squat") ? "Goblet Squat" : names[0];
    const sel = h("select",{id:"chartEx","aria-label":"Exercise to chart",onchange:e=>{ chartEx = e.target.value; render(); }}, ...names.map(n => h("option",{value:n, selected: n===chartEx}, n)));
    kids.push(h("section",{class:"card stack"}, h("h3",null,"Top weight per session"), sel, h("div",{class:"chartbox"}, chart(chartEx))));
    const recent = a.prs.slice(-6).reverse();
    kids.push(h("section",{class:"card"}, h("h3",null,"Personal bests"),
      h("div",{class:"prs"}, ...names.map(n => h("div",null, h("span",null,n), h("span",{class:"num muted"}, a.best[n].w ? a.best[n].w+" lb · "+shortDate(a.best[n].date) : "bodyweight")))),
      recent.length ? h("p",{class:"muted",style:"font-size:13px;margin-top:10px"}, "Latest PR: "+recent[0].name+" at "+recent[0].w+" lb on "+shortDate(recent[0].date)+".") : null));
  }
  // badges
  const ws = weekStart(new Date());
  const weeks = {}; S.workouts.forEach(w => { const k = dkey(weekStart(fromKey(w.date))); weeks[k] = (weeks[k]||0)+1; });
  const st = streak();
  const B = [
    ["1","First Rep","Log your first workout", S.workouts.length >= 1],
    ["3","On a Roll","3-day streak", st >= 3],
    ["5","Full Week","5 workouts in one week", Object.values(weeks).some(n=>n>=5)],
    ["10","Iron Habit","10-day streak", st >= 10],
    ["K","10K Club","Hit 10,000 steps", a.tenK >= 1],
    ["PR","PR Hunter","Set 5 personal records", a.prs.length >= 5],
    ["25","Regular","25 workouts logged", S.workouts.length >= 25],
    ["T","Heavy Mover","Move 50,000 lb total", a.volume >= 50000]
  ];
  kids.push(h("section",{class:"stack"}, h("h3",null,"Badges ", h("span",{class:"muted",style:"font-weight:500"}, B.filter(b=>b[3]).length+" of "+B.length)),
    h("div",{class:"badges"}, ...B.map(([ic,name,desc,got]) => h("div",{class:"badge"+(got?" got":"")}, h("span",{class:"ic"}, ic), h("div",null, h("b",null,name), desc))))));
  return h("div",{class:"view"}, ...kids);
}
// Draws the line chart showing your top weight for an exercise over time.
function chart(name){
  const pts = sorted().map(w => { const ex = w.exercises.find(e=>e.name===name); return ex ? { date: w.date, w: Math.max(...ex.sets.map(x=>x.w)) } : null; }).filter(Boolean);
  const W = 340, H = 190, L = 38, R = 14, T = 14, Bm = 26;
  const svg = s("svg",{viewBox:`0 0 ${W} ${H}`,width:"100%",class:"chart",role:"img","aria-label":name+" top weight over time"});
  if (pts.length < 2){ svg.append(s("text",{x:W/2,y:H/2,"text-anchor":"middle"},"Log this lift twice to see a trend.")); return svg; }
  let lo = Math.min(...pts.map(p=>p.w)), hi = Math.max(...pts.map(p=>p.w));
  if (hi === lo){ lo = Math.max(0, lo-5); hi = hi+5; }
  const span = hi - lo, step = span <= 10 ? 2.5 : span <= 25 ? 5 : span <= 60 ? 10 : 25;
  lo = Math.floor(lo/step)*step; hi = Math.ceil(hi/step)*step;
  const x = i => L + i*(W-L-R)/(pts.length-1), y = v => T + (hi-v)*(H-T-Bm)/(hi-lo);
  for (let v = lo; v <= hi + 1e-9; v += step){
    svg.append(s("line",{x1:L,x2:W-R,y1:y(v),y2:y(v),stroke:"var(--line)","stroke-width":1}));
    svg.append(s("text",{x:L-6,y:y(v)+3,"text-anchor":"end"}, (Math.round(v*10)/10)));
  }
  const line = pts.map((p,i)=>(i?"L":"M")+x(i).toFixed(1)+" "+y(p.w).toFixed(1)).join(" ");
  svg.append(s("path",{d: line+` L${x(pts.length-1)} ${H-Bm} L${L} ${H-Bm} Z`, fill:"var(--accent-soft)", stroke:"none"}));
  svg.append(s("path",{d: line, fill:"none", stroke:"var(--accent-2)","stroke-width":2.5,"stroke-linejoin":"round","stroke-linecap":"round"}));
  pts.forEach((p,i)=> svg.append(s("circle",{cx:x(i),cy:y(p.w),r: i===pts.length-1 ? 5 : 3, fill: i===pts.length-1 ? "var(--spark)" : "var(--accent-2)"})));
  svg.append(s("text",{x:L,y:H-8,"text-anchor":"start"}, shortDate(pts[0].date)));
  svg.append(s("text",{x:W-R,y:H-8,"text-anchor":"end"}, shortDate(pts[pts.length-1].date)));
  return svg;
}

/* ---------- History ---------- */
// Builds the "History" screen: an expandable list of all past workouts.
function viewHistory(a){
  const list = sorted().reverse();
  const kids = [h("div",null, h("div",{class:"eyebrow"},"History"), h("h2",{class:"big"}, list.length+" workout"+(list.length===1?"":"s")))];
  if (!list.length) kids.push(h("div",{class:"card"}, h("p",null,"Nothing logged yet. Your finished workouts will show up here.")));
  list.forEach(w => {
    const sets = w.exercises.reduce((n,e)=>n+e.sets.length,0);
    const vol = w.exercises.reduce((v,e)=>v+e.sets.reduce((x,st)=>x+st.w*st.r,0),0);
    const prs = a.prByWorkout[w.id] || [];
    const d = fromKey(w.date);
    kids.push(h("details",{class:"hist"},
      h("summary",null,
        h("div",null, h("div",{class:"eyebrow"}, DAYS[d.getDay()]+" · "+shortDate(w.date)), h("h3",null, w.type, prs.length ? h("span",{class:"tag"}, prs.length+" PR") : null)),
        h("div",{class:"muted num",style:"font-size:13px;text-align:right"}, sets+" sets", h("br"), fmt(vol)+" lb · "+w.minutes+" min")),
      h("div",{class:"body"},
        ...w.exercises.map(ex => h("div",{class:"row between"}, h("span",null, ex.name, prs.includes(ex.name) ? h("span",{class:"tag"},"PR") : null), h("span",{class:"muted num"}, ex.sets.map(st=>st.w+"×"+st.r).join("  ")))),
        h("div",{style:"text-align:right;margin-top:6px"}, twoStep("del-"+w.id,"Delete","Tap again to delete", ()=>{ S.workouts = S.workouts.filter(x=>x.id!==w.id); save(); render(); })))));
  });
  return h("div",{class:"view"}, ...kids);
}

/* ---------- Confetti ---------- */
// Draws the falling confetti animation to celebrate goals and PRs.
function confetti(n){
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.getElementById("confetti"), ctx = c.getContext("2d");
  const dpr = window.devicePixelRatio || 1; c.width = innerWidth*dpr; c.height = innerHeight*dpr; ctx.scale(dpr,dpr);
  const cs = getComputedStyle(document.documentElement);
  const colors = ["--accent-2","--spark","--good","--accent"].map(v=>cs.getPropertyValue(v).trim());
  const parts = Array.from({length:n}, () => ({ x: innerWidth/2 + (Math.random()-.5)*80, y: innerHeight*0.35, vx: (Math.random()-.5)*9, vy: -Math.random()*9-4, s: 5+Math.random()*5, r: Math.random()*6, vr: (Math.random()-.5)*.3, c: colors[Math.floor(Math.random()*colors.length)] }));
  let frames = 0;
  (function step(){
    ctx.clearRect(0,0,innerWidth,innerHeight);
    parts.forEach(p => { p.vy += .28; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s/2,-p.s/4,p.s,p.s/2); ctx.restore(); });
    if (++frames < 110) requestAnimationFrame(step); else ctx.clearRect(0,0,innerWidth,innerHeight);
  })();
}

render();
if (S.active) ensureTick();
document.addEventListener("keydown", e => { if (e.key === "Escape"){ const m = document.querySelector(".modal"); if (m) m.remove(); } });
})();
