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
  { id:2, title:"Випробування шляху", type:"branchTask", story:"Твій вибір у попередньому епізоді вже визначив напрямок пригоди. Подивися, що чекає по той бік дверцят." },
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

// Each coloring episode asks the participant to pick one story attribute first.
// The selected key is stored in the existing participants.choices JSON field.
const challengeData = {
  1:{story:"Ти опинилася у дивному коридорі. Навколо десятки дверей, але лише одна з них приховує шлях до Дивокраю. На підлозі лежить золотий ключик. Він ніби чекає, коли ти зробиш правильний вибір.",attributes:[
    ["key","🗝️ Золотий ключик","Знайди розмальовку, на якій є щось, що може відкрити нові можливості."],
    ["door","🚪 Маленькі дверцята","Знайди і розфарбуй щось, що приховує за собою цілий інший світ."],
    ["keyhole","🔒 Замкова щілина","Знайди ілюстрацію з маленькою деталлю, крізь яку можна побачити щось велике або незвичайне."]]},
  3:{story:"Перед тобою магічна гусінь. Вона сидить на величезному грибі й випускає химерні димові кільця. Гусінь запитує: «Хто ти сьогодні — і чи впевнена ти, що знаєш відповідь?»",attributes:[
    ["caterpillar","🐛 Гусінь","Знайди персонажа, який перебуває на порозі великих змін."],["mushroom","🍄 Гриб","Знайди щось, що у твоїй розмальовці виглядає зовсім звичайним, але могло б мати чарівну силу."],["smoke","💨 Димові кільця","Знайди ілюстрацію з повторюваними формами, візерунками або незвичайними завитками."],["hookah","🪈 Кальян","Знайди предмет, який асоціюється з відпочинком, мріями або зануренням у власні думки."]]},
  5:{story:"На столі стоїть маленька пляшечка. Поруч лежить тістечко. На одному написано «Випий мене», на іншому — «З'їж мене». Але ніхто не попередив, що станеться після вибору.",attributes:[
    ["bottle","🧴 Пляшечка","Знайди щось маленьке, що здатне змінити настрій або атмосферу цілої сцени."],["cake","🍰 Тістечко","Знайди розмальовку з чимось настільки апетитним, що захотілося б порушити всі правила."],["label","🏷️ Етикетка","Знайди предмет, який має незвичайне призначення або приховує свою справжню сутність."]]},
  7:{story:"Раптом повз тебе пробігає Білий Кролик. Він постійно дивиться на годинник, губить речі та повторює, що страшенно запізнюється. Здається, він знає більше, ніж хоче розповісти.",attributes:[
    ["rabbit","🐇 Білий Кролик","Знайди персонажа, який явно кудись поспішає або намагається втекти від чогось."],["clock","⏱️ Годинник","Знайди сцену, у якій час ніби зупинився або втратив своє значення."],["gloves","🧤 Рукавички","Знайди щось, що персонаж міг би взяти із собою в дорогу, але без чого не обійтися."],["fan","🪭 Віяло","Знайди ілюстрацію, де є щось, що створює рух, вітер або змінює атмосферу."]]},
  9:{story:"На гілці дерева з'являється Чеширський Кіт. Спочатку ти бачиш лише його усмішку, потім очі, а потім він знову зникає. «Не всі речі такі, якими здаються», — промовляє голос із порожнечі.",attributes:[
    ["cat","😸 Чеширський Кіт","Знайди персонажа, який здається доброзичливим, але його справжні наміри залишаються загадкою."],["smile","😁 Усмішка","Знайди ілюстрацію, яка викликає усмішку, хоча її сюжет зовсім не веселий."],["branches","🌳 Гілки дерева","Знайди щось, що має багато шляхів, відгалужень або можливих напрямків розвитку."]]},
  11:{story:"Ти потрапляєш на дивне чаювання. За столом усі говорять одночасно, чашки постійно змінюють місця, а час, здається, вирішив більше нікуди не рухатися. Тебе запрошують приєднатися.",attributes:[
    ["teapot","🫖 Чайник","Знайди щось, що може об'єднати різних персонажів в одному місці."],["cups","☕ Чашки","Знайди три або більше предметів, які утворюють цікаву композицію."],["saucers","🍽️ Блюдця","Знайди щось, що зазвичай залишається непоміченим, але робить сцену завершеною."],["hat","🎩 Капелюх","Знайди персонажа з незвичайним образом або таким виглядом, який неможливо сплутати з іншим."]]},
  13:{story:"За столом дрімає Соня. Вона постійно засинає посеред розмови, але іноді промовляє речі, які здаються дивно пророчими. Можливо, саме сон підкаже тобі наступний шлях.",attributes:[
    ["dormouse","🐭 Соня","Знайди персонажа, який живе у власному світі мрій або фантазій."],["spoon","🥄 Чайна ложечка","Знайди маленький предмет, який у твоїй розмальовці має непропорційно велике значення."],["sugar","🍬 Цукорниця","Знайди щось солодке на вигляд, але з прихованим характером."],["crumbs","🍪 Крихти печива","Знайди сцену, у якій можна помітити багато дрібних деталей, що створюють цілісну історію."]]},
  15:{story:"Ти потрапляєш до саду, де садівники в паніці перефарбовують троянди. Королева не терпить помилок, а кожна квітка повинна мати правильний колір. Але що станеться, якщо ти вирішиш порушити її правила?",attributes:[
    ["white_rose","🌹 Білі троянди","Знайди щось світле, ніжне або тендітне, що може приховувати таємницю."],["red_rose","🌹 Червоні троянди","Знайди сцену, у якій колір може передавати сильні емоції або небезпеку."],["brush","🖌️ Пензлі","Знайди ілюстрацію, у якій хтось щось створює, змінює або перетворює."],["paint","🎨 Фарби","Знайди розмальовку з незвичайним поєднанням кольорів, яке ти зазвичай не обираєш."]]},
  17:{story:"На дорозі з'являються карткові солдати. Вони марширують у невідомому напрямку й виконують накази своєї королеви. Кожна карта має своє місце, але чи можна змінити правила цієї гри?",attributes:[
    ["cards","🃏 Гральні карти","Знайди сцену, де персонажі діють за правилами, які здаються безглуздими."],["suits","♠️ Масті","Знайди ілюстрацію, у якій є чотири або більше різних елементів, що добре поєднуються між собою."],["soldiers","🛡️ Карткові солдати","Знайди персонажів, які об'єдналися заради спільної мети."],["crown","👑 Корона","Знайди того, хто виглядає головним, але зовсім не обов'язково ним є."]]},
  19:{story:"Королева запрошує тебе зіграти в крокет. Але замість звичайних ключок — фламінго, замість м'ячів — їжаки, а ворота постійно рухаються. Тут навіть проста гра перетворюється на справжнє випробування.",attributes:[
    ["flamingo","🦩 Фламінго","Знайди щось із незвичайною формою, поставою або силуетом."],["hedgehog","🦔 Їжаки","Знайди персонажа, який зовні здається колючим або непривітним, але може мати добре серце."],["mallet","🏏 Крокетний молоток","Знайди предмет, який у твоїй розмальовці використовується зовсім не за своїм призначенням."],["gate","🚧 Ворота","Знайди сцену, у якій хтось стоїть перед важливим вибором або перешкодою."]]},
  21:{story:"Ти опиняєшся в залі суду. Король намагається зберігати серйозний вигляд, королева вже готова винести вирок, а свідки плутаються у власних словах. Тобі доведеться знайти докази, перш ніж суд завершиться.",attributes:[
    ["scroll","📜 Сувій","Знайди щось, що могло б розповісти історію або зберігати важливу таємницю."],["throne","🪑 Королівський трон","Знайди місце, яке виглядає як центр влади або головна точка цілої сцени."],["crest","🛡️ Герб","Знайди символ, який міг би представляти цілу родину, команду або спільноту."],["witnesses","👁️ Свідки","Знайди сцену, у якій хтось спостерігає за подіями, але не втручається."]]},
  23:{story:"Ти знову бачиш кролячу нору. За нею — знайомий світ, але тепер ти вже не та, ким була на початку подорожі. У повітрі кружляють карти, а десь далеко чути цокання годинника. Час вирішити, куди ти хочеш потрапити.",attributes:[
    ["rabbit_hole","🕳️ Кроликова нора","Знайди ілюстрацію, яка створює відчуття подорожі у невідоме."],["playing_cards","🃏 Карти","Знайди сцену, у якій усе може змінитися через один несподіваний поворот."],["clock","⏰ Годинник","Знайди щось, що символізує завершення одного етапу та початок іншого."],["garden","🌿 Чарівний сад","Знайди місце, у яке хотілося б повернутися після довгої пригоди."]]}
};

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

