
const $ = sel => document.querySelector(sel);

const CATEGORIES = [
  {key:"ones", label:"Așii"},
  {key:"twos", label:"Doi"},
  {key:"threes", label:"Trei"},
  {key:"fours", label:"Patru"},
  {key:"fives", label:"Cinci"},
  {key:"sixes", label:"Șase"},
  {key:"three_kind", label:"Trei de un fel"},
  {key:"four_kind", label:"Patru de un fel"},
  {key:"full_house", label:"Full House"},
  {key:"small_straight", label:"Mică chintă"},
  {key:"large_straight", label:"Mare chintă"},
  {key:"yahtzee", label:"Yahtzee"},
  {key:"chance", label:"Șansă"}
];

function counts(dice) {
  const c = [0,0,0,0,0,0,0];
  for (const d of dice) c[d]++;
  return c;
}
function isStraight(vals) {
  const uniq = [...new Set(vals)].sort((a,b)=>a-b);
  const str = uniq.join("");
  const has1234 = str.includes("1234");
  const has2345 = str.includes("2345");
  const has3456 = str.includes("3456");
  const small = has1234 || has2345 || has3456;
  const large = (str === "12345") || (str === "23456");
  return {small, large};
}
function scoreCategory(dice, cat) {
  const c = counts(dice);
  const sum = dice.reduce((a,b)=>a+b,0);
  switch(cat) {
    case "ones": return c[1]*1;
    case "twos": return c[2]*2;
    case "threes": return c[3]*3;
    case "fours": return c[4]*4;
    case "fives": return c[5]*5;
    case "sixes": return c[6]*6;
    case "three_kind": return c.some(v=>v>=3)? sum : 0;
    case "four_kind": return c.some(v=>v>=4)? sum : 0;
    case "full_house": return (c.some(v=>v===3) && c.some(v=>v===2)) ? 25 : 0;
    case "small_straight": return isStraight(dice).small ? 30 : 0;
    case "large_straight": return isStraight(dice).large ? 40 : 0;
    case "yahtzee": return c.some(v=>v===5) ? 50 : 0;
    case "chance": return sum;
    default: return 0;
  }
}

function totals(scorecard) {
  const upper = (scorecard.ones??0)+(scorecard.twos??0)+(scorecard.threes??0)+
                (scorecard.fours??0)+(scorecard.fives??0)+(scorecard.sixes??0);
  const upperBonus = upper >= 63 ? 35 : 0;
  const lower = (scorecard.three_kind??0)+(scorecard.four_kind??0)+(scorecard.full_house??0)+
                (scorecard.small_straight??0)+(scorecard.large_straight??0)+(scorecard.yahtzee??0)+(scorecard.chance??0);
  const total = upper + upperBonus + lower;
  return {upper, upperBonus, lower, total};
}

let socket = null;
let local = {
  name: "",
  code: "",
  meId: null,
  state: null,
  preview: {},
};

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(()=>el.remove(), 2200);
}

function viewLobby() {
  $("#app").innerHTML = `
    <section class="card p-4 md:p-6">
      <div class="grid md:grid-cols-2 gap-4 md:gap-6">
        <div>
          <h2 class="text-xl font-bold mb-2">Creează / Intră într-o cameră</h2>
          <p class="text-sm text-neutral-400 mb-4">Fără conturi. Alege un nume afișat și un cod de 4-6 caractere (ex: <span class="font-bold">ZAR5</span>).</p>
          <div class="grid gap-3">
            <label class="grid gap-2">
              <span class="text-sm text-neutral-300">Numele tău</span>
              <input id="name" class="bg-neutral-900 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-lime-400/40" placeholder="ex. Andrei" maxlength="16"/>
            </label>
            <label class="grid gap-2">
              <span class="text-sm text-neutral-300">Cod cameră</span>
              <input id="code" class="bg-neutral-900 rounded-xl px-3 py-2 uppercase tracking-widest outline-none focus:ring-2 focus:ring-lime-400/40" placeholder="ex. ZAR5" maxlength="6"/>
            </label>
            <button id="join" class="button button-primary">Intră în cameră</button>
          </div>
        </div>
        <div class="p-4 bg-neutral-900/50 rounded-2xl">
          <h3 class="font-semibold mb-2">Cum funcționează</h3>
          <ol class="list-decimal ml-5 space-y-1 text-sm text-neutral-300">
            <li>Scrii un nume și un cod de cameră.</li>
            <li>Trimite același cod prietenilor tăi.</li>
            <li>Când toți sunteți gata, gazda apasă <b>Start</b>.</li>
          </ol>
        </div>
      </div>
    </section>
  `;

  $("#join").onclick = () => {
    const name = $("#name").value.trim() || "Jucător";
    const code = ($("#code").value.trim() || "ZAR5").toUpperCase();
    local.name = name;
    local.code = code;
    connect();
  };
}

function connect() {
  socket = io();
  socket.on("connect", () => {
    local.meId = socket.id;
    socket.emit("join_room", {code: local.code, name: local.name});
  });
  socket.on("error_msg", (msg) => toast(msg));
  socket.on("room_state", renderRoom);
}

