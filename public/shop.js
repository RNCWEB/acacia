import {
  $,
  h,
  money,
  price,
  norm,
  find,
  states,
  today,
  api,
  warn,
  options,
} from "./common.js";
let db,
  cart = {},
  category = "",
  limit = 24,
  timer;
const storage = "acacia-cart-v1";
try {
  cart = JSON.parse(localStorage.getItem(storage) || "{}") || {};
} catch {}
function track(kind, item) {
  try {
    let sid = sessionStorage.sid;
    if (!sid || Date.now() - Number(sessionStorage.last) > 1800000) {
      sid = sessionStorage.sid = crypto.randomUUID();
      const source =
        new URLSearchParams(location.search).get("utm_source") ||
        document.referrer;
      api("event", {
        kind: "source",
        sid,
        item: /instagram/i.test(source)
          ? "Instagram"
          : /whatsapp|wa\.me/i.test(source)
            ? "WhatsApp"
            : /ads|anuncio/i.test(source)
              ? "Anuncio"
              : /google/i.test(source)
                ? "Google"
                : source
                  ? "Outro"
                  : "Direto",
      }).catch(() => {});
    }
    sessionStorage.last = Date.now();
    api("event", { kind, item, sid }).catch(() => {});
  } catch {}
}
const product = (id) => find(db.products, id);
const sector = (id) => find(db.sectors, id);
const group = (id) => find(db.categories, id)?.name || "";
const link = (phone, text) =>
  "https://wa.me/55" + phone + "?text=" + encodeURIComponent(text);
function contacts(s, cartOnly = false) {
  const alt = s.alternative || db.settings.alternative;
  const a = (n, label) =>
    '<a class="btn light" data-contact="' +
    s.id +
    '" target="_blank" rel="noopener noreferrer" href="' +
    h(
      link(
        n,
        (s.message || "Olá!") + " Gostaria de falar sobre " + s.name + ".",
      ),
    ) +
    '">' +
    label +
    "</a>";
  return (
    (s.active && s.phone
      ? cartOnly
        ? ""
        : a(s.phone, "Conversar pelo WhatsApp")
      : "<p>Atendimento indisponível neste setor.</p>") +
    (alt && alt !== s.phone ? "<p>Precisa de ajuda?</p>" + a(alt, "Contato alternativo") : "")
  );
}