function taskForEpisode(ep, route, selectedAttribute) {
  if (ep.type !== "task") return null;
  const challenge = challengeData[ep.id];
  if (challenge) {
    const attribute = challenge.attributes.find(([key]) => key === selectedAttribute);
    if (!attribute) return null;
    return { number: ep.task, attribute: attribute[1], title: attribute[1], instruction: attribute[2],
      condition: "Обери будь-яку відповідну ілюстрацію з розмальовок Disney/Pixar. Не обов'язково, щоб на ній були персонажі з «Аліси в Дивокраї».", common: false };
  }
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
    const routeByFirstAttribute = {key:"key",door:"mushroom",keyhole:"bottle"};
    let currentRoute = p.current_route;
    let routeHistory = Array.isArray(p.route_history) ? [...p.route_history] : [];
    const firstAttribute = p.choices?.["1"];
    if (!currentRoute && routeByFirstAttribute[firstAttribute]) {
      currentRoute = routeByFirstAttribute[firstAttribute];
      routeHistory.push({episode:1,route:currentRoute,attribute:firstAttribute,at:new Date().toISOString()});
      await pool.query("UPDATE participants SET current_route=$2,route_history=$3,updated_at=NOW() WHERE telegram_id=$1",
        [req.user.id,currentRoute,JSON.stringify(routeHistory)]);
    }
    const routeStories = {
      key:"Золотий ключик легко повернувся в замку. За дверима простягається шлях таємних проходів і прихованих місць.",
      door:"Маленькі дверцята відчинилися, і за ними розкинувся чарівний сад із дивовижними рослинами.",
      keyhole:"Зазирнувши крізь замкову щілину, ти побачила світ, де змінюються розміри, час і звичні правила."
    };
    const routeTasks = {
      key:{title:"Секретний прохід",instruction:"Знайди у своїй колекції розмальовку з дверима, ключем або прихованим входом. Обери місце, крізь яке могла б початися твоя пригода."},
      mushroom:{title:"Стежка за дверцятами",instruction:"Знайди розмальовку із садом, квітами, деревами чи маленькими мешканцями природи. Уяви, що одна з деталей веде до чарівного лісу."},
      bottle:{title:"Світ крізь замкову щілину",instruction:"Знайди предмет або персонажа, який здається маленьким, але приховує великий світ. Обери сцену, де змінюються пропорції, час або звичні правила."}
    };
    res.json({ user: { id: p.telegram_id, first_name: p.first_name, username: p.username },
      progress: { currentEpisode: p.current_episode, currentRoute, routeHistory,
        choices: p.choices, storyFlags: p.story_flags, completedTasks: p.completed_tasks },
      episodes: episodes.map(e => ({...e, story: e.id === 2 ? (routeStories[firstAttribute] || e.story) : (challengeData[e.id]?.story || e.story),
        attributes: challengeData[e.id]?.attributes.map(([key,label,instruction])=>({key,label,instruction})) || null,
        branchTask: e.id === 2 ? (routeTasks[currentRoute || "key"] || null) : null,
        task: taskForEpisode(e, currentRoute, p.choices?.[String(e.id)])})),
      routeNames });
  } catch(e) { console.error(e); res.status(500).json({error:"Помилка завантаження профілю"}); }
});