function renderRoom(state) {
  local.state = state;
  const me = state.players.find(p=>p.id===local.meId);
  const isHost = state.hostId === local.meId;
  const turnPlayer = state.players[state.turnIndex];

  $("#app").innerHTML = `
    <section class="grid gap-4">
      <div class="card p-4 md:p-6">
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <div class="flex items-center gap-3">
            <div class="text-xs text-neutral-400">Camera</div>
            <div class="px-3 py-1 rounded-xl bg-neutral-900 font-bold tracking-widest">${local.code}</div>
          </div>
          <div class="flex items-center gap-2">
            ${isHost ? `<button id="start" class="button button-primary ${state.started?'opacity-50 pointer-events-none':''}">Start joc</button>` : ""}
            <label class="flex items-center gap-2 text-sm">
              <input id="ready" type="checkbox" class="accent-lime-400" ${me?.ready ? "checked" : ""} ${state.started?"disabled":""}/>
              Gata de start
            </label>
          </div>
        </div>

        <div class="mt-4 grid sm:grid-cols-2 gap-4">
          <div class="p-3 rounded-xl bg-neutral-900/40">
            <div class="text-sm text-neutral-400 mb-2">Jucători</div>
            <div class="flex flex-wrap gap-2">
              ${state.players.map(p => `
                <div class="px-3 py-2 rounded-xl ${p.id===state.hostId?'bg-lime-400 text-neutral-900':'bg-neutral-900'}">
                  ${p.name}${p.id===state.hostId ? ' ⭐' : ''}${p.ready && !state.started ? ' ✅' : ''}
                </div>
              `).join("")}
            </div>
          </div>
          <div class="p-3 rounded-xl bg-neutral-900/40">
            <div class="text-sm text-neutral-400 mb-1">Status</div>
            <div class="text-sm">
              ${state.started
                ? `Este rândul lui <b>${turnPlayer?.name||"?"}</b>. ${state.rollsLeft} aruncări rămase.`
                : `Așteptăm start-ul gazdei.`}
            </div>
          </div>
        </div>
      </div>

      <div class="card p-4 md:p-6">
        <div class="grid gap-4 md:grid-cols-[1fr,1fr]">
          <div>
            <div class="grid grid-cols-5 gap-2 md:gap-3 mb-3">
              ${state.dice.map((v,i)=>`
                <div data-die="${i}" class="die ${state.held[i]?'held':''} bg-neutral-900">
                  <span>${v}</span>
                </div>
              `).join("")}
            </div>
            <div class="flex gap-2">
              <button id="roll" class="button button-primary ${(!state.started || turnPlayer?.id!==local.meId || state.rollsLeft<=0) ? 'opacity-50 pointer-events-none':''}">Aruncă zarurile</button>
            </div>
          </div>

          <div>
            <table class="table w-full text-sm">
              <thead><tr><th>Categorie</th><th>Scor</th><th class="text-right">Alege</th></tr></thead>
              <tbody>
                ${CATEGORIES.map(cat => {
                  const my = me?.scorecard?.[cat.key];
                  const canPick = state.started && turnPlayer?.id===local.meId && my===null;
                  const preview = canPick ? scoreCategory(state.dice, cat.key) : null;
                  return `
                    <tr>
                      <td>${cat.label}</td>
                      <td>${my===null? (preview!==null? `<span class="text-neutral-400">(${preview})</span>` : "-") : my}</td>
                      <td class="text-right">
                        <button data-cat="${cat.key}" class="button ${canPick?'':'opacity-50 pointer-events-none'}">Marchează</button>
                      </td>
                    </tr>
                  `;
                }).join("")}
                <tr><td class="font-bold pt-3">Totaluri</td><td colspan="2" class="pt-3"></td></tr>
                <tr class="text-neutral-400">
                  <td>Sus</td><td colspan="2">${me? totals(me.scorecard).upper : "-"}</td>
                </tr>
                <tr class="text-neutral-400">
                  <td>Bonus sus</td><td colspan="2">${me? totals(me.scorecard).upperBonus : "-"}</td>
                </tr>
                <tr class="font-bold">
                  <td>Total</td><td colspan="2">${me? totals(me.scorecard).total : "-"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  `;

  // events
  $("#ready")?.addEventListener("change", (e)=> socket.emit("set_ready", e.target.checked));
  $("#start")?.addEventListener("click", ()=> socket.emit("start_game"));
  $("#roll")?.addEventListener("click", ()=> socket.emit("roll"));
  document.querySelectorAll("[data-die]").forEach(el => {
    el.addEventListener("click", () => {
      const idx = Number(el.getAttribute("data-die"));
      socket.emit("toggle_hold", idx);
    });
  });
  document.querySelectorAll("[data-cat]").forEach(btn => {
    btn.addEventListener("click", () => {
      const cat = btn.getAttribute("data-cat");
      socket.emit("score", cat);
    });
  });
}

viewLobby();
