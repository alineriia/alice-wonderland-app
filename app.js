const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }
const devId = new URLSearchParams(location.search).get("dev");
const headers = {"Content-Type":"application/json"};
if (tg?.initData) headers["X-Telegram-Init-Data"] = tg.initData;
if (devId) headers["X-Dev-User"] = devId;

let state = null;
let selectedChoice = null;
let changingAttribute = false;
const routeLabels = {sea:"🔵 Загублене море",forest:"🟣 Зачарований ліс",cards:"🔴 Королівство карт"};
const routeChoiceLabels = {sea:routeLabels.sea,forest:routeLabels.forest,cards:routeLabels.cards};
function currentRouteLabel(){
  const choices=state.progress.choices||{};
  const chosen=choices["4"];
  return routeChoiceLabels[chosen]||routeLabels[state.progress.currentRoute]||"ще не обрано";
}
const attributeImages = {
  sea:"/assets/tears.png",forest:"/assets/mushroom-icon.png",cards:"/assets/cards.png",
  key:"/assets/golden-key.png",door:"/assets/little-door.png",keyhole:"/assets/keyhole.png",
  caterpillar:"/assets/caterpillar.png",mushroom:"/assets/mushroom-icon.png",
  smoke:"/assets/smoke-rings.png",hookah:"/assets/hookah.png",
  bottle:"/assets/bottle.png",cake:"/assets/cake.png",label:"/assets/label.png",
  rabbit:"/assets/rabbit.png",clock:"/assets/clock.png",gloves:"/assets/gloves.png",fan:"/assets/fan.png",
  cat:"/assets/cat.png",smile:"/assets/smile.png",branches:"/assets/branches.png",
  teapot:"/assets/teapot.png",cups:"/assets/cups.png",saucers:"/assets/saucers.png",hat:"/assets/hat.png",
  dormouse:"/assets/dormouse.png",spoon:"/assets/spoon.png",sugar:"/assets/sugar.png",crumbs:"/assets/crumbs.png",
  white_rose:"/assets/white_rose.png",red_rose:"/assets/red_rose.png",brush:"/assets/brush.png",paint:"/assets/paint.png",
  cards:"/assets/cards.png",playing_cards:"/assets/cards.png",suits:"/assets/suits.png",soldiers:"/assets/soldiers.png",crown:"/assets/crown.png",
  flamingo:"/assets/flamingo.png",hedgehog:"/assets/hedgehog.png",mallet:"/assets/mallet.png",gate:"/assets/gate.png",
  scroll:"/assets/scroll.png",throne:"/assets/throne.png",crest:"/assets/crest.png",witnesses:"/assets/witnesses.png",
  rabbit_hole:"/assets/rabbit_hole.png",garden:"/assets/garden.png",
  tears:"/assets/tears.png",mouse:"/assets/mouse.png",bird:"/assets/bird.png",
  dodo:"/assets/dodo.png",race:"/assets/race.png",thimble:"/assets/thimble.png",lizard:"/assets/lizard.png",
  mock_turtle:"/assets/mock_turtle.png",gryphon:"/assets/gryphon.png",school:"/assets/school.png",knave:"/assets/cards.png"
};
const episodeIllustrations = {
  1:"/assets/alice-peeking-rabbit-running.jpg",
  9:"/assets/episode-21.jpg"
};