app.post("/api/choice", auth, async (req,res) => {
  const { episodeId, choice } = req.body || {};
  const ep = episodes.find(e => e.id === Number(episodeId));
  if (!ep || (!['choice','routeChoice'].includes(ep.type) && !(ep.type === 'task' && challengeData[ep.id]))) return res.status(400).json({error:"У цьому епізоді немає вибору"});
  try {
    await ensureParticipant(req.user);
    const p = await getParticipant(req.user.id);
    if (Number(episodeId) > p.current_episode) return res.status(409).json({error:"Спочатку пройди попередні епізоди"});
    if (ep.type === "task" && !challengeData[ep.id].attributes.some(([key]) => key === choice))
      return res.status(400).json({error:"Обери один з атрибутів цього епізоду"});
    const choices = {...p.choices, [episodeId]: choice};
    let route = p.current_route;
    let history = Array.isArray(p.route_history) ? [...p.route_history] : [];
    if (ep.type === "task" && Number(episodeId) === 1) {
      const routeByAttribute = {key:"key",door:"mushroom",keyhole:"bottle"};
      route = routeByAttribute[choice];
      history.push({episode:1,route,attribute:choice,at:new Date().toISOString()});
    }
    if ([6,12].includes(Number(episodeId))) {
      if (!validRoutes.has(choice)) return res.status(400).json({error:"Невідомий маршрут"});
      route = choice;
      history.push({episode:Number(episodeId), route:choice, at:new Date().toISOString()});
    }
    const flags = {...p.story_flags};
    if (episodeId === 10) flags.ally = choice;
    if (episodeId === 14) flags.invitation = choice;
    if (episodeId === 16) flags.queenSide = choice;
    if (episodeId === 22) flags.ending = choice;
    const nextEpisode = ep.type === "task" ? p.current_episode : Number(episodeId)+1;
    await pool.query("UPDATE participants SET current_route=$2, route_history=$3, choices=$4, story_flags=$5, current_episode=GREATEST(current_episode,$6), updated_at=NOW() WHERE telegram_id=$1",
      [req.user.id, route, JSON.stringify(history), JSON.stringify(choices), JSON.stringify(flags), nextEpisode]);
    res.json({ok:true, currentRoute:route, nextEpisode});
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
    if (challengeData[ep.id] && !challengeData[ep.id].attributes.some(([key]) => key === p.choices?.[String(ep.id)]))
      return res.status(409).json({error:"Спочатку обери атрибут для цього завдання"});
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
  if (!ep || !["story","ending","branchTask"].includes(ep.type)) return res.status(400).json({error:"Цей епізод не можна пропустити"});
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
