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
  { id:1, title:"Кроляча нора", type:"task", task:1 },
  { id:2, title:"Басейн сліз", type:"staticTask", task:2 },
  { id:3, title:"Безглузда гонка", type:"task", task:3 },
  { id:4, title:"Дім Білого Кролика", type:"staticTask", task:4 },
  { id:5, title:"Порада Гусені", type:"task", task:5 },
  { id:6, title:"Порося і перець", type:"staticTask", task:6 },
  { id:7, title:"Божевільне чаювання", type:"task", task:7 },
  { id:8, title:"Крокетний майданчик Королеви", type:"staticTask", task:8 },
  { id:9, title:"Історія Черепахи Квазі", type:"task", task:9 },
  { id:10, title:"Танець омарів", type:"staticTask", task:10 },
  { id:11, title:"Хто вкрав пиріжки?", type:"task", task:11 },
  { id:12, title:"Свідчення Аліси", type:"staticTask", task:12 }
];

// Six choice episodes follow the odd-numbered chapters. Each choice opens
// one numbered creative task; the following even chapter gives one static
// route task based on that choice. Only odd episodes show attribute cards.
const challengeData = {
  1:{story:"Сидячи біля сестри, Аліса помічає Білого Кролика з годинником і біжить за ним. У великому залі вона знаходить маленькі дверцята до саду та золотий ключик. Обери знак свого першого шляху.",attributes:[
    ["key","🗝️ Золотий ключик","Знайди у своїй розмальовці ключ, замок або іншу річ, що може відчинити прихований шлях."],
    ["door","🚪 Маленькі дверцята","Обери ілюстрацію з дверима, аркою чи входом до місця, яке ховає цілий світ."],
    ["keyhole","🔒 Замкова щілина","Знайди маленьку деталь або отвір, крізь який можна уявити великий незвіданий світ."]] },
  3:{story:"Вибравшись із басейну сліз, Аліса зустрічає Мишу та інших птахів. Додо влаштовує дивну гонку без старту й фінішу, а переможцям дарує наперсток. Обери, що запам’ятається тобі найбільше.",attributes:[
    ["dodo","🦤 Додо","Знайди дивовижного птаха або персонажа, який міг би очолити незвичайну пригоду."],
    ["race","🏁 Безглузда гонка","Обери сцену з рухом, колом або змаганням, у якому правила постійно змінюються."],
    ["thimble","🪡 Наперсток","Знайди крихітний предмет, який у великій історії раптом стає важливою нагородою."]] },
  5:{story:"Гусінь питає Алісу, хто вона така, а тоді розповідає про гриб, що змінює зріст. Його різні боки ведуть до різних можливостей. Обери знак нового напряму своєї пригоди.",attributes:[
    ["caterpillar","🐛 Гусінь","Знайди персонажа, який змінюється або допомагає героїні краще зрозуміти себе."],
    ["mushroom","🍄 Чарівний гриб","Обери рослину чи гриб, що може приховувати незвичайну силу."],
    ["hookah","🪈 Димові кільця","Знайди завитки, візерунки або химерні форми, крізь які змінюється звичний світ."]] },
  7:{story:"На столі без кінця триває чаювання. Капелюшник, Березневий Заєць і Соня сперечаються про час, загадки й чашки. Обери деталь цього безглуздого чаювання.",attributes:[
    ["hat","🎩 Капелюх Капелюшника","Знайди незвичайний капелюх або предмет, який міг би розповісти про свого дивакуватого власника."],
    ["dormouse","🐭 Соня","Обери сонного персонажа або героя, який засинає у найневідповідніший момент."],
    ["teapot","🫖 Чайник і чашки","Знайди затишну композицію зі столом, посудом і кількома дрібними деталями."]] },
  9:{story:"Грифон приводить Алісу до Черепахи Квазі. Та сумує за морем і розповідає про дивовижну школу, де предмети й уроки зовсім не такі, як удома. Обери, що стане темою твого завдання.",attributes:[
    ["mock_turtle","🐢 Черепаха Квазі","Знайди морську істоту або персонажа, який приховує сумну чи незвичайну історію."],
    ["gryphon","🦅 Грифон","Обери фантастичну істоту, що поєднує риси різних тварин."],
    ["school","📚 Дивна школа","Знайди сцену з книжками, уроками чи навчанням, де правила можуть бути чарівними."]] },
  11:{story:"У королівському суді з’ясовують, хто вкрав пиріжки. Свідки плутаються, Валет заперечує провину, а Королева вже вимагає вироку. Обери підказку, з якої почнеш власний пошук доказів.",attributes:[
    ["cake","🥧 Пиріжки Королеви","Знайди апетитну страву або ласощі, через які могла б розгорітися ціла судова справа."],
    ["knave","🃏 Валет із колоди","Обери карткового персонажа або героя, якого підозрюють у дивній пригоді."],
    ["witnesses","👁️ Свідки","Знайди сцену, де хтось спостерігає за подіями й може знати більше, ніж говорить."]] }
};

