require("dotenv").config();
const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: false } : undefined
});

const ADMIN_IDS = new Set((process.env.ADMIN_IDS || "").split(",").map(x => x.trim()).filter(Boolean));
const ALLOW_DEV_AUTH = process.env.ALLOW_DEV_AUTH === "true";

const episodes = [
  { id:1, title:"Запізнілий гість", type:"task", task:1, story:"У Дивокраї час поводиться дивно. Пригода починається з таємничого поспіху й першої знахідки.", taskTitle:"Час пригод", common:true,
    instruction:"Знайди й розфарбуй ілюстрацію з годинником, годинниковим механізмом, твариною або персонажем, який кудись поспішає, чи дорогою в невідоме.",
    condition:"На ілюстрації має бути хоча б один символ часу, поспіху або початку подорожі." },
  { id:2, title:"Три незвичайні предмети", type:"choice", story:"Перед тобою три предмети. Обери той, який визначить початковий маршрут твоєї пригоди.", choice:"initialRoute" },
  { id:3, title:"Перший секрет", type:"task", task:2, taskTitle:"Перший секрет", variants:{
    key:["Таємничий прохід","Знайди двері, ключ, замок, ворота або приховану кімнату. На ілюстрації має бути елемент, пов'язаний із входом або відкриванням."],
    mushroom:["Грибна таємниця","Знайди гриби, лісову галявину, незвичайні рослини або лісових мешканців. На зображенні має бути гриб або виразний природний мотив."],
    bottle:["Магія перетворення","Знайди пляшечки, колби, дзеркала, незвичайні предмети або контраст великого й малого. Ілюстрація має передавати відчуття зміни."]
  }},
  { id:4, title:"Двері, яких не було", type:"story", story:"Обраний предмет відкриває перший секрет: приховані двері, дивну грибну галявину або простір, де змінюються пропорції." },
  { id:5, title:"Світ навиворіт", type:"task", task:3, taskTitle:"Світ навиворіт", variants:{
    key:["Таємна кімната","Знайди незвичайний інтер'єр: кімнату, бібліотеку, старовинний будинок, сходи, вікна або меблі."],
    mushroom:["Дивовижна природа","Знайди великі квіти, фантастичні дерева, гриби або незвичайну рослинність."],
    bottle:["Велике та маленьке","Знайди ілюстрацію з виразним контрастом розмірів: маленькі персонажі поруч із великими предметами, гігантські квіти або крихітні деталі."]
  }},
  { id:6, title:"Перехрестя Дивокраю", type:"routeChoice", story:"Три шляхи знову перетинаються. Можеш залишитися на своєму маршруті або змінити напрямок.", choice:"routeChange" },
  { id:7, title:"Крилата магія", type:"task", task:4, taskTitle:"Крилата магія", variants:{
    key:["Таємниці саду","Знайди метеликів, квіти або декоративні рослини, що могли б прикрашати чарівний сад."],
    mushroom:["Мешканці лісу","Знайди метеликів, гусінь, жуків, равликів або інших маленьких мешканців природи."],
    bottle:["Світ незвичайних створінь","Знайди фантастичних комах, крилатих істот або персонажів із незвичайними формами та розмірами."]
  }},
  { id:8, title:"Незвичайний провідник", type:"story", story:"Ти зустрічаєш загадкового провідника. Він залишає підказку, яка допоможе пройти наступне випробування." },
  { id:9, title:"Загадковий супутник", type:"task", task:5, taskTitle:"Загадковий супутник", variants:{
    key:["Охоронець таємниці","Знайди тварину, яка могла б охороняти скарб, сад або старовинний замок."],
    mushroom:["Мешканець чарівного лісу","Знайди лісову тварину, фантастичну істоту або незвичайного мешканця природи."],
    bottle:["Незвичайна зустріч","Знайди тварину чи персонажа з незвичайними пропорціями, формою або зовнішністю."]
  }},
  { id:10, title:"Великий вибір", type:"choice", story:"Три сили пропонують тобі допомогу. Обери, кому довіришся. Рішення вплине на підказку в наступному епізоді.", choice:"ally" },
  { id:11, title:"Карта мандрівника", type:"task", task:6, taskTitle:"Карта мандрівника", variants:{
    key:["Карта прихованих місць","Знайди карту, ключ, старовинний будинок, замок або загадкову архітектуру."],
    mushroom:["Стежки чарівного лісу","Знайди лісову галявину, звивисту стежку, дерева, гриби або природний лабіринт."],
    bottle:["Шлях крізь час","Знайди годинники, календарі, механізми, компаси або інші символи часу."]
  }},
  { id:12, title:"Зала трьох дверей", type:"routeChoice", story:"Усі шляхи приводять до спільної зали. Ти бачиш три двері. Обери, куди вирушиш далі.", choice:"hallRoute" },
  { id:13, title:"Королівські землі", type:"task", task:7, taskTitle:"Королівський Дивокрай", common:true,
    instruction:"Знайди й розфарбуй ілюстрацію з короною, трояндами, троном, королівським одягом, палацом, декоративними візерунками або шаховими фігурами.",
    condition:"Додаткова умова залежить від твого маршруту: ключик — архітектурна деталь; гриб — квіти чи рослини; пляшечка — контраст форм або розмірів." },
  { id:14, title:"Послання Королеви", type:"choice", story:"Ти отримуєш запрошення до палацу. Чи приймеш його, відмовишся або спробуєш дізнатися більше?", choice:"queenInvitation" },
  { id:15, title:"Перед брамою", type:"task", task:8, taskTitle:"Перед брамою", variants:{
    key:["Брама таємниць","Знайди ворота, двері, арки, замки або старовинні споруди."],
    mushroom:["Чарівна природа","Знайди гриби, дерева, квіти, коріння або казкову галявину."],
    bottle:["Незвичайний простір","Знайди дзеркала, сходи, вежі, лабіринти або предмети незвичайного розміру."]
  }},
  { id:16, title:"Чий бік обрати?", type:"choice", story:"У королівстві назріває конфлікт. Обери, чи підтримати Королеву, допомогти її противникам або залишитися осторонь.", choice:"queenSide" },
  { id:17, title:"Таємниці палацу", type:"task", task:9, taskTitle:"Таємниці палацу", variants:{
    key:["Приховані покої","Знайди інтер'єр: кімнати, сходи, меблі, двері, вікна або бібліотеку."],
    mushroom:["Забутий королівський сад","Знайди квіти, дерева, рослини, фонтани або природні візерунки."],
    bottle:["Зала відображень","Знайди дзеркала, скло, кришталь, блискучі поверхні або незвичайні форми."]
  }},
  { id:18, title:"Несподівана зустріч", type:"story", story:"У палаці з'являється той, хто знає справжню історію королівства. Твої попередні рішення визначають, чи стане він союзником." },
  { id:19, title:"Гра за правилами Дивокраю", type:"task", task:10, taskTitle:"Гра за правилами Дивокраю", variants:{
    key:["Гра таємних знаків","Знайди карти, ключі, замки, скриньки, головоломки або настільні ігри."],
    mushroom:["Гра лісових мешканців","Знайди фантастичних тварин, гриби, комах або незвичайні рослини."],
    bottle:["Гра часу","Знайди годинники, календарі, механізми, шахи або предмети, що нагадують про час."]
  }},
  { id:20, title:"Остання загадка", type:"story", story:"Усі зібрані символи складаються в одну загадку. Ти можеш прийняти підказку або перевірити її." },
  { id:21, title:"Шлях до замку", type:"task", task:11, taskTitle:"Шлях до Дивокраю", common:true,
    instruction:"Знайди й розфарбуй ілюстрацію із замком, палацом, мостом, вежею, воротами, казковим містом або фантастичним будинком.",
    condition:"Ключик — споруда з дверима чи прихованим входом; гриб — споруда серед природи; пляшечка — незвичайна перспектива або пропорції." },
  { id:22, title:"Останній вибір", type:"choice", story:"Ти можеш повернутися додому, залишитися в Дивокраї або знайти власний шлях між двома світами.", choice:"ending" },
  { id:23, title:"Остання таємниця", type:"task", task:12, taskTitle:"Мій Дивокрай", common:true,
    instruction:"Знайди найфантастичнішу ілюстрацію у своїй колекції: незвичайні рослини, дивовижні тварини, казкова архітектура, чарівні предмети або фантастичний пейзаж.",
    condition:"Ілюстрація має передавати відчуття світу, де можливо абсолютно все. За бажанням обери кольори, що нагадують твій перший маршрут." },
  { id:24, title:"Пробудження", type:"ending", story:"Твоя подорож завершується. Фінал формується з першого предмета, змін маршрутів, союзників і останнього вибору." }
];