async function api(url, options={}) {
  const res = await fetch(url,{...options,headers:{...headers,...(options.headers||{})}});
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || "Сталася помилка");
  return data;
}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function currentEpisode(){return state.episodes.find(e=>e.id===state.progress.currentEpisode)||state.episodes[state.episodes.length-1];}
function completed(n){return (state.progress.completedTasks||[]).includes(n);}
function renderProfile(){
  const el=document.getElementById("profile");el.classList.remove("hidden");
  const count=(state.progress.completedTasks||[]).length;
  el.innerHTML=`<div><strong>${esc(state.user.first_name||"Мандрівник")}</strong><div class="muted">${state.progress.currentRoute?esc(currentRouteLabel()):"Маршрут ще не обрано"}</div></div><div style="min-width:115px;text-align:right"><strong>${count}/8</strong><div class="muted">творчих робіт</div><div class="progress"><span style="width:${count/8*100}%"></span></div></div>`;
}
function render(){
  renderProfile();
  const ep=currentEpisode(), root=document.getElementById("content");
  const total=state.episodes.length;
  const count=(state.progress.completedTasks||[]).length;
  const week=ep.id<=4?1:ep.id<=8?ep.id-3:ep.id===9?6:ep.id<=11?7:8;
  let html=`<section class="card"><div class="episode-no">Тиждень ${week} із 8 · Епізод ${ep.id} із ${total}</div><h2>${esc(ep.title)}</h2>`;
  if(ep.story && ep.type!=="story") html+=`<div class="story">${esc(ep.story)}</div>`;
  if(ep.type==="task" && episodeIllustrations[ep.id]) html+=`<figure class="episode-illustration"><img src="${episodeIllustrations[ep.id]}" alt="Ілюстрація епізоду «${esc(ep.title)}»"></figure>`;
  if(ep.type==="task"){
    const task=ep.task;
    if(!task || changingAttribute){
      html+=`<div class="notice">Обери один атрибут. Після підтвердження відкриється завдання цього шляху.</div>`;
      html+=attributeMarkup(ep);
      html+=`<button id="saveChoice" onclick="saveChoice(${ep.id})" disabled>Підтвердити атрибут</button>`;
    } else {
      const done=completed(task.number);
      html+=`<div class="task-box"><div><span class="task-number">${task.number}</span><strong>Творча робота №${task.number}: ${esc(task.title)}</strong></div><p>${esc(task.instruction)}</p><p><strong>Умова:</strong> ${esc(task.condition||"Обери відповідну ілюстрацію зі своєї колекції.")}</p></div>`;
      if(!done) html+=`<button class="refresh" onclick="changingAttribute=true;render()">Змінити атрибут</button>`;
      if(done) html+=`<div class="notice success">Цю роботу вже позначено як виконану.</div>`;
      else html+=`<label class="muted">Посилання на фото роботи (необов'язково)</label><input id="imageUrl" placeholder="https://…"><label class="muted">Коментар (необов'язково)</label><textarea id="note" rows="2" placeholder="Наприклад, назва розмальовки або примітка"></textarea><button onclick="completeTask(${ep.id})">Позначити роботу виконаною</button>`;
    }
  } else if(ep.type==="staticTask"){
    const task=ep.task, done=completed(task?.number);
    if(!task) html+=`<div class="notice">Спершу потрібно обрати двері в четвертому епізоді, щоб відкрити цей маршрут.</div>`;
    if(task?.bridge) html+=`<div class="notice story-bridge">${esc(task.bridge)}</div>`;
    if(ep.id>=8 && state.progress.storyFlags?.secretDoorReward) html+=`<div class="notice secret-reward"><strong>Ти знайшла таємні дверцята!</strong><br>За ними чекала рідкісна знахідка: ${esc(state.progress.storyFlags.secretDoorReward)}. Цей бонус не змінює основний маршрут.</div>`;
    if(task?.courtAssignment){const draw=task.courtAssignment;html+=`<div class="court-draw"><div class="court-draw-label">Тобі випав персонаж суду</div><div class="court-draw-person">${draw.image?`<img src="${esc(draw.image)}" alt="">`:`<span>${esc(draw.icon||"🎭")}</span>`}<strong>${esc(draw.name)}</strong></div><p>Намалюй цього героя або знайди сторінку з ним у своїй розмальовці.</p></div>`;}
    if(task) html+=`<div class="task-box"><div><span class="task-number">${task.number}</span><strong>Творча робота №${task.number}: ${esc(task.title)}</strong></div><p>${esc(task.instruction)}</p><p><strong>Умова:</strong> ${esc(task.condition||"Обери відповідну ілюстрацію зі своєї колекції.")}</p></div>`;
    if(done) html+=`<div class="notice success">Цю роботу вже позначено як виконану.</div>`;
    else if(task) html+=`<label class="muted">Посилання на фото роботи (необов'язково)</label><input id="imageUrl" placeholder="https://…"><label class="muted">Коментар (необов'язково)</label><textarea id="note" rows="2" placeholder="Наприклад, назва розмальовки або примітка"></textarea><button onclick="completeTask(${ep.id})">Позначити роботу виконаною</button>`;
    if(ep.id===12 && done) html+=`<div class="notice success">Ти завершила всі 8 творчих робіт і дійшла до фіналу пригоди.</div><div class="diploma"><div class="diploma-kicker">Диплом мандрівниці</div><h3>${esc(state.user.first_name||"Мандрівниця")}</h3><p>пройшла шлях «${esc(currentRouteLabel())}» та завершила пригоду в Дивокраї.</p><span>Аліса в Дивокраї · 8 творчих тижнів</span></div>`;
  } else if(ep.type==="story"){
    html+=`<div class="story">${esc(ep.story||"")}</div><button onclick="advanceStory(${ep.id})">Продовжити пригоду</button>`;
  }
  html+=`</section><section class="card"><h3>Твій прогрес</h3><div class="muted">Тиждень ${week}/8 · Епізод ${ep.id}/${total} · Виконано ${count}/8 робіт</div><div class="progress"><span style="width:${count/8*100}%"></span></div><p class="muted">Маршрут: ${esc(currentRouteLabel())}</p></section>`;
  root.innerHTML=html;
}