const staticTasks = {
  2:{
    key:{title:"Пошук берега",instruction:"Уяви, що золотий ключик блиснув на дні басейну сліз. Знайди сцену з водою, берегом або маленькою річчю, яку треба врятувати."},
    door:{title:"Стежка до сухого берега",instruction:"Маленькі дверцята привели до басейну. Знайди ілюстрацію з водоймою, птахами чи рослинами біля води."},
    keyhole:{title:"Світ у краплині",instruction:"Крізь замкову щілину басейн здавався цілим морем. Знайди сцену, де маленька деталь змінює масштаб усього світу."}
  },
  4:{
    dodo:{title:"Несподіваний гість у домі",instruction:"Після гонки шлях веде до дому Білого Кролика. Знайди персонажа, який опинився не у своєму місці або дивує господаря."},
    race:{title:"Безлад у кролячому домі",instruction:"Передай рух і метушню: знайди сцену, у якій герой намагається вибратися з тісного чи дивного приміщення."},
    thimble:{title:"Маленький Білль",instruction:"Знайди крихітного персонажа або предмет, що допомагає героїні вибратися з великої халепи."}
  },
  6:{
    caterpillar:{title:"Дивна вечеря Герцогині",instruction:"Знайди сцену, де персонажі змінюються або поводяться неочікувано — наче немовля, що перетворилося на порося."},
    mushroom:{title:"Перець і чаклунська кухня",instruction:"Обери ілюстрацію з кухнею, спеціями, рослинами або їжею, що створює справжній безлад."},
    hookah:{title:"Кіт у клубах диму",instruction:"Знайди загадкового персонажа, який з’являється й зникає, або сцену з химерними завитками й димом."}
  },
  8:{
    hat:{title:"Крокет за правилами Королеви",instruction:"Знайди сцену з незвичайним головним убором, дивною грою або персонажем, який прагне керувати всіма навколо."},
    dormouse:{title:"Сон серед галасу",instruction:"Знайди персонажа, який намагається відпочити або заснути, поки навколо відбувається повний безлад."},
    teapot:{title:"Чаювання в королівському саду",instruction:"Знайди сад, квіти чи стіл, де затишок раптово перетворюється на дивну гру."}
  },
  10:{
    mock_turtle:{title:"Морська історія",instruction:"Знайди морську сцену або істоту, яка могла б розповісти про далекі місця й незвичайні пригоди."},
    gryphon:{title:"Дорога до танцю",instruction:"Обери фантастичну істоту або пару персонажів, які могли б повести тебе на химерний танець."},
    school:{title:"Урок танцю омарів",instruction:"Знайди сцену з ритмом, повторюваними рухами чи навчанням нового кроку."}
  },
  12:{
    cake:{title:"Останній доказ",instruction:"Знайди ласощі або частування, яке могло б стати головним доказом у судовій залі."},
    knave:{title:"Суд карткових персонажів",instruction:"Знайди карткових героїв або сцену, де хтось намагається довести свою невинуватість."},
    witnesses:{title:"Свідчення Аліси",instruction:"Обери сцену, де героїня сміливо говорить правду перед тими, хто вирішує її долю."}
  }
};