function paymentFields(container) {
  container.innerHTML = '<label>Forma de pagamento<select required name="payment"><option value="">Selecione</option><option>Pix</option><option>Dinheiro</option><option>Cartão</option></select></label>' +
    '<label hidden>Tipo de cartão<select required disabled name="cardType"><option value="">Selecione</option><option>Crédito</option><option>Débito</option></select></label>' +
    '<label hidden>Precisa de troco?<select required disabled name="change"><option value="">Selecione</option><option>Não</option><option>Sim</option></select></label>' +
    '<label hidden>Troco para quanto? (R$)<input disabled required name="cash" inputmode="decimal" placeholder="Ex. 300,00" maxlength="12" pattern="[0-9]+([,.][0-9]{1,2})?" /></label>';
  const [method, type, change, cash] = container.querySelectorAll('select,input');
  function show(field, visible) {
    field.disabled = field.parentElement.hidden = !visible;
    if (!visible) field.value = '';
  }
  function update() {
    show(type, method.value === 'Cartão');
    show(change, method.value === 'Dinheiro');
    show(cash, change.value === 'Sim');
    cash.setCustomValidity('');
  }
  container.onchange = update;
  cash.oninput = () => cash.setCustomValidity('');
  update();
  return total => {
    if (method.value === 'Cartão') return 'Pagamento: Cartão de ' + type.value.toLowerCase();
    if (method.value === 'Pix') return 'Pagamento: Pix';
    if (change.value === 'Não') return 'Pagamento: Dinheiro · Sem troco';
    const amount = Math.round(Number(cash.value.replace(',', '.')) * 100);
    if (!(amount >= total && amount > 0)) {
      cash.setCustomValidity('Informe um valor de pelo menos ' + money(total) + '.');
      cash.reportValidity(); cash.setCustomValidity('');
      return null;
    }
    return 'Pagamento: Dinheiro · Troco para ' + money(amount);
  };
}
const checkoutPayment = document.createElement('div');
checkoutPayment.className = 'formgrid';
$('checkout').querySelector('.formgrid').after(checkoutPayment);
const paymentText = paymentFields(checkoutPayment);
function quickPayment(id) {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = '<form><h2>Como vai pagar?</h2><p></p><div class="formgrid"></div><p><button type="button" class="btn light">Cancelar</button> <button class="btn">Abrir WhatsApp</button></p></form>';
  document.body.append(dialog);
  const p = product(id);
  dialog.querySelector('p').textContent = p.name + ' · ' + money(price(p));
  const describe = paymentFields(dialog.querySelector('div'));
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const payment = describe(price(p));
    if (!payment) return;
    dialog.close();
    quickOrder(id, payment);
  };
  dialog.showModal();
}
async function quickOrder(id, payment) {
  const p = product(id);
  try {
    const q = await api("quote", {
      sector: p.sector,
      lines: [{ id, qty: 1, status: p.status, price: price(p) }],
    });
    track("contact", p.sector);
    location.assign(
      link(
        q.phone,
        (q.message || "Olá!") +
          " Quero pedir 1 × " +
          q.items[0].name +
          " (" +
          money(q.total) +
          ").\n" + payment + "\nPodemos combinar a entrega ou retirada?",
      ),
    );
  } catch (e) {
    warn(e);
    await refresh().catch(warn);
  }
}
function card(p, detail = false) {
  const s = sector(p.sector);
  const photo = p.images.length
    ? p.images
        .slice(0, detail ? 6 : 1)
        .map(
          (x) =>
            '<img loading="lazy" width="480" height="360" src="/img/' +
            x +
            '" alt="' +
            h(p.name) +
            '">',
        )
        .join("")
    : h(p.emoji || "💐");
  const url = "#produto/" + p.id;
  return (
    (detail
      ? photo
      : '<a class="photo" href="' +
        url +
        '" aria-label="' +
        h(p.name) +
        '">' +
        photo +
        "</a>") +
    '<div class="details"><div class="muted">' +
    (p.featured ? "★ Destaque · " : "") +
    h(group(p.category)) +
    '</div><h3><a href="' +
    url +
    '">' +
    h(p.name) +
    '</a></h3><div class="muted">' +
    h(p.description) +
    '</div><div class="price">' +
    (p.promo !== null
      ? '<del class="muted">' + money(p.price) + "</del> "
      : "") +
    money(price(p)) +
    '<div class="muted">' +
    p.status +
    '</div></div><div class="actions">' +
    (p.status === "Esgotado"
      ? ""
      : '<button class="btn" data-add="' +
        p.id +
        '">+ Adicionar ao carrinho</button>') +
    (s.active && s.phone && p.status !== "Esgotado"
      ? '<button class="btn light" data-quick="' +
        p.id +
        '">Pedir no WhatsApp</button>'
      : "") +
    (s.active && s.phone
      ? '<a class="btn line" data-contact="' +
        s.id +
        '" target="_blank" rel="noopener noreferrer" href="' +
        h(
          link(
            s.phone,
            (s.message || "Olá!") +
              " Tenho interesse em " +
              p.name +
              " (" +
              money(price(p)) +
              "). Pode me ajudar?",
          ),
        ) +
        '">Tirar dúvida</a>'
      : contacts(s)) +
    "</div></div>"
  );
}
let saved=new Set(),favOnly=false;
try{saved=new Set(JSON.parse(localStorage.acaciaFav||'[]'))}catch{}
const featured=['Sol da Ilha','Jardim de Lírios','Amor em Flor','Doce Aurora'];
function controls(p){
 const id=h(p.id),q=cart[p.id],name=h(p.name);
 if(p.status==='Esgotado')return '<button disabled>Esgotado</button>';
 return q?'<button aria-label="Diminuir '+name+'" data-minus="'+id+'">−</button><b>'+q+'</b><button aria-label="Aumentar '+name+'" data-add="'+id+'">+</button>':'<button data-add="'+id+'">＋　Adicionar</button>'
}
function tile(p){
 let id=h(p.id),name=h(p.name);
 return '<a class="open" href="#produto/'+id+'">'+(p.images.length?'<img loading="lazy" alt="" src="/img/'+p.images[0]+'">':'<div>✿</div>')+'<h3>'+name+'</h3></a><button class="save" aria-label="Favoritar '+name+'" aria-pressed="'+saved.has(p.id)+'" data-save="'+id+'"></button><strong>'+(p.promo!==null?'<del>'+money(p.price)+'</del> ':'')+money(price(p))+'</strong>'+(p.status==='Sob encomenda'?'<small>Sob encomenda</small>':'')+'<div class="buy" data-id="'+id+'">'+controls(p)+'</div>'
}
function syncTiles(){document.querySelectorAll('.buy').forEach(el=>{const p=product(el.dataset.id);if(p&&el.dataset.qty!==String(cart[p.id]||0)){el.dataset.qty=cart[p.id]||0;el.innerHTML=controls(p)}})}
function toggleSave(t){
 let id=t.dataset.save;saved.has(id)?saved.delete(id):saved.add(id);
 try{localStorage.acaciaFav=JSON.stringify([...saved])}catch{}
 t.setAttribute('aria-pressed',saved.has(id));if(favOnly)render()
}
function updateBag(total){
 const n=Number($('cartCount').textContent);
 $('sum').textContent=n+(n===1?' item · ':' itens · ')+money(total);
 $('float').hidden=!n;document.body.classList.toggle('filled',!!n)
}
function resetAll(){
 $('filters').reset();$('search').value='';category='';$('sort').value='';limit=24;
 if(location.hash.startsWith('#categoria'))history.replaceState(null,'','#catalogo');
 if(db)render()
}
function navigate(page){
 if(page!=='produto')favOnly=page==='favoritos';
 if(page==='inicio'||favOnly)resetAll();
 document.body.dataset.page=page||'inicio';
 $('heading').textContent=favOnly?'Favoritos':'Encontre seu produto';
 $('dock').querySelectorAll('a').forEach(a=>a.classList.toggle('current',a.hash==='#'+(page==='categoria'?'catalogo':page||'inicio')));
 if($('filterBox').open)$('filterBox').close()
}
let bands=[['',''],['','100'],['100','200'],['200.01','']];
function decorate(list){
 const mode=$('sort').value;
 const rank=p=>p.featured?-1:featured.includes(p.name)?featured.indexOf(p.name):10;
 list.sort((a,b)=>mode==='name'?a.name.localeCompare(b.name,'pt-BR'):mode?(price(a)-price(b))*(mode==='low'?1:-1):rank(a)-rank(b));
 $('sorted').textContent=$('sort').selectedOptions[0].textContent;
 $('ranges').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',bands[i][0]===$('min').value&&bands[i][1]===$('max').value));
 const tags=[group(category),$('stock').value,$('promo').checked&&'Promoções',$('star').checked&&'Destaques',!document.querySelector('#ranges [aria-pressed=true]')&&'Preço'].filter(Boolean);
 $('summary').hidden=!tags.length;$('clear').textContent=tags.join(' · ')+' ×';
 $('count').hidden=!!list.length;
}
$('ranges').onclick=e=>{let i=e.target.dataset.range;if(i===undefined||!db)return;[$('min').value,$('max').value]=bands[i];limit=24;render()};
$('sort').onchange=()=>db&&render();
$('search').oninput=()=>{if(!db)return;if(location.hash==='#setores')location.hash='catalogo';limit=24;render();window.scrollTo(0,0)};
$('tune').onclick=()=>$('filterBox').showModal();
$('resetFilters').onclick=$('clear').onclick=resetAll;
$('dialogCategories').onclick=e=>{if(e.target.closest('a'))$('filterBox').close()};
$('filters').addEventListener('submit',()=>$('filterBox').close());
$('dock').onclick=e=>{if(e.target.closest('a')?.hash===location.hash)route()};

