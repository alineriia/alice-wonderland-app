const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }
const devId = new URLSearchParams(location.search).get("dev");
const headers = {"Content-Type":"application/json"};
if (tg?.initData) headers["X-Telegram-Init-Data"] = tg.initData;
if (devId) headers["X-Dev-User"] = devId;

let state = null;
let selectedChoice = null;
let changingAttribute = false;
const routeLabels = {key:"🗝️ Золотий ключик",mushroom:"🍄 Чарівний гриб",bottle:"🧪 Пляшечка"};
const attributeImages = {
  key:"/assets/golden-key.png",door:"/assets/little-door.png",keyhole:"/assets/keyhole.png",
  caterpillar:"/assets/caterpillar.png",mushroom:"/assets/mushroom-icon.png",
  smoke:"/assets/smoke-rings.png",hookah:"/assets/hookah.png",
  bottle:"/assets/bottle.png",cake:"/assets/cake.png",label:"/assets/label.png"
};
const episodeIllustrations = {
  1:"/assets/alice-peeking-rabbit-running.jpg",3:"/assets/episode-03.jpg",5:"/assets/episode-05.jpg",
  7:"/assets/episode-07.jpg",9:"/assets/episode-09.jpg",11:"/assets/episode-11.jpg",
  13:"/assets/episode-13.jpg",15:"/assets/episode-15.jpg",17:"/assets/episode-17.jpg",
  19:"/assets/episode-19.jpg",21:"/assets/episode-21.jpg",23:"/assets/episode-23.jpg"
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
  el.innerHTML=`<div><strong>${esc(state.user.first_name||"Мандрівник")}</strong><div class="muted">${state.progress.currentRoute?routeLabels[state.progress.currentRoute]:"Маршрут ще не обрано"}</div></div><div style="min-width:115px;text-align:right"><strong>${count}/12</strong><div class="muted">творчих робіт</div><div class="progress"><span style="width:${count/12*100}%"></span></div></div>`;
}
function render(){
  renderProfile();
  const ep=currentEpisode(), root=document.getElementById("content");
  let html=`<section class="card"><div class="episode-no">Епізод ${ep.id} із 24</div><h2>${esc(ep.title)}</h2><div class="story">${esc(ep.story||"")}</div>`;
  if(episodeIllustrations[ep.id]) html+=`<figure class="episode-illustration"><img src="${episodeIllustrations[ep.id]}" alt="Ілюстрація епізоду «${esc(ep.title)}»"></figure>`;
  if(ep.type==="task"){
    const task=ep.task;
    if(!task || changingAttribute){
      html+=`<div class="notice">Обери один атрибут. Після підтвердження відкриється пов'язане з ним завдання.</div>`;
      html+=attributeMarkup(ep);
      html+=`<button id="saveChoice" onclick="saveChoice(${ep.id})" disabled>Підтвердити атрибут</button>`;
    } else {
      const done=completed(task.number);
      html+=`<div class="task-box"><div><span class="task-number">${task.number}</span><strong>Творча робота №${task.number}: ${esc(task.title)}</strong></div><p>${esc(task.instruction)}</p><p><strong>Умова:</strong> ${esc(task.condition||"Обери відповідну ілюстрацію зі своєї колекції.")}</p></div>`;
      if(!done) html+=`<button class="refresh" onclick="changingAttribute=true;render()">Змінити атрибут</button>`;
      if(done) html+=`<div class="notice success">Цю роботу вже позначено як виконану.</div>`;
      else html+=`<label class="muted">Посилання на фото роботи (необов'язково)</label><input id="imageUrl" placeholder="https://…"><label class="muted">Коментар (необов'язково)</label><textarea id="note" rows="2" placeholder="Наприклад, назва розмальовки або примітка"></textarea><button onclick="completeTask(${ep.id})">Позначити роботу виконаною</button>`;
    }
  } else if(ep.type==="choice" || ep.type==="routeChoice"){
    html+=`<div class="notice">Обери один варіант. Твій вибір буде збережено в особистій історії.</div>`;
    html+=choiceMarkup(ep);
    html+=`<button id="saveChoice" onclick="saveChoice(${ep.id})" disabled>Підтвердити вибір</button>`;
  } else if(ep.type==="branchTask"){
    const task=ep.branchTask;
    html+=`<div class="task-box"><div><strong>Твоє завдання: ${esc(task?.title||"Випробування шляху")}</strong></div><p>${esc(task?.instruction||"Прочитай підказку свого маршруту й вирушай далі.")}</p></div>`;
    html+=`<button onclick="advanceStory(${ep.id})">Завдання виконано — далі</button>`;
  } else if(ep.type==="ending"){
    html+=`<div class="notice success">Ти пройшов(ла) всі 12 творчих робіт. Твоя пригода завершена!</div><p><strong>Твій маршрут:</strong> ${esc(routeLabels[state.progress.currentRoute]||"Змішаний маршрут")}</p><p><strong>Вибори:</strong> ${Object.keys(state.progress.choices||{}).length}</p>`;
  } else {
    html+=`<div class="notice">Цей епізод не потребує окремої розмальовки. Прочитай подію та переходь далі.</div><button onclick="advanceStory(${ep.id})">Продовжити пригоду</button>`;
  }
  html+=`</section><section class="card"><h3>Твій прогрес</h3><div class="muted">Епізод ${ep.id}/24 · Виконано ${state.progress.completedTasks.length}/12 робіт</div><div class="progress"><span style="width:${state.progress.completedTasks.length/12*100}%"></span></div><p class="muted">Маршрут: ${esc(routeLabels[state.progress.currentRoute]||"ще не обрано")}</p></section>`;
  root.innerHTML=html;
}
function choiceMarkup(ep){
  if(ep.choice==="routeChange"){
    const current=state.progress.currentRoute;
    const routes={
      key:{stay:"Залишитися на Шляху Ключика",change:"Відчинити таємний коридор",story:"двері й приховані місця"},
      mushroom:{stay:"Залишитися в Забутому саду",change:"Звернути до Забутого саду",story:"лісові дива й чарівні рослини"},
      bottle:{stay:"Залишитися в Залі відображень",change:"Увійти до Зали відображень",story:"зміни розмірів і незвичайний час"}
    };
    return `<div class="choice-list">${["key","mushroom","bottle"].map(route=>{
      const place=routes[route];
      const isCurrent=route===current;
      const title=isCurrent?place.stay:place.change;
      const description=isCurrent?`Продовжити обраний раніше шлях: ${place.story}.`:`Змінити маршрут і відкрити нову частину Дивокраю: ${place.story}.`;
      return `<button class="choice" onclick="selectChoice('${route}',this)"><strong>${esc(title)}</strong><span>${esc(description)}</span></button>`;
    }).join("")}</div>`;
  }
  const choices={
    initialRoute:[
      ["key","🗝️ Золотий ключик","Двері, замки, приховані місця та королівські таємниці."],
      ["mushroom","🍄 Чарівний гриб","Лісові дива, гриби, рослини та перетворення."],
      ["bottle","🧪 Пляшечка","Зміна розмірів, часу й незвичайні пропорції."]
    ],
    routeChange:[
      ["key","🗝️ Шлях Ключика","Продовжити або обрати шлях дверей і таємних місць."],
      ["mushroom","🍄 Шлях Гриба","Продовжити або обрати шлях лісових див."],
      ["bottle","🧪 Шлях Пляшечки","Продовжити або обрати шлях змін і часу."]
    ],
    hallRoute:[
      ["key","🗝️ Двері Ключика","Таємні покої та приховані проходи."],
      ["mushroom","🍄 Двері Гриба","Забутий сад і дивовижні рослини."],
      ["bottle","🧪 Двері Пляшечки","Зала відображень і незвичайний простір."]
    ],
    ally:[
      ["guardian","Охоронець таємниці","Допомога в пошуку прихованих місць."],
      ["nature","Мудрий мешканець лісу","Підказки про природу й перетворення."],
      ["time","Мандрівник часу","Підказки про час і простір."]
    ],
    queenInvitation:[
      ["accept","Прийняти запрошення","Увійти до палацу."],
      ["decline","Відмовитися","Залишитися незалежним мандрівником."],
      ["investigate","Дізнатися більше","Перевірити, чи не приховує лист пастку."]
    ],
    queenSide:[
      ["queen","Підтримати Королеву","Отримати доступ до палацових таємниць."],
      ["opposition","Допомогти противникам","Дізнатися про приховані плани."],
      ["neutral","Залишитися осторонь","Зберегти свободу вибору."]
    ],
    ending:[
      ["home","Повернутися додому","Завершити пригоду й повернутися у свій світ."],
      ["wonderland","Залишитися в Дивокраї","Дізнатися останню таємницю цього світу."],
      ["between","Знайти власний шлях","Поєднати два світи."]
    ]
  };
  const list=choices[ep.choice]||[];
  return `<div class="choice-list">${list.map(([v,t,d])=>`<button class="choice" onclick="selectChoice('${v}',this)"><strong>${t}</strong><span>${d}</span></button>`).join("")}</div>`;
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