const storyBridges = {
  2:{
    key:"Золотий ключик відчинив дверцята до саду, та Аліса виявилася завеликою для проходу. Після напою вона зменшилася, знову змінила зріст і від хвилювання наплакала цілий басейн сліз.",
    door:"За маленькими дверцятами виднівся сад, але Аліса ніяк не могла до нього дістатися. Пляшечка й тістечко змусили її то зменшуватися, то рости, а сльози перетворили залу на басейн.",
    keyhole:"Крізь замкову щілину Аліса побачила сад за дверима. Вона скуштувала напій і тістечко, кілька разів змінила зріст, а від розгубленості наплакала цілий басейн."
  },
  4:{
    dodo:"Після гонки Додо нагородив Алісу наперстком. Саме тоді повернувся Білий Кролик: він шукав свої віяло й рукавички та прийняв Алісу за служницю Мері-Енн.",
    race:"Коли учасники безглуздої гонки розійшлися, повз промчав Білий Кролик. Він загубив віяло й рукавички, а Аліса побігла за ним до його будинку.",
    thimble:"Наперсток від Додо став пам’яткою про гонку. Невдовзі Білий Кролик попросив Алісу принести його речі до будинку — і там почалася нова плутанина."
  },
  6:{
    caterpillar:"Порада Гусені допомогла Алісі рушити далі. Незабаром вона почула чхання й побачила перцевий дим із будинку Герцогині.",
    mushroom:"Відкусивши шматочок гриба, Аліса підібрала зріст і вийшла на дорогу до будинку Герцогині, де Кухарка сипала перець у казан.",
    hookah:"Димові кільця розсіялися, і Аліса покинула Гусінь. За поворотом стояв будинок, звідки вітер ніс хмари перцю та чхання."
  },
  8:{
    hat:"Залишивши Капелюшника за чаєм, Аліса рушила далі й незабаром потрапила до саду Королеви, де садівники поспіхом фарбували білі троянди на червоні.",
    dormouse:"Коли Соня знову задрімала, за столом піднявся галас. Аліса залишила чаювання й натрапила на садівників, що фарбували білі троянди на червоні.",
    teapot:"Після ще однієї чашки Аліса попрощалася з чаюванням і вийшла до королівського саду, де садівники поспіхом фарбували білі троянди на червоні."
  },
  10:{
    mock_turtle:"Черепаха Квазі завершила свою сумну історію. Грифон покликав Алісу на берег, де саме готувалися до танцю омарів.",
    gryphon:"Грифон провів Алісу від Черепахи Квазі до морського берега й запропонував подивитися на химерний танець омарів.",
    school:"Уроки Черепахи Квазі завершилися дивним танцювальним кроком. Грифон запросив Алісу закріпити його на березі разом з омарами."
  },
  12:{
    cake:"Розмова про вкрадені пиріжки привела Алісу до свідчень. Коли Валет заперечив провину, Король викликав її до суду.",
    knave:"Валет заперечив звинувачення, і судді почали шукати свідка. Аліса встала, щоб розповісти, що бачила сама.",
    witnesses:"Свідки плуталися у своїх словах, тож увага суду перейшла до Аліси. Вона зібралася з думками й виступила зі своїми свідченнями."
  }
};

