const tgAdmin = window.Telegram?.WebApp;
if (tgAdmin) { tgAdmin.ready(); tgAdmin.expand(); }
const adminHeaders = {};
if (tgAdmin?.initData) adminHeaders["X-Telegram-Init-Data"] = tgAdmin.initData;
const devAdmin = new URLSearchParams(location.search).get("dev");
if (devAdmin) adminHeaders["X-Dev-User"] = devAdmin;

let allParticipants = [];
const labels = {
  key:"🗝️ Золотий ключик", mushroom:"🍄 Чарівний гриб", bottle:"🧪 Пляшечка",
  guardian:"Охоронець таємниці", nature:"Мудрий мешканець лісу", time:"Мандрівник часу",
  accept:"Прийняти запрошення", decline:"Відмовитися", investigate:"Дізнатися більше",
  queen:"Підтримати Королеву", opposition:"Допомогти противникам", neutral:"Залишитися осторонь",
  home:"Повернутися додому", wonderland:"Залишитися в Дивокраї", between:"Знайти власний шлях"
};
const attributeLabels = {
  "1:key":"🗝️ Золотий ключик","1:door":"🚪 Маленькі дверцята","1:keyhole":"🔒 Замкова щілина",
  "3:caterpillar":"🐛 Гусінь","3:mushroom":"🍄 Гриб","3:smoke":"💨 Димові кільця","3:hookah":"🪈 Кальян",
  "5:bottle":"🧴 Пляшечка","5:cake":"🍰 Тістечко","5:label":"🏷️ Етикетка",
  "7:rabbit":"🐇 Білий Кролик","7:clock":"⏱️ Годинник","7:gloves":"🧤 Рукавички","7:fan":"🪭 Віяло",
  "9:cat":"😸 Чеширський Кіт","9:smile":"😁 Усмішка","9:branches":"🌳 Гілки дерева",
  "11:teapot":"🫖 Чайник","11:cups":"☕ Чашки","11:saucers":"🍽️ Блюдця","11:hat":"🎩 Капелюх",
  "13:dormouse":"🐭 Соня","13:spoon":"🥄 Чайна ложечка","13:sugar":"🍬 Цукорниця","13:crumbs":"🍪 Крихти печива",
  "15:white_rose":"🌹 Білі троянди","15:red_rose":"🌹 Червоні троянди","15:brush":"🖌️ Пензлі","15:paint":"🎨 Фарби",
  "17:cards":"🃏 Гральні карти","17:suits":"♠️ Масті","17:soldiers":"🛡️ Карткові солдати","17:crown":"👑 Корона",
  "19:flamingo":"🦩 Фламінго","19:hedgehog":"🦔 Їжаки","19:mallet":"🏏 Крокетний молоток","19:gate":"🚧 Ворота",
  "21:scroll":"📜 Сувій","21:throne":"🪑 Королівський трон","21:crest":"🛡️ Герб","21:witnesses":"👁️ Свідки",
  "23:rabbit_hole":"🕳️ Кроликова нора","23:playing_cards":"🃏 Карти","23:clock":"⏰ Годинник","23:garden":"🌿 Чарівний сад"
};
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function choiceCell(choices, episode){const value=choices?.[String(episode)];return value?`<span>${safe(labels[value]||value)}</span>`:'<span class="cell-empty">—</span>';}
function attributeCell(choices, episode){const value=choices?.[String(episode)];return value?`<span>${safe(attributeLabels[`${episode}:${value}`]||value)}</span>`:'<span class="cell-empty">—</span>';}
async function loadAdmin(){
  const error=document.getElementById("error");error.classList.add("hidden");
  try{
    const res=await fetch("/api/admin/participants",{headers:adminHeaders});
    const data=await res.json();
    if(!res.ok) throw new Error(data.error||"Немає доступу до адмінпанелі");
    allParticipants=data.participants||[];
    document.getElementById("count").textContent=`Учасників: ${allParticipants.length}`;
    renderRows(allParticipants);
  }catch(e){error.textContent=e.message+" Відкрий цю сторінку через Telegram-бота під акаунтом адміністратора.";error.classList.remove("hidden");}
}
function renderRows(list){
  const body=document.getElementById("rows");
  if(!list.length){body.innerHTML='<tr><td colspan="22">Учасників поки немає.</td></tr>';return;}
  body.innerHTML=list.map(p=>{
    const name=[p.first_name,p.last_name].filter(Boolean).join(" ")||p.username||"Без імені";
    const done=Array.isArray(p.completed_tasks)?p.completed_tasks.length:0;
    const route=p.current_route?labels[p.current_route]||p.current_route:"Ще не обрано";
    return `<tr>
      <td>${safe(name)}<br><span class="muted">@${safe(p.username||"—")} · ID ${safe(p.telegram_id)}</span></td>
      <td>${safe(p.current_episode)}/24</td>
      <td class="task-count">${done}/12</td>
      ${[1,3,5,7,9,11,13,15,17,19,21,23].map(ep=>`<td>${attributeCell(p.choices,ep)}</td>`).join("")}
      <td>${choiceCell(p.choices,2)}</td>
      <td>${choiceCell(p.choices,6)}</td>
      <td>${choiceCell(p.choices,10)}</td>
      <td>${choiceCell(p.choices,12)}</td>
      <td>${choiceCell(p.choices,14)}</td>
      <td>${choiceCell(p.choices,16)}</td>
      <td>${choiceCell(p.choices,22)}</td>
    </tr>`;
  }).join("");
}
function filterRows(){
  const q=document.getElementById("search").value.trim().toLowerCase();
  renderRows(allParticipants.filter(p=>[p.first_name,p.last_name,p.username,p.telegram_id].join(" ").toLowerCase().includes(q)));
}
loadAdmin();