function attributeMarkup(ep){
  return `<div class="choice-list attribute-options">${(ep.attributes||[]).map(a=>{const image=attributeImages[a.key];const emoji=a.label.match(/^\s*([^\p{L}\p{N}\s]+)\s*/u)?.[1]||"✨";const label=a.label.replace(/^[^\p{L}]+/u,"").trim();return `<button class="choice attribute-choice" onclick="selectChoice('${a.key}',this)"><span class="attribute-visual">${image?`<img src="${image}" alt="">`:`<span class="attribute-emoji">${emoji}</span>`}</span><strong>${esc(label)}</strong></button>`}).join("")}</div>`;
}
function selectChoice(value,el){
  selectedChoice=value;
  document.querySelectorAll(".choice").forEach(x=>x.classList.remove("selected"));
  el.classList.add("selected");
  document.getElementById("saveChoice").disabled=false;
}
async function saveChoice(episodeId){
  if(!selectedChoice)return;
  try{
    await api("/api/choice",{method:"POST",body:JSON.stringify({episodeId,choice:selectedChoice})});
    changingAttribute=false;selectedChoice=null;
    await load();
  }catch(e){alert(e.message);}
}
async function completeTask(episodeId){
  const imageUrl=document.getElementById("imageUrl")?.value||"";
  const note=document.getElementById("note")?.value||"";
  try{
    await api("/api/complete-task",{method:"POST",body:JSON.stringify({episodeId,imageUrl,note})});
    await load();
  }catch(e){alert(e.message);}
}
async function advanceStory(episodeId){
  try{
    await api("/api/advance",{method:"POST",body:JSON.stringify({episodeId})});
    await load();
  }catch(e){alert(e.message);}
}
async function load(){
  try{state=await api("/api/me");render();}
  catch(e){document.getElementById("content").innerHTML=`<section class="card"><h2>Не вдалося відкрити пригоду</h2><p>${esc(e.message)}</p><p class="muted">Відкрий Mini App через Telegram-бота. Для локального тесту можна додати ?dev=123456 до адреси.</p></section>`;}
}
load();