// A participant receives one persistent, random court drawing prompt on
// entering the final episode. The assignment lives in story_flags JSON, so
// this does not require a database schema change.
const courtAssignments = [
  {id:"cook",name:"Кухарка",icon:"👩‍🍳",image:null,instruction:"Намалюй Кухарку з суду: згадай її перцеву кухню, ложку або казан і перенеси один із цих образів на сторінку."},
  {id:"jurors",name:"Дванадцять присяжних",icon:"🃏",image:"/assets/soldiers.png",instruction:"Знайди сторінку, де є дванадцять персонажів або предметів. Якщо такої немає — створи власну групу з дванадцяти присяжних."},
  {id:"hearts_knave",name:"Валет чирв",icon:"♥️",image:"/assets/cards.png",instruction:"Знайди сторінку з Валетом чирв. Якщо у твоїй розмальовці є різні карткові масті, обери сторінку, де трапляється ромб ♦, і додай до неї Валета."},
  {id:"king",name:"Король",icon:"👑",image:"/assets/crown.png",instruction:"Намалюй Короля під час суду — на троні або поруч із сувоєм, коли він намагається вести слухання за правилами."},
  {id:"queen",name:"Королева",icon:"👑",image:"/assets/crest.png",instruction:"Намалюй Королеву в судовій залі: додай корону, суворий жест або карткову варту."},
  {id:"white_rabbit",name:"Білий Кролик",icon:"🐇",image:"/assets/rabbit.png",instruction:"Знайди сторінку з Білим Кроликом і зобрази його у суді з віялом, рукавичками чи трубою, якою він оголошує свідків."},
  {id:"alice",name:"Аліса",icon:"👧🏻",image:"/assets/episode-21.jpg",instruction:"Намалюй Алісу, яка виступає перед судом і спокійно розповідає, що бачила."},
  {id:"bill",name:"Білль-ящірка",icon:"🦎",image:"/assets/lizard.png",instruction:"Знайди або намалюй Білля-ящірку серед свідків. Додай драбину чи іншу деталь, що нагадує його невдалий спуск у димар."},
  {id:"hatter",name:"Капелюшник",icon:"🎩",image:"/assets/hat.png",instruction:"Намалюй Капелюшника як свідка: додай його великий капелюх, чашку або розгублену відповідь Королю."},
  {id:"march_hare",name:"Березневий Заєць",icon:"🐇",image:"/assets/rabbit.png",instruction:"Намалюй Березневого Зайця на місці свідка. Додай чашку з чаювання або його кумедну спробу відповідати судді."},
  {id:"dormouse",name:"Соня",icon:"🐭",image:"/assets/dormouse.png",instruction:"Намалюй Соню серед свідків: вона може дрімати просто під час запитань або прокинутися від галасу в залі."},
  {id:"cheshire_cat",name:"Чеширський Кіт",icon:"😺",image:"/assets/cat.png",instruction:"Намалюй Чеширського Кота, що з’являється у судовій залі — або залишає по собі лише загадкову усмішку."}
];

async function ensureCourtAssignment(participant) {
  if (Number(participant.current_episode) < 9) return participant;
  const flags = {...(participant.story_flags || {})};
  const existing = flags.courtAssignment;
  if (existing && courtAssignments.some(item => item.id === existing.id)) return participant;
  const assignment = courtAssignments[crypto.randomInt(courtAssignments.length)];
  flags.courtAssignment = {id:assignment.id, assignedAt:new Date().toISOString()};
  await pool.query("UPDATE participants SET story_flags=$2,updated_at=NOW() WHERE telegram_id=$1",
    [participant.telegram_id,JSON.stringify(flags)]);
  return {...participant,story_flags:flags};
}

const routeNames = { key: "Шлях таємниць", mushroom: "Зачарований сад", bottle: "Світ змін" };
const validRoutes = new Set(Object.keys(routeNames));