const routeNames = { key: "Золотий ключик", mushroom: "Чарівний гриб", bottle: "Пляшечка" };
const validRoutes = new Set(Object.keys(routeNames));

function verifyTelegramInitData(initData) {
  if (!process.env.BOT_TOKEN || !initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheckString = [...params.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => `${k}=${v}`).join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(process.env.BOT_TOKEN).digest();
  const calculated = crypto.createHmac("sha256", secret).update(dataCheckString).digest("hex");
  const a = Buffer.from(calculated, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a,b)) return null;
  const authDate = Number(params.get("auth_date") || 0);
  if (!authDate || Date.now()/1000 - authDate > 86400) return null;
  try { return JSON.parse(params.get("user") || "null"); } catch { return null; }
}

async function auth(req, res, next) {
  const initData = req.headers["x-telegram-init-data"];
  const tgUser = verifyTelegramInitData(initData);
  if (tgUser) {
    req.user = tgUser;
    return next();
  }
  if (ALLOW_DEV_AUTH && req.headers["x-dev-user"]) {
    const id = Number(req.headers["x-dev-user"]);
    req.user = { id, first_name: "Demo", username: "demo_user" };
    return next();
  }
  return res.status(401).json({ error: "Не вдалося підтвердити Telegram. Відкрий Mini App через Telegram-бота." });
}

