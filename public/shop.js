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
    (alt ? "<p>Precisa de ajuda?</p>" + a(alt, "Contato alternativo") : "")
  );
}
async function quickOrder(id) {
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
          "). Podemos combinar a entrega ou retirada?",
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
function render() {
  $("categories").innerHTML = [{ id: "", name: "Ver tudo" }, ...db.categories]
    .map(
      (c) =>
        '<a class="chip ' +
        (category === c.id ? "active" : "") +
        '" href="' +
        (c.id ? "#categoria/" + c.id : "#catalogo") +
        '">' +
        h(c.name) +
        "</a>",
    )
    .join("");
  const q = norm($("search").value.trim());
  const list = db.products.filter(
    (p) =>
      (!category || p.category === category) &&
      norm(p.name + " " + p.description + " " + group(p.category)).includes(
        q,
      ) &&
      price(p) >= Math.round($("min").value * 100) &&
      (!$("max").value || price(p) <= Math.round($("max").value * 100)) &&
      (!$("stock").value || p.status === $("stock").value) &&
      (!$("promo").checked || p.promo !== null) &&
      (!$("star").checked || p.featured),
  );
  $("count").textContent = list.length
    ? list.length + " produto(s)"
    : "Nenhum produto encontrado. Experimente outros filtros.";
  $("products").innerHTML = list
    .slice(0, limit)
    .map((p) => '<article class="product">' + card(p) + "</article>")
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
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("button,a");
  if (!t) return;
  const { contact, add, minus, remove } = t.dataset;
  if (t.dataset.quick) return quickOrder(t.dataset.quick);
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
    timer = setTimeout(() => ($("toast").textContent = ""), 2200);
  } else if (remove || --cart[id] <= 0) delete cart[id];
  try {
    localStorage.setItem(storage, JSON.stringify(cart));
  } catch {}
  basket();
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
      form.mode + (form.mode === "Entrega" ? " em " + form.address : ""),
      "Data: " + form.date.split("-").reverse().join("/"),
      form.notes && "Observações: " + form.notes,
      form.card && "Cartão: " + form.card,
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
    category = page === "categoria" ? id : "";
    if (category && group(category)) track("category", id);
    limit = 24;
  }
  render();
  if (page === "produto") {
    const p = product(id);
    $("item").innerHTML = p ? card(p, true) : "Produto indisponível.";
    if (p) track("product", id);
    $("detail").showModal();
  } else if (page)
    $(page === "setores" ? "setores" : "catalogo").scrollIntoView();
}
$("detail").onclose = () => {
  if (location.hash.startsWith("#produto/"))
    history.replaceState(
      null,
      "",
      category ? "#categoria/" + category : "#catalogo",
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