// New eight-week, three-route story. Story beats 1–4 are shared, weeks 2–5
// follow one of three branches, then all participants meet at the same court.
episodes.splice(0,episodes.length,
  {id:1,title:"Незвичайний Кролик",type:"story"},
  {id:2,title:"Падіння в кролячу нору",type:"story"},
  {id:3,title:"Таємничий коридор",type:"story"},
  {id:4,title:"Три загадкові двері",type:"task",task:1},
  {id:5,title:"Перша пригода",type:"staticTask",task:2},
  {id:6,title:"Дивовижна зустріч",type:"staticTask",task:3},
  {id:7,title:"Чудернацька пригода",type:"staticTask",task:4},
  {id:8,title:"На порозі Королівства",type:"staticTask",task:5},
  {id:9,title:"Суд над Валетом чирв",type:"staticTask",task:6},
  {id:10,title:"Останнє випробування",type:"staticTask",task:7},
  {id:11,title:"Пробудження",type:"story"},
  {id:12,title:"Щоденник мандрівниці",type:"staticTask",task:8}
);
for(const key of Object.keys(challengeData)) delete challengeData[key];
challengeData[4]={attributes:[
  ["sea","🔵 Блакитні двері — Загублене море","Обери цей шлях, якщо хочеш зустріти Мишу, Додо, Білого Кролика, Білля та Гусінь."],
  ["forest","🟣 Фіолетові двері — Зачарований ліс","Обери цей шлях, якщо тебе кличуть чарівні гриби, Герцогиня, Чеширський Кіт і нескінченне чаювання."],
  ["cards","🔴 Червоні двері — Королівство карт","Обери цей шлях, якщо хочеш побачити живі троянди, карткових садівників, Королеву й дивовижні ігри."]
]};
for(const key of Object.keys(routeNames)) delete routeNames[key];
Object.assign(routeNames,{sea:"🔵 Блакитні двері — Загублене море",forest:"🟣 Фіолетові двері — Зачарований ліс",cards:"🔴 Червоні двері — Королівство карт"});
validRoutes.clear(); Object.keys(routeNames).forEach(route=>validRoutes.add(route));
const secretRewards={sea:"Перлина з моря сліз",forest:"Срібний гриб",cards:"Таємнича карта з ромбом ♦"};
const commonStories={
  1:"Біля сестри Аліса помічає Білого Кролика з годинником. Він кудись поспішає, і цікавість бере гору: Аліса біжить за ним.",
  2:"Кролик зникає у норі, а Аліса стрибає слідом. Вона довго падає крізь тунель, повз полиці, шафи, карти й дивовижні речі.",
  3:"Падіння завершується у великому залі з багатьма дверима. Золотий ключик відчиняє маленькі дверцята до прекрасного саду, але Аліса ще не може крізь них пройти.",
  4:"Після пляшечки й тістечка Аліса нарешті стає достатньо маленькою. У саду на неї чекають три нові двері — кожні ведуть до іншої пригоди. Обери свій шлях.",
  9:"У Королівському залі судять Валета чирв, якого звинувачують у викраденні пиріжків. Король веде слухання, Королева вимагає вироку, а свідки плутаються у відповідях. Алісі випадає власне завдання суду.",
  10:"Суд стає дедалі безглуздішим. Королева вже хоче покарати Валета, та Аліса більше не боїться й заперечує проти несправедливого вироку. Вона раптом починає рости.",
  11:"Карткові солдати здіймаються в повітря й летять просто на Алісу. Вона здригається й прокидається біля сестри на березі річки: дивовижна подорож була сном.",
  12:"Тепер Аліса може зібрати спогади про Дивокрай в одну останню сторінку щоденника. Це завершує її восьмитижневу мандрівку."
};
const routeEpisodes={
 sea:{
  5:{title:"Море сліз",story:"Аліса знову опиняється у воді після дивовижних змін зросту. Поряд плавають Миша й інші мешканці, які намагаються вибратися на берег.",taskTitle:"Хто дістанеться берега?",instruction:"Розфарбуй водного мешканця, Мишу або сцену з морем сліз."},
  6:{title:"Перегони Додо",story:"На березі Додо влаштовує перегони без старту й фінішу. Усі біжать як заманеться, тож переможцями стають усі.",taskTitle:"Перегони без правил",instruction:"Розфарбуй Додо або будь-кого з учасників дивної гонки. Додай руху й власних правил."},
  7:{title:"Дім Білого Кролика",story:"Білий Кролик приймає Алісу за служницю й посилає по віяло та рукавички. Аліса опиняється в його домі й знову виростає.",taskTitle:"Метушня в кролячому домі",instruction:"Розфарбуй Білого Кролика, віяло, рукавички або кімнату, у якій Аліса стала завеликою."},
  8:{title:"Білль, цуценя й Гусінь",story:"Білля-ящірку відправляють у димар, але Аліса вибирається з дому й зустрічає величезне цуценя. Далі її шлях веде до Гусені на грибі, а за лісом уже видніється Королівський сад.",taskTitle:"Стежка до Королівського саду",instruction:"Розфарбуй Білля, велике цуценя, Гусінь або чарівний гриб — обери того, хто найкраще завершує морську гілку."}
 },
 forest:{
  5:{title:"Грибний гай",story:"Фіолетові двері приводять Алісу на галявину велетенських грибів. Один із них змінює її зріст і допомагає пройти крізь ліс.",taskTitle:"Галявина перетворень",instruction:"Розфарбуй великий гриб або створи власну галявину, де зміна розміру змінює все навколо."},
  6:{title:"Будинок Герцогині",story:"У будинку всі чхають від перцю, Кухарка кидається посудом, а Герцогиня тримає немовля, яке невдовзі перетвориться на порося.",taskTitle:"Перець і порося",instruction:"Розфарбуй Герцогиню, Кухарку, немовля-порося або найхаотичніший куточок кухні."},
  7:{title:"Усмішка Чеширського Кота",story:"Серед дерев з’являється Чеширський Кіт. Він говорить загадками, то зникає, то з’являється знову, залишаючи в повітрі усмішку.",taskTitle:"Кіт, що зникає",instruction:"Розфарбуй Чеширського Кота або намалюй лісову сцену, де спершу помітна тільки його усмішка."},
  8:{title:"Чаювання без кінця",story:"Кіт скеровує Алісу до Капелюшника, Березневого Зайця й Соні. За чаєм вони сперечаються про час, який зупинився після сварки Капелюшника з Часом.",taskTitle:"Чашка для зупиненого часу",instruction:"Розфарбуй учасника чаювання, годинник або композицію з чаєм і солодощами. Додай натяк на час, що застряг."}
 },
 cards:{
  5:{title:"Сад живих троянд",story:"За червоними дверима Аліса потрапляє до саду. Троє карткових садівників поспіхом фарбують білі троянди на червоні, бо посадили не ті квіти.",taskTitle:"Троянди й садівники",instruction:"Розфарбуй трояндову композицію або карткових садівників. Виріши, чи залишити одну троянду білою."},
  6:{title:"Поява Чирвової Королеви",story:"До саду прибуває карткова процесія. Аліса знайомиться з Чирвовою Королевою та Королем, а Королева запрошує її зіграти у крокет.",taskTitle:"Королівська процесія",instruction:"Розфарбуй Королеву, Короля або карткову процесію, що проходить садом."},
  7:{title:"Крокетний майданчик",story:"У Королеви фламінго стають молотками, їжаки — м’ячами, а карткові солдати — воротами. Гра постійно змінюється, а Королева сердиться.",taskTitle:"Найдивніша гра в крокет",instruction:"Розфарбуй фламінго, їжака або сцену крокету. Покажи, як важко грати за правилами, що весь час змінюються."},
  8:{title:"Грифон, Черепаха й танець омарів",story:"Грифон знайомить Алісу з Казна-Що-Не-Черепахою. Та розповідає про дивну школу й морське життя, а потім вони згадують квадриль омарів. З палацу долинають сурми: усіх кличуть на суд.",taskTitle:"Танець перед судом",instruction:"Розфарбуй Грифона, Казна-Що-Не-Черепаху або танок омарів — останню пригоду перед поверненням до Королівства карт."}
 }
};
courtAssignments.splice(0,courtAssignments.length,
 {id:"cook",name:"Кухарка Герцогині",icon:"👩‍🍳",image:null,instruction:"Намалюй Кухарку з суду: додай перцеву хмару, ложку чи казан."},
 {id:"jurors",name:"Дванадцять присяжних",icon:"🃏",image:"/assets/soldiers.png",instruction:"Намалюй сторінку з дванадцятьма присяжними. Якщо готової ілюстрації немає — створи власний ряд із 12 карткових персонажів."},
 {id:"hearts_knave",name:"Валет чирв",icon:"♥️",image:"/assets/cards.png",instruction:"Знайди сторінку з Валетом чирв. Якщо в розмальовці є різні масті, обери сторінку, де трапляється ромб ♦, і додай до неї Валета."},
 {id:"king",name:"Король",icon:"👑",image:"/assets/crown.png",instruction:"Намалюй Короля, який веде слухання, читає сувій або намагається навести лад у суді."},
 {id:"queen",name:"Чирвова Королева",icon:"👑",image:"/assets/crest.png",instruction:"Намалюй Королеву в суді — з короною, картковою вартою або грізним наказом."},
 {id:"hatter",name:"Божевільний Капелюшник",icon:"🎩",image:"/assets/hat.png",instruction:"Намалюй Капелюшника як свідка: додай великий капелюх, чашку чаю або його плутану відповідь."}
);
function storyForEpisode(ep,route){return routeEpisodes[route]?.[ep.id]?.story||commonStories[ep.id]||"";}
function titleForEpisode(ep,route){return routeEpisodes[route]?.[ep.id]?.title||ep.title;}
function wildTaskForEpisode(ep,route,choices={},storyFlags={}){
 if(ep.id===4){const a=challengeData[4].attributes.find(([key])=>key===choices["4"]);return a?{number:1,title:"Символ шляху: "+a[1].replace(/^\S+\s/,""),instruction:"Знайди й розфарбуй зображення обраних дверей або створи власний портал у свій маршрут.",condition:"Цей вибір визначає твої чотири наступні пригоди.",attribute:a[1]}:null;}
 if(ep.id>=5&&ep.id<=8){const s=routeEpisodes[route]?.[ep.id];return s?{number:ep.task,title:s.taskTitle,instruction:s.instruction,condition:"Твої двері: "+routeNames[route]+"."}:null;}
 if(ep.id===9){const a=courtAssignments.find(item=>item.id===storyFlags.courtAssignment?.id);return a?{number:6,title:"Тобі випав суд: "+a.name,instruction:a.instruction,condition:"Знайди персонажа у своїй розмальовці або створи власну сцену суду.",courtAssignment:a}:null;}
 if(ep.id===10)return{number:7,title:"Аліса говорить правду",instruction:"Розфарбуй Алісу, яка сперечається з Королевою, або створи сцену, де героїня знаходить у собі сміливість заперечити несправедливості.",condition:"Покажи контраст між маленькою Алісою й владною Королевою."};
 if(ep.id===12)return{number:8,title:"Остання сторінка пригоди",instruction:"Створи фінальну сторінку щоденника: Аліса прокидається біля сестри, а навколо лишаються спогади про її обраний маршрут.",condition:"Додай хоча б одного персонажа або символ зі свого маршруту."};
 return null;
}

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