async function ensureParticipant(user) {
  await pool.query(
    `INSERT INTO participants (telegram_id, username, first_name, last_name)
     VALUES ($1,$2,$3,$4)
     ON CONFLICT (telegram_id) DO UPDATE SET username=EXCLUDED.username,
     first_name=EXCLUDED.first_name, last_name=EXCLUDED.last_name, updated_at=NOW()`,
    [user.id, user.username || null, user.first_name || null, user.last_name || null]
  );
}

async function getParticipant(id) {
  const r = await pool.query("SELECT * FROM participants WHERE telegram_id=$1", [id]);
  return r.rows[0];
}

function taskForEpisode(ep, route) {
  if (ep.type !== "task") return null;
  if (ep.common) return { number: ep.task, title: ep.taskTitle, instruction: ep.instruction, condition: ep.condition, common: true };
  const variant = ep.variants[route || "key"];
  return { number: ep.task, title: variant[0], instruction: variant[1], condition: "Обери будь-яку відповідну ілюстрацію з розмальовок Disney/Pixar. Не обов'язково, щоб на ній були персонажі з «Аліси в Дивокраї».", common: false };
}

async function initDb() {
  const schema = fs.readFileSync(path.join(__dirname, "db", "schema.sql"), "utf8");
  await pool.query(schema);
}

app.get("/api/me", auth, async (req,res) => {
  try {
    await ensureParticipant(req.user);
    const p = await getParticipant(req.user.id);
    res.json({ user: { id: p.telegram_id, first_name: p.first_name, username: p.username },
      progress: { currentEpisode: p.current_episode, currentRoute: p.current_route, routeHistory: p.route_history,
        choices: p.choices, storyFlags: p.story_flags, completedTasks: p.completed_tasks },
      episodes: episodes.map(e => ({...e, task: taskForEpisode(e, p.current_route)})),
      routeNames });
  } catch(e) { console.error(e); res.status(500).json({error:"Помилка завантаження профілю"}); }
});

app.post("/api/choice", auth, async (req,res) => {
  const { episodeId, choice } = req.body || {};
  const ep = episodes.find(e => e.id === Number(episodeId));
  if (!ep || !["choice","routeChoice"].includes(ep.type)) return res.status(400).json({error:"У цьому епізоді немає вибору"});
  try {
    await ensureParticipant(req.user);
    const p = await getParticipant(req.user.id);
    if (Number(episodeId) > p.current_episode) return res.status(409).json({error:"Спочатку пройди попередні епізоди"});
    const choices = {...p.choices, [episodeId]: choice};
    let route = p.current_route;
    let history = Array.isArray(p.route_history) ? [...p.route_history] : [];
    if ([2,6,12].includes(Number(episodeId))) {
      if (!validRoutes.has(choice)) return res.status(400).json({error:"Невідомий маршрут"});
      route = choice;
      history.push({episode:Number(episodeId), route:choice, at:new Date().toISOString()});
    }
    const flags = {...p.story_flags};
    if (episodeId === 10) flags.ally = choice;
    if (episodeId === 14) flags.invitation = choice;
    if (episodeId === 16) flags.queenSide = choice;
    if (episodeId === 22) flags.ending = choice;
    await pool.query("UPDATE participants SET current_route=$2, route_history=$3, choices=$4, story_flags=$5, current_episode=GREATEST(current_episode,$6), updated_at=NOW() WHERE telegram_id=$1",
      [req.user.id, route, JSON.stringify(history), JSON.stringify(choices), JSON.stringify(flags), Number(episodeId)+1]);
    res.json({ok:true, currentRoute:route, nextEpisode:Number(episodeId)+1});
  } catch(e) { console.error(e); res.status(500).json({error:"Не вдалося зберегти вибір"}); }
});