function render() {
  if (category && !group(category)) { category = ""; if (location.hash.startsWith("#categoria/")) history.replaceState(null, "", "#catalogo"); }
  const chips = [{ id: "", name: "Todos os produtos" }, ...db.categories]
    .map(
      (c) =>
        '<a class="chip ' +
        (category === c.id ? "active" : "") +
        '" ' + (category === c.id ? 'aria-current="true" ' : '') + 'href="' +
        (c.id ? "#categoria/" + encodeURIComponent(c.id) : "#catalogo") +
        '">' +
        h(c.name) +
        "</a>",
    )
    .join("");
  $("categories").innerHTML = $("dialogCategories").innerHTML = chips;
  const q = norm($("search").value.trim());
  const list = db.products.filter(
    (p) =>
      (!favOnly || saved.has(p.id)) && (!category || p.category === category) &&
      norm(p.name + " " + p.description + " " + group(p.category)).includes(
        q,
      ) &&
      price(p) >= Math.round($("min").value * 100) &&
      (!$("max").value || price(p) <= Math.round($("max").value * 100)) &&
      (!$("stock").value || p.status === $("stock").value) &&
      (!$("promo").checked || p.promo !== null) &&
      (!$("star").checked || p.featured),
  );
  decorate(list);
  $("count").textContent = list.length
    ? list.length + " produto(s)"
    : "Nenhum produto encontrado. Experimente outros filtros.";
  $("products").innerHTML = list
    .slice(0, limit)
    .map((p) => '<article class="product">' + tile(p) + "</article>")
    .join("");
  $("more").hidden = list.length <= limit;
  $("contacts").innerHTML = db.sectors
    .map(
      (s) =>
        '<article class="panel"><h3>' +
        h(s.name) +
        "</h3><p>" +
        h(s.description) +
        "</p><p>" +
        h(s.hours) +
        "</p>" +
        contacts(s) +
        "</article>",
    )
    .join("");
}
function grouped() {
  const groups = new Map();
  for (const [id, qty] of Object.entries(cart)) {
    const p = product(id),
      key = p?.sector || "";
    if (!groups.has(key)) groups.set(key, []);
    groups
      .get(key)
      .push({ id, qty, price: p ? price(p) : 0, status: p?.status });
  }
  return groups;
}
function basket() {
  $("cartCount").textContent = Object.values(cart).reduce((a, b) => a + b, 0);
  let total = 0,
    html = "",
    buttons = "";
  for (const [id, lines] of grouped()) {
    const s = sector(id),
      name = h(s?.name || "Indisponíveis");
    const subtotal = lines.reduce((a, x) => a + x.price * x.qty, 0);
    total += subtotal;
    html +=
      '<section class="panel"><h3>' +
      name +
      "</h3>" +
      lines
        .map((x) => {
          const remove =
            '<button class="btn light" data-remove="' +
            h(x.id) +
            '">Remover</button>';
          return (
            '<div class="headrow lineitem"><div>' +
            h(product(x.id)?.name || "Produto removido") +
            " · " +
            h(x.status) +
            "<br>" +
            money(x.price) +
            " × " +
            x.qty +
            " = " +
            money(x.price * x.qty) +
            '</div><div class="actions"><button class="btn light" data-minus="' +
            h(x.id) +
            '" aria-label="Diminuir">−</button>' +
            x.qty +
            '<button class="btn light" data-add="' +
            h(x.id) +
            '" aria-label="Aumentar">+</button>' +
            remove +
            "</div></div>"
          );
        })
        .join("") +
      "<p>Subtotal · " +
      money(subtotal) +
      "</p></section>";
    if (!s || lines.some((x) => x.status === "Esgotado"))
      buttons += "<p>Remova os itens indisponíveis de " + name + ".</p>";
    else
      buttons +=
        (s.active && s.phone
          ? '<button class="btn" value="' +
            id +
            '">Abrir WhatsApp · ' +
            name +
            " · " +
            money(subtotal) +
            "</button>"
          : "<strong>" + name + "</strong>") + contacts(s, true);
  }
  $("lines").innerHTML = html
    ? html + "<h2>Total · " + money(total) + "</h2>"
    : "Seu carrinho está vazio.";
  $("checkout").hidden = !html;
  $("send").innerHTML = buttons;
  updateBag(total);
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("button,a");
  if (!t) return;
  const { contact, add, minus, remove } = t.dataset;
  if(t.dataset.save){toggleSave(t);return}
  if (t.dataset.quick) return quickPayment(t.dataset.quick);
  if (contact) track("contact", contact);
  const id = add || minus || remove;
  if (!id) return;
  if (add) {
    if (!product(id) || product(id).status === "Esgotado" || cart[id] >= 99)
      return warn("Produto indisponível ou limite atingido.");
    cart[id] = (cart[id] || 0) + 1;
    track("add", id);
    if ($("detail").open) $("detail").close();
    $("toast").textContent = "Produto adicionado ao carrinho";
    clearTimeout(timer);
    if(!$("shop").hidden)$("toast").textContent="";
    timer = setTimeout(() => ($("toast").textContent = ""), 2200);
  } else if (remove || --cart[id] <= 0) delete cart[id];
  try {
    localStorage.setItem(storage, JSON.stringify(cart));
  } catch {}
  basket();
  syncTiles();
});
$("mode").onchange = () => {
  $("delivery").hidden = !($("address").required =
    $("mode").value === "Entrega");
};
$("date").min = today();
$("checkout").onsubmit = async (e) => {
  e.preventDefault();
  const button = e.submitter,
    id = button?.value;
  if (!id) return;
  const lines = grouped().get(id),
    form = Object.fromEntries(new FormData(e.target));
  const payment = paymentText(lines.reduce((sum, x) => sum + x.qty * x.price, 0));
  if (!payment) return;
  button.disabled = true;
  try {
    const q = await api("quote", { sector: id, lines });
    if (JSON.stringify(lines) !== JSON.stringify(grouped().get(id)))
      return warn("O carrinho mudou. Confira o pedido.");
    const msg = [
      q.message || "Olá!",
      "Pedido para " + q.name,
      "Nome: " + form.name,
      ...q.items.map(
        (x) =>
          x.qty +
          " × " +
          x.name +
          " (" +
          x.status +
          ") · " +
          money(x.price) +
          " cada · " +
          money(x.qty * x.price),
      ),
      "Subtotal: " + money(q.total),
      payment,
      form.mode + (form.mode === "Entrega" ? " em " + form.address : ""),
      "Data: " + form.date.split("-").reverse().join("/"),
      form.notes && "Observações: " + form.notes,
      form.card && "Cartão de presente: " + form.card,
      "Pode confirmar disponibilidade, prazo e valor final?",
    ]
      .filter(Boolean)
      .join("\n");
    track("order", id);
    track("contact", id);
    location.assign(link(q.phone, msg));
  } catch (err) {
    warn(err);
    await refresh().catch(warn);
  } finally {
    button.disabled = false;
  }
};
$("stock").insertAdjacentHTML("beforeend", options(states));
$("filters").onsubmit = (e) => e.preventDefault();
$("filters").oninput = () => {
  limit = 24;
  render();
};
$("more").onclick = () => {
  limit += 24;
  render();
};
function route() {
  if (!db) return;
  const [page, id] = location.hash.slice(1).split("/");
  navigate(page);
  if (page !== "produto" && $("detail").open) $("detail").close();
  $("shop").hidden = page === "cart";
  $("cart").hidden = page !== "cart";
  track(
    "view",
    page === "cart" ? "cart" : page === "produto" ? "produto" : "loja",
  );
  if (page === "cart") {
    basket();
    window.scrollTo(0, 0);
    return;
  }
  if (page === "categoria" || page === "catalogo") {
    category = page === "categoria" && group(id) ? id : "";
    if (category) track("category", id);
    else if (page === "categoria") history.replaceState(null, "", "#catalogo");
    limit = 24;
  }
  render();
  if (page === "produto") {
    const p = product(id);
    $("item").innerHTML = p ? card(p, true) : "Produto indisponível.";
    if (p) track("product", id);
    $("detail").showModal();
  } else if (!page || page==="inicio") window.scrollTo(0,0); else if(page)
    $(page === "setores" ? "setores" : "catalogo").scrollIntoView();
}
$("detail").onclose = () => {
  if (location.hash.startsWith("#produto/"))
    history.replaceState(
      null,
      "",
      favOnly ? "#favoritos" : category ? "#categoria/" + category : "#catalogo",
    );
};
async function refresh() {
  const next = await api("catalog");
  if (JSON.stringify(next) === JSON.stringify(db)) return;
  db = next;
  render();
  basket();
  if ($("detail").open) route();
}
window.onhashchange = route;
refresh()
  .then(() => {
    route();
    setInterval(() => {
      if (!document.hidden) refresh().catch(() => {});
    }, 60000);
    document.onvisibilitychange = () => {
      if (!document.hidden) refresh().catch(() => {});
    };
  })
  .catch(
    () =>
      ($("count").textContent =
        "Não foi possível carregar o catálogo. Recarregue a página."),
  );