async function initDb() {
  const schema = fs.readFileSync(path.join(__dirname, "db", "schema.sql"), "utf8");
  await pool.query(schema);
}

app.get("/api/me", auth, async (req,res) => {
  try {
    await ensureParticipant(req.user);
    let p = await getParticipant(req.user.id);
    p = await ensureCourtAssignment(p);
    let currentRoute = p.current_route;
    let routeHistory = Array.isArray(p.route_history) ? [...p.route_history] : [];
    res.json({ user:{id:p.telegram_id,first_name:p.first_name,username:p.username},
      progress:{currentEpisode:p.current_episode,currentRoute,routeHistory,choices:p.choices,storyFlags:p.story_flags,completedTasks:p.completed_tasks},
      episodes:episodes.map(e=>({...e,
        title:titleForEpisode(e,currentRoute),
        story:storyForEpisode(e,currentRoute),
        attributes:challengeData[e.id]?.attributes.map(([key,label,instruction])=>({key,label,instruction})) || null,
        task:wildTaskForEpisode(e,currentRoute,p.choices || {},p.story_flags || {})
      })),
      routeNames });
  } catch(e) { console.error(e); res.status(500).json({error:"Помилка завантаження профілю"}); }
});

app.post("/api/choice", auth, async (req,res) => {
  const {episodeId,choice} = req.body || {};
  const ep = episodes.find(e=>e.id===Number(episodeId) && e.type==="task" && challengeData[e.id]);
  if (!ep) return res.status(400).json({error:"У цьому епізоді немає вибору атрибута"});
  try {
    await ensureParticipant(req.user);
    const p = await getParticipant(req.user.id);
    if (Number(episodeId) > p.current_episode) return res.status(409).json({error:"Спочатку пройди попередні епізоди"});
    if (Number(episodeId) === 4 && (p.completed_tasks || []).includes(1)) return res.status(409).json({error:"Маршрут уже закріплено після першої творчої роботи"});
    if (!challengeData[ep.id].attributes.some(([key])=>key===choice))
      return res.status(400).json({error:"Обери один з атрибутів цього епізоду"});
    const choices = {...(p.choices||{}),[String(episodeId)]:choice};
    let route = p.current_route;
    const history = Array.isArray(p.route_history) ? [...p.route_history] : [];
    const nextRoute = Number(episodeId)===4 && validRoutes.has(choice) ? choice : null;
    if (nextRoute) {
      route = nextRoute;
      history.push({episode:Number(episodeId),route,attribute:choice,at:new Date().toISOString()});
    }
    await pool.query("UPDATE participants SET current_route=$2,route_history=$3,choices=$4,updated_at=NOW() WHERE telegram_id=$1",
      [req.user.id,route,JSON.stringify(history),JSON.stringify(choices)]);
    res.json({ok:true,currentRoute:route,nextEpisode:p.current_episode});
  } catch(e) { console.error(e); res.status(500).json({error:"Не вдалося зберегти вибір"}); }
});