app.post("/api/complete-task", auth, async (req,res) => {
  const { episodeId, note = "", imageUrl = "" } = req.body || {};
  const ep = episodes.find(e => e.id === Number(episodeId) && e.type === "task");
  if (!ep) return res.status(400).json({error:"Невідоме творче завдання"});
  if (String(note).length > 1000 || String(imageUrl).length > 1500) return res.status(400).json({error:"Занадто довгий текст"});
  try {
    await ensureParticipant(req.user);
    const p = await getParticipant(req.user.id);
    if (Number(episodeId) > p.current_episode) return res.status(409).json({error:"Спочатку пройди попередні епізоди"});
    const completed = Array.isArray(p.completed_tasks) ? [...p.completed_tasks] : [];
    if (!completed.includes(ep.task)) completed.push(ep.task);
    await pool.query(
      `INSERT INTO submissions (telegram_id, task_no, note, image_url, status)
       VALUES ($1,$2,$3,$4,'submitted')
       ON CONFLICT (telegram_id,task_no) DO UPDATE SET note=EXCLUDED.note,image_url=EXCLUDED.image_url,status='submitted',created_at=NOW()`,
      [req.user.id, ep.task, String(note), String(imageUrl)]
    );
    await pool.query("UPDATE participants SET completed_tasks=$2, current_episode=GREATEST(current_episode,$3), updated_at=NOW() WHERE telegram_id=$1",
      [req.user.id, JSON.stringify(completed), Number(episodeId)+1]);
    res.json({ok:true, completedTasks:completed, nextEpisode:Number(episodeId)+1});
  } catch(e) { console.error(e); res.status(500).json({error:"Не вдалося зберегти роботу"}); }
});

app.get("/api/admin/participants", auth, async (req,res) => {
  if (!ADMIN_IDS.has(String(req.user.id))) return res.status(403).json({error:"Немає доступу"});
  const r = await pool.query(
    `SELECT p.telegram_id,p.username,p.first_name,p.last_name,p.current_episode,p.current_route,
      p.route_history,p.choices,p.story_flags,p.completed_tasks,p.created_at,p.updated_at,
      COUNT(s.id)::int AS submissions_count
     FROM participants p LEFT JOIN submissions s ON s.telegram_id=p.telegram_id
     GROUP BY p.telegram_id ORDER BY p.updated_at DESC LIMIT 200`
  );
  res.json({participants:r.rows});
});

app.get("/api/admin/submissions", auth, async (req,res) => {
  if (!ADMIN_IDS.has(String(req.user.id))) return res.status(403).json({error:"Немає доступу"});
  const r = await pool.query(
    `SELECT s.*,p.username,p.first_name FROM submissions s JOIN participants p USING(telegram_id)
     ORDER BY s.created_at DESC LIMIT 300`
  );
  res.json({submissions:r.rows});
});

app.post("/api/admin/submissions/:id/status", auth, async (req,res) => {
  if (!ADMIN_IDS.has(String(req.user.id))) return res.status(403).json({error:"Немає доступу"});
  const status = req.body.status;
  if (!["approved","needs_revision","submitted"].includes(status)) return res.status(400).json({error:"Невідомий статус"});
  await pool.query("UPDATE submissions SET status=$2 WHERE id=$1",[req.params.id,status]);
  res.json({ok:true});
});


app.post("/api/advance", auth, async (req,res) => {
  const { episodeId } = req.body || {};
  const ep = episodes.find(e => e.id === Number(episodeId));
  if (!ep || !["story","ending"].includes(ep.type)) return res.status(400).json({error:"Цей епізод не можна пропустити"});
  try {
    await ensureParticipant(req.user);
    const p = await getParticipant(req.user.id);
    if (Number(episodeId) > p.current_episode) return res.status(409).json({error:"Спочатку пройди попередні епізоди"});
    await pool.query("UPDATE participants SET current_episode=GREATEST(current_episode,$2),updated_at=NOW() WHERE telegram_id=$1",
      [req.user.id, Number(episodeId)+1]);
    res.json({ok:true,nextEpisode:Number(episodeId)+1});
  } catch(e) { console.error(e); res.status(500).json({error:"Не вдалося перейти далі"}); }
});

app.get("/health", (req,res)=>res.json({ok:true,service:"alice-wonderland-miniapp"}));

const port = process.env.PORT || 3000;
initDb().then(()=>app.listen(port,()=>console.log(`Alice Mini App running on ${port}`)))
  .catch(err=>{console.error("Database initialization failed",err); process.exit(1);});
