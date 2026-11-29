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
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function choiceCell(choices, episode){const value=choices?.[String(episode)];return value?`<span>${safe(labels[value]||value)}</span>`:'<span class="cell-empty">—</span>';}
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
    const route=p.current_route?labels[p.current_route]||p.current_route:"Ще не обрано";
    return `<tr>
      <td>${safe(name)}<br><span class="muted">@${safe(p.username||"—")} · ID ${safe(p.telegram_id)}</span></td>
      <td>${safe(p.current_episode)}/24</td>
      <td class="task-count">${done}/12</td>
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
