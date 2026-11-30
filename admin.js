const tgAdmin = window.Telegram?.WebApp;
if (tgAdmin) { tgAdmin.ready(); tgAdmin.expand(); }
const adminHeaders = {};
if (tgAdmin?.initData) adminHeaders["X-Telegram-Init-Data"] = tgAdmin.initData;
const devAdmin = new URLSearchParams(location.search).get("dev");
if (devAdmin) adminHeaders["X-Dev-User"] = devAdmin;

let allParticipants = [];
const labels = {key:"Шлях таємниць",mushroom:"Зачарований сад",bottle:"Світ змін"};
const routeChoiceLabels = {key:"Шлях Золотого Ключика",door:"Шлях до Зачарованого саду",keyhole:"Світ крізь замкову щілину",caterpillar:"Шлях Гусені",mushroom:"Шлях Чарівного гриба",hookah:"Шлях Димових кілець"};
const courtDrawLabels = {cook:"Кухарка",jurors:"12 присяжних",hearts_knave:"Валет чирв",king:"Король",queen:"Королева",white_rabbit:"Білий Кролик",alice:"Аліса",bill:"Білль-ящірка",hatter:"Капелюшник",march_hare:"Березневий Заєць",dormouse:"Соня",cheshire_cat:"Чеширський Кіт"};
const attributeLabels = {
  "1:key":"🗝️ Золотий ключик","1:door":"🚪 Маленькі дверцята","1:keyhole":"🔒 Замкова щілина",
  "3:dodo":"🦤 Додо","3:race":"🏁 Безглузда гонка","3:thimble":"🪡 Наперсток",
  "5:caterpillar":"🐛 Гусінь","5:mushroom":"🍄 Чарівний гриб","5:hookah":"🪈 Димові кільця",
  "7:hat":"🎩 Капелюх Капелюшника","7:dormouse":"🐭 Соня","7:teapot":"🫖 Чайник і чашки",
  "9:mock_turtle":"🐢 Черепаха Квазі","9:gryphon":"🦅 Грифон","9:school":"📚 Дивна школа",
  "11:cake":"🥧 Пиріжки","11:knave":"🃏 Валет","11:witnesses":"👁️ Свідки"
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
  if(!list.length){body.innerHTML='<tr><td colspan="10">Учасників поки немає.</td></tr>';return;}
  body.innerHTML=list.map(p=>{
    const name=[p.first_name,p.last_name].filter(Boolean).join(" ")||p.username||"Без імені";
    const done=Array.isArray(p.completed_tasks)?p.completed_tasks.length:0;
    const routeChoice=p.choices?.["5"]||p.choices?.["1"];
    const route=routeChoiceLabels[routeChoice]||(p.current_route?labels[p.current_route]||p.current_route:"Ще не обрано");
    const courtDraw=p.story_flags?.courtAssignment?.id;
    return `<tr>
      <td>${safe(name)}<br><span class="muted">@${safe(p.username||"—")} · ID ${safe(p.telegram_id)}</span></td>
      <td>${Math.min(Number(p.current_episode)||1,12)}/12</td>
      <td class="task-count">${done}/12</td>
      <td>${safe(route)}${courtDraw&&courtDrawLabels[courtDraw]?`<br><span class="muted">Суд: ${safe(courtDrawLabels[courtDraw])}</span>`:""}</td>
      ${[1,3,5,7,9,11].map(ep=>`<td>${attributeCell(p.choices,ep)}</td>`).join("")}
    </tr>`;
  }).join("");
}
function filterRows(){
  const q=document.getElementById("search").value.trim().toLowerCase();
  renderRows(allParticipants.filter(p=>[p.first_name,p.last_name,p.username,p.telegram_id].join(" ").toLowerCase().includes(q)));
}
loadAdmin();