app.post("/api/complete-task", auth, async (req,res) => {
  const { episodeId, note = "", imageUrl = "" } = req.body || {};
  const ep = episodes.find(e => e.id === Number(episodeId) && ["task","staticTask"].includes(e.type));
  if (!ep) return res.status(400).json({error:"Невідоме творче завдання"});
  if (String(note).length > 1000 || String(imageUrl).length > 1500) return res.status(400).json({error:"Занадто довгий текст"});
  try {
    await ensureParticipant(req.user);
    const p = await getParticipant(req.user.id);
    if (Number(episodeId) > p.current_episode) return res.status(409).json({error:"Спочатку пройди попередні епізоди"});
    if (challengeData[ep.id] && !challengeData[ep.id].attributes.some(([key]) => key === p.choices?.[String(ep.id)]))
      return res.status(409).json({error:"Спочатку обери атрибут для цього завдання"});
    if (ep.type === "staticTask" && !wildTaskForEpisode(ep,p.current_route,p.choices || {},p.story_flags || {}))
      return res.status(409).json({error:"Не вдалося визначити завдання за попереднім вибором"});
    const completed = Array.isArray(p.completed_tasks) ? [...p.completed_tasks] : [];
    if (!completed.includes(ep.task)) completed.push(ep.task);
    await pool.query(
      `INSERT INTO submissions (telegram_id, task_no, note, image_url, status)
       VALUES ($1,$2,$3,$4,'submitted')
       ON CONFLICT (telegram_id,task_no) DO UPDATE SET note=EXCLUDED.note,image_url=EXCLUDED.image_url,status='submitted',created_at=NOW()`,
      [req.user.id, ep.task, String(note), String(imageUrl)]
    );
    await pool.query("UPDATE participants SET completed_tasks=$2, current_episode=GREATEST(current_episode,$3), updated_at=NOW() WHERE telegram_id=$1",
      [req.user.id, JSON.stringify(completed), Math.min(Number(episodeId)+1,12)]);
    if (Number(episodeId) === 7 && !p.story_flags?.secretDoorReward) {
      const flags={...(p.story_flags||{}),secretDoorReward:secretRewards[p.current_route]||"Золотий ключик"};
      await pool.query("UPDATE participants SET story_flags=$2,updated_at=NOW() WHERE telegram_id=$1",[req.user.id,JSON.stringify(flags)]);
    }
    if (Number(episodeId) === 8) await ensureCourtAssignment({...p,current_episode:9});
    res.json({ok:true, completedTasks:completed, nextEpisode:Math.min(Number(episodeId)+1,12)});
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
