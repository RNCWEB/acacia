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
const pages = {
  home: "Painel",
  products: "Produtos",
  categories: "Categorias",
  sectors: "Setores e contatos",
  service: "Atendimento",
  stats: "Estatísticas",
  settings: "Configurações",
  security: "Segurança",
};
const singular = {
  products: "produto",
  categories: "categoria",
  sectors: "setor",
};
let db, page, images, current;
const name = (table, id) => table === "sectors" && id === "routing-main"
  ? "Atendimento geral" : find(db[table], id)?.name || "Removido";
const fields = (form) => Object.fromEntries(new FormData(form));
const button = (label, key, id = "", style = "light") =>
  '<button type="button" class="btn ' +
  style +
  '" data-' +
  key +
  '="' +
  h(id) +
  '">' +
  label +
  "</button>";
const input = (label, key, value = "", attrs = "", type = "text") =>
  "<label>" +
  label +
  '<input type="' +
  type +
  '" name="' +
  key +
  '" value="' +
  h(value) +
  '" ' +
  attrs +
  "></label>";
const area = (label, key, value = "", max = 500) =>
  "<label>" +
  label +
  '<textarea name="' +
  key +
  '" maxlength="' +
  max +
  '">' +
  h(value) +
  "</textarea></label>";
const check = (label, key, value) =>
  input(label, key, 1, value ? "checked" : "", "checkbox");
const select = (label, key, list) =>
  "<label>" +
  label +
  '<select name="' +
  key +
  '" required>' +
  options(list) +
  "</select></label>";
const save = '<button class="btn">Salvar alterações</button>';
const metrics = (data) =>
  '<div class="metrics">' +
  Object.entries(data)
    .map(
      ([label, n]) =>
        "<div>" + h(label) + "<strong>" + h(n) + "</strong></div>",
    )
    .join("") +
  "</div>";
const paths = {
  home: '<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  products:
    '<rect x="4" y="7" width="16" height="14" rx="2"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
  categories:
    '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  sectors:
    '<path d="M20 11a8 8 0 0 1-12 7L4 20l1-5a8 8 0 1 1 15-4Z"/><path d="M9 8c0 3 3 6 6 6l1-2-2-1-1 1-2-2 1-1-1-2z"/>',
  service: '<path d="M4 12a8 8 0 0 1 16 0v5h-3v-6h3M4 11h3v6H4zM17 17v3h-5"/>',
  stats: '<path d="M4 20V4M4 20h16M8 16v-4m5 4V7m5 9V4"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="m10 3-1 3-3 1-3-1-1 4 3 2v2l-2 2 2 4 3-1 2 1 1 2 4-1 1-3 2-1 3 1 1-4-3-2V9l2-2-2-3-3 1-2-1-1-2z"/>',
  security:
    '<path d="m12 3 8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z"/><path d="m9 12 2 2 4-4"/>',
  order: '<path d="M4 5v14h16V5H4Zm5-2h6v4H9zM8 11h8m-8 4h6"/>',
};
const icon = (key) =>
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
  paths[key] +
  "</svg>";
const fmt = (n) => Number(n).toLocaleString("pt-BR");
const total = (counts, kind) =>
  counts.filter((x) => x.kind === kind).reduce((n, x) => n + x.n, 0);
const metric = (label, n, key) =>
  '<div><span class="metric-icon">' +
  icon(key) +
  '</span><span><span class="metric-label">' +
  h(label) +
  "</span><strong>" +
  h(n) +
  "</strong></span></div>";
let pendingProduct = null;
function openProduct(id) {
  pendingProduct = id || "";
  if (location.hash === "#products") show();
  else location.hash = "products";
}
function productRows(list, home = false) {
  const header =
    '<div class="product-row product-head" aria-hidden="true"><span>Produto</span><span>Categoria</span><span>Preço</span><span>Status</span><span>Ações</span></div>';
  return list.length
    ? '<div class="catalog-list">' +
        header +
        list
          .map((x) => {
            const image = x.images?.[0];
            const cover =
              image && /^[a-f0-9-]{36}$/.test(image)
                ? '<img alt="" loading="lazy" src="/img/' + h(image) + '">'
                : '<span class="product-placeholder" aria-hidden="true">' +
                  h(x.emoji || "💐") +
                  "</span>";
            return (
              '<div class="product-row row"><div class="product-name">' +
              cover +
              "<strong>" +
              h(x.name) +
              '</strong></div><span class="product-category"><span class="tag">' +
              h(name("categories", x.category)) +
              '</span></span><strong class="product-price">' +
              money(price(x)) +
              '</strong><span class="product-state tag ' +
              (!x.visible || x.status !== "Disponível" ? "off" : "") +
              '">' +
              h(x.visible ? x.status : "Oculto") +
              '</span><div class="actions">' +
              button("Editar", home ? "home-edit" : "edit", x.id) +
              button("Copiar link", home ? "home-share" : "share", x.id) +
              button("Excluir", home ? "home-delete" : "delete", x.id, "line") +
              "</div></div>"
            );
          })
          .join("") +
        "</div>"
    : '<p class="muted">Nenhum produto encontrado.</p>';
}
function weekly(visitsDaily, days) {
  const vals = days.map(
    (day) => visitsDaily.find((x) => x.day === day)?.n || 0,
  );
  const max = Math.max(4, Math.ceil(Math.max(...vals) / 4) * 4);
  const xx = (i) => 46 + i * 88,
    yy = (n) => 150 - (120 * n) / max;
  const points = vals.map((n, i) => xx(i) + "," + yy(n)).join(" ");
  const grid = Array.from({ length: 5 }, (_, i) => {
    const n = (max * i) / 4,
      y = yy(n);
    return (
      '<line class="chart-grid" x1="46" x2="574" y1="' +
      y +
      '" y2="' +
      y +
      '"/><text class="chart-axis" x="37" y="' +
      (y + 4) +
      '" text-anchor="end">' +
      h(fmt(n)) +
      "</text>"
    );
  }).join("");
  return (
    '<figure class="chart-figure"><svg viewBox="0 0 600 190" role="img" aria-label="' +
    h(
      days
        .map(
          (d, i) =>
            d.slice(8) + "/" + d.slice(5, 7) + ": " + fmt(vals[i]) + " visitas",
        )
        .join("; "),
    ) +
    '"><defs><linearGradient id="area-fill" x2="0" y2="1"><stop stop-color="#62db78" stop-opacity=".36"/><stop offset="1" stop-color="#62db78" stop-opacity="0"/></linearGradient></defs>' +
    grid +
    '<polygon points="46,150 ' +
    points +
    ' 574,150" fill="url(#area-fill)"/><polyline points="' +
    points +
    '" fill="none" stroke="#82ec8d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
    vals
      .map(
        (n, i) =>
          '<circle cx="' +
          xx(i) +
          '" cy="' +
          yy(n) +
          '" r="4" fill="#82ec8d"><title>' +
          fmt(n) +
          " visitas em " +
          h(days[i]) +
          '</title></circle><text class="chart-axis" x="' +
          xx(i) +
          '" y="178" text-anchor="middle">' +
          h(days[i].slice(8) + "/" + days[i].slice(5, 7)) +
          "</text>",
      )
      .join("") +
    '</svg><figcaption class="muted">Sessões com acesso à loja nos últimos 7 dias.</figcaption></figure>'
  );
}
function origins(counts) {
  const list = counts.filter((x) => x.kind === "source");
  const sum = list.reduce((n, x) => n + x.n, 0);
  const colors = {
    Instagram: "#ed6da4",
    Google: "#5994f3",
    Direto: "#72df8c",
    WhatsApp: "#49bba4",
    Anuncio: "#f1c56a",
    Outro: "#afbab5",
  };
  const color = (x) => colors[x.item] || "#a499ef";
  let offset = 0;
  const arcs = list
    .map((x) => {
      const pct = (100 * x.n) / sum,
        start = offset;
      offset += pct;
      return (
        '<circle cx="80" cy="80" r="61" pathLength="100" fill="none" stroke="' +
        color(x) +
        '" stroke-width="20" stroke-dasharray="' +
        pct +
        " " +
        (100 - pct) +
        '" stroke-dashoffset="' +
        -start +
        '" transform="rotate(-90 80 80)"/>'
      );
    })
    .join("");
  return (
    '<div class="origin-layout"><svg viewBox="0 0 160 160" role="img" aria-label="' +
    fmt(sum) +
    ' origens registradas"><circle cx="80" cy="80" r="61" fill="none" stroke="#293b31" stroke-width="20"/>' +
    arcs +
    '<text x="80" y="77" text-anchor="middle" fill="#f3faf4" font-size="23" font-weight="700">' +
    fmt(sum) +
    '</text><text x="80" y="98" text-anchor="middle" fill="#b0beb6" font-size="12">origens</text></svg><ul class="origin-legend">' +
    (list
      .map(
        (x) =>
          '<li><svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="' +
          color(x) +
          '"/></svg>' +
          h(
            {
              Anuncio: "Anúncio",
              Direto: "Direto / não identificado",
              Outro: "Outros",
            }[x.item] || x.item,
          ) +
          "<b>" +
          Math.round((100 * x.n) / sum) +
          "%</b></li>",
      )
      .join("") ||
      '<li class="muted">Sem origens registradas no período.</li>') +
    "</ul></div>"
  );
}
let overviewPending;
const visitTotal = (visitsDaily) =>
  visitsDaily.reduce((sum, day) => sum + day.n, 0);
async function dashboard() {
  const target = $("overview-stats");
  if (!db || !target || overviewPending === target) return;
  overviewPending = target;
  const days = Array.from({ length: 7 }, (_, i) => today(6 - i));
  try {
    const { counts, daily, visitsDaily } = await api(
      "stats?from=" + days[0] + "&to=" + days[6],
    );
    if (!target.isConnected) return;
    const orders =
      daily.find((x) => x.day === days[6] && x.kind === "order")?.n || 0;
    const html =
      '<div class="metrics">' +
      metric("Produtos", fmt(db.products.length), "products") +
      metric("Pedidos iniciados hoje", fmt(orders), "order") +
      metric("Visitas (7 dias)", fmt(visitTotal(visitsDaily)), "stats") +
      metric(
        "Cliques WhatsApp (7 dias)",
        fmt(total(counts, "contact")),
        "sectors",
      ) +
      '</div><div class="dashboard-charts"><article class="panel"><h2>Visitas da semana</h2>' +
      weekly(visitsDaily, days) +
      '</article><article class="panel"><h2>Acessos por origem</h2>' +
      origins(counts) +
      '<p class="muted">Origens registradas nos últimos 7 dias.</p></article></div><p class="muted">Visitas contam sessões de navegação, não cada página aberta. Atualização automática a cada 30 segundos. Pedidos iniciados e cliques não confirmam vendas.</p>';
    if (target.dataset.rendered !== html) {
      target.innerHTML = html;
      target.dataset.rendered = html;
    }
  } catch (e) {
    if (!target.isConnected) return;
    if (e.status === 401) return denied(e);
    delete target.dataset.rendered;
    target.textContent =
      "Não foi possível consultar as estatísticas. Tentaremos novamente em 30 segundos.";
  } finally {
    if (overviewPending === target) overviewPending = null;
  }
}
function denied(e) {
  if (e.status === 401) {
    $("editor").close();
    $("login").hidden = false;
    $("app").hidden = true;
    db = null;
    $("auth").reset();
    $("body").replaceChildren();
    return;
  }
  warn(e);
}
async function load() {
  db = await api("admin");
  $("login").hidden = true;
  $("app").hidden = false;
  show();
}
$("auth").onsubmit = async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector("button");
  btn.disabled = true;
  try {
    await api("login", fields(e.target));
    e.target.reset();
    $("error").textContent = "";
    await load();
  } catch (err) {
    $("error").textContent = err.message;
  } finally {
    btn.disabled = false;
  }
};
$("logout").onclick = async () => {
  try {
    await api("logout", {});
    location.replace("/admin");
  } catch (e) {
    denied(e);
  }
};
function show() {
  if (!db) return;
  $("editor").close();
  page = Object.hasOwn(pages, location.hash.slice(1))
    ? location.hash.slice(1)
    : "home";
  $("nav").innerHTML = Object.entries(pages)
    .map(
      ([key, label]) =>
        '<a class="' +
        (page === key ? 'current" aria-current="page' : "") +
        '" href="#' +
        key +
        '">' +
        icon(key) +
        label +
        "</a>",
    )
    .join("");
  $("title").textContent = page === "home" ? "Olá, Cleide" : pages[page];
  $("subtitle").textContent =
    page === "home"
      ? "Bem-vinda ao seu painel administrativo."
      : {
          products: "Cadastre e organize os produtos da sua loja.",
          categories: "Organize o catálogo por categorias.",
          sectors: "Gerencie os responsáveis. Use o mesmo nome da categoria no setor para encaminhar todos os seus produtos automaticamente.",
          service: "Configure um contato alternativo.",
          stats: "Acompanhe a atividade real da sua loja.",
          settings: "Personalize a mensagem de saudação.",
          security: "Proteja o acesso ao painel.",
        }[page];
  const box = $("body");
  box.oninput = null;
  if (page === "home") {
    const missing = db.sectors.filter((x) => !x.phone || !x.active);
    box.innerHTML =
      '<div id="overview-stats" aria-live="polite"><div class="metrics">' +
      metric("Produtos", fmt(db.products.length), "products") +
      metric("Pedidos iniciados hoje", "…", "order") +
      metric("Visitas (7 dias)", "…", "stats") +
      metric("Cliques WhatsApp (7 dias)", "…", "sectors") +
      "</div></div>" +
      '<section class="panel"><div class="panel-head"><h2>Produtos do catálogo</h2><div class="actions"><a href="#products" class="btn light">Ver todos</a>' +
      button("+ Novo produto", "home-new", "", "primary") +
      "</div></div>" +
      productRows(db.products.slice(0, 4), true) +
      "</section>" +
      '<section class="panel"><div class="panel-head"><h2>Atendimento</h2><a class="btn light" href="#sectors">Conferir contatos</a></div><p>' +
      (missing.length
        ? "Sem atendimento direto · " + missing.map((x) => h(x.name)).join(", ")
        : "Todos os setores têm contato cadastrado.") +
      '</p><p class="muted">' +
      fmt(db.products.filter((p) => p.visible).length) +
      " produtos visíveis · " +
      fmt(db.products.filter((p) => p.status === "Esgotado").length) +
      " esgotados · " +
      fmt(db.sectors.filter((s) => s.active).length) +
      " setores ativos</p></section>";
    dashboard();
  } else if (singular[page]) {
    box.innerHTML =
      '<section class="panel">' +
      button("Cadastrar " + singular[page], "new", "", "primary") +
      (page === "products"
        ? '<div class="filters"><label>Pesquisar<input type="search" id="query"></label><label>Categoria<select id="cat"><option value="">Todas</option>' +
          options(db.categories) +
          '</select></label><label>Situação<select id="state"><option value="">Todas</option>' +
          options([...states, "Oculto", "Destaque", "Promoção"]) +
          "</select></label></div>"
        : "") +
      '<div id="rows"></div></section>';
    box.oninput = rows;
    rows();
    if (page === "products" && pendingProduct !== null) {
      const id = pendingProduct;
      pendingProduct = null;
      if (!id) edit();
      else {
        const p = find(db.products, id);
        if (p) edit(p);
      }
    }
  } else if (page === "stats") {
    box.innerHTML =
      '<form id="range" class="filters"><label>Período<select name="period"><option value="1">Hoje</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="">Personalizado</option></select></label>' +
      input("Início", "from", today(), "required", "date") +
      input("Fim", "to", today(), "required", "date") +
      '<button class="btn">Aplicar</button></form><div id="results"></div>';
    const f = $("range");
    f.onchange = (e) => {
      if (e.target === f.period && f.period.value) {
        f.from.value = today(f.period.value - 1);
        f.to.value = today();
        stats();
      } else f.period.value = "";
    };
    f.onsubmit = (e) => {
      e.preventDefault();
      stats();
    };
    stats();
  } else if (page === "security") {
    box.innerHTML =
      '<form id="password" class="panel"><h2>Alterar senha</h2><p>Use 12 a 128 caracteres com pelo menos duas maiúsculas, duas minúsculas, dois números e dois símbolos. Todas as sessões serão encerradas.</p>' +
      input(
        "Senha atual",
        "password",
        "",
        'required autocomplete="current-password"',
        "password",
      ) +
      input(
        "Nova senha",
        "next",
        "",
        'required minlength="12" maxlength="128" autocomplete="new-password"',
        "password",
      ) +
      save +
      "</form>";
    $("password").onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api("password", fields(e.target));
        location.replace("/admin");
      } catch (err) {
        warn(err);
      }
    };
  } else {
    const service = page === "service";
    box.innerHTML =
      '<form id="config" class="panel">' +
      (service
        ? "<h2>WhatsApp principal da loja</h2><p>Recebe pedidos de categorias sem setor ativo com o mesmo nome e funciona como contato alternativo geral. O site não monitora respostas.</p>" +
          input(
            "WhatsApp com DDD, sem +55",
            "alternative",
            db.settings.alternative,
            "",
            "tel",
          )
        : "<h2>Saudação do WhatsApp Business</h2><p>Texto para copiar após autorização da proprietária. O site não altera o WhatsApp.</p>" +
          area("Mensagem", "greeting", db.settings.greeting, 700) +
          button("Copiar mensagem", "copy") +
          "<p>Armazenamento de novas fotos · " +
          db.storage +
          "</p>") +
      save +
      "</form>";
    $("config").onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api("settings", { ...db.settings, ...fields(e.target) });
        await load();
        warn("Alterações salvas.");
      } catch (err) {
        denied(err);
      }
    };
  }
}
function rows() {
  if (!$("rows")) return;
  const list = db[page].filter((x) => {
    if (page !== "products") return true;
    const st = $("state").value;
    return (
      norm(
        x.name + " " + x.description + " " + name("sectors", x.sector),
      ).includes(norm($("query").value)) &&
      (!$("cat").value || x.category === $("cat").value) &&
      (!st ||
        x.status === st ||
        (st === "Oculto" && !x.visible) ||
        (st === "Destaque" && x.featured) ||
        (st === "Promoção" && x.promo !== null))
    );
  });
  if (page === "products") {
    $("rows").innerHTML = productRows(list);
    return;
  }
  $("rows").innerHTML =
    list
      .map(
        (x, i) =>
          '<div class="headrow row"><div><strong>' +
          h(x.name) +
          '</strong><div class="muted">' +
          (page === "products"
            ? h(name("categories", x.category)) +
              " · " +
              money(price(x)) +
              " · " +
              x.status +
              (x.visible ? "" : " · Oculto")
            : page === "sectors"
              ? h(x.active ? x.phone || "Sem WhatsApp" : "Inativo")
              : "") +
          '</div></div><div class="actions">' +
          (page === "sectors" ? "" : button("Copiar link", "share", x.id)) +
          (page === "products"
            ? ""
            : (i ? button("↑ Subir", "up", x.id) : "") +
              (i < list.length - 1 ? button("↓ Descer", "down", x.id) : "")) +
          (page === "sectors" && x.id === "routing-main"
            ? '<a class="btn light" href="#service">Configurar atendimento</a>'
            : button("Editar", "edit", x.id) +
              button("Excluir", "delete", x.id, "line")) +
          "</div></div>",
      )
      .join("") || "<p>Nenhum registro encontrado.</p>";
}
function gallery() {
  $("gallery").innerHTML = images
    .map(
      (id, i) =>
        '<div><img class="thumb" alt="Foto ' +
        (i + 1) +
        '" src="/img/' +
        id +
        '">' +
        button("Remover", "remove", i) +
        "</div>",
    )
    .join("");
}
function edit(x) {
  current = x || {};
  const p = current;
  let extra = "";
  if (page === "products") {
    if (!db.categories.length || !db.sectors.length)
      return warn("Cadastre uma categoria e um setor primeiro.");
    images = [...(p.images || [])];
    extra =
      area("Descrição", "description", p.description) +
      input(
        "Preço (R$)",
        "price",
        p.id ? p.price / 100 : "",
        'min="0" step=".01" required',
        "number",
      ) +
      input(
        "Promoção (R$)",
        "promo",
        p.promo == null ? "" : p.promo / 100,
        'min="0" step=".01"',
        "number",
      ) +
      select("Categoria", "category", db.categories) +
      select("Setor vinculado ao produto", "sector", db.sectors) +
      "<p>O setor ativo com o mesmo nome da categoria tem prioridade. Sem ele, o WhatsApp principal recebe o pedido.</p>" +
      select("Disponibilidade", "status", states) +
      input("Ícone sem foto", "emoji", p.emoji || "💐", 'maxlength="12"') +
      check("Visível", "visible", p.visible ?? true) +
      check("Destaque", "featured", p.featured) +
      '<label>Até 6 fotos · JPEG, PNG ou WebP<input type="file" accept="image/jpeg,image/png,image/webp" multiple id="files"></label><div id="gallery"></div>';
  }
  if (page === "sectors")
    extra =
      area("Descrição", "description", p.description) +
      input("WhatsApp · DDD e número, sem +55", "phone", p.phone, "", "tel") +
      input("Responsável", "owner", p.owner) +
      input("Horários", "hours", p.hours) +
      area("Mensagem de atendimento", "message", p.message, 400) +
      input(
        "Alternativo · DDD e número",
        "alternative",
        p.alternative,
        "",
        "tel",
      ) +
      check("Ativo", "active", p.active ?? true);
  const f = $("edit");
  f.innerHTML =
    "<h2>" +
    (x ? "Editar " : "Cadastrar ") +
    singular[page] +
    '</h2><div class="formgrid">' +
    input("Nome", "name", p.name, 'required maxlength="90"') +
    extra +
    '</div><div class="actions">' +
    save +
    button("Cancelar", "cancel") +
    "</div>";
  if (page === "products") {
    gallery();
    if (x)
      for (const k of ["category", "sector", "status"])
        f.elements[k].value = x[k];
  }
  $("editor").showModal();
}
async function photo(file) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 12000000
  )
    throw Error("Use JPEG, PNG ou WebP de até 12 MB.");
  const bitmap = await new Promise((resolve, reject) => {
    if (typeof createImageBitmap === "function") {
      createImageBitmap(file).then(resolve, reject);
    } else {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(Error("Não foi possível abrir a foto."));
      };
      img.src = url;
    }
  });
  const c = document.createElement("canvas"),
    factor = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
  c.width = Math.max(1, Math.round(bitmap.width * factor));
  c.height = Math.max(1, Math.round(bitmap.height * factor));
  c.getContext("2d", { alpha: false }).drawImage(
    bitmap,
    0,
    0,
    c.width,
    c.height,
  );
  bitmap.close?.();
  // Safari may silently export PNG when WebP is requested.
  for (const format of ["image/jpeg", "image/webp"]) {
    for (const quality of [0.84, 0.65, 0.45, 0.3]) {
      const blob = await new Promise((resolve) =>
        c.toBlob(resolve, format, quality),
      );
      if (blob?.type === format && blob.size <= 500000)
        return (await api("upload", blob)).id;
      if (blob?.type !== format) break;
    }
  }
  throw Error(
    "Não foi possível reduzir a foto para 500 KB. Escolha uma imagem menor.",
  );
}
$("edit").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target,
    btn = f.querySelector("button:not([type])"),
    data = { ...fields(f), table: page, id: current.id };
  btn.disabled = true;
  try {
    if (page === "products") {
      const files = Array.from($("files").files);
      if (files.length + images.length > 6)
        throw Error("Limite de seis fotos.");
      data.price = Math.round(data.price * 100);
      data.promo = data.promo === "" ? null : Math.round(data.promo * 100);
      data.images = [...images];
      for (const file of files) data.images.push(await photo(file));
    }
    await api("save", data);
    $("editor").close();
    await load();
  } catch (err) {
    denied(err);
  } finally {
    btn.disabled = false;
  }
};
document.addEventListener("click", async (e) => {
  const d = e.target.closest("button")?.dataset || e.target.dataset;
  if (!d) return;
  try {
    if ("homeNew" in d) openProduct();
    if (d.homeEdit) openProduct(d.homeEdit);
    if (d.homeShare) {
      await navigator.clipboard.writeText(
        location.origin + "/#produto/" + d.homeShare,
      );
      warn("Link copiado.");
    }
    if (
      d.homeDelete &&
      confirm("Excluir " + name("products", d.homeDelete) + "?")
    ) {
      await api("delete", { table: "products", id: d.homeDelete });
      await load();
    }
    if ("new" in d) edit();
    if (d.edit) edit(find(db[page], d.edit));
    if ("cancel" in d) $("editor").close();
    if (d.share) {
      await navigator.clipboard.writeText(
        location.origin +
          "/#" +
          (page === "categories" ? "categoria" : "produto") +
          "/" +
          d.share,
      );
      warn("Link copiado.");
    }
    if ("copy" in d) {
      await navigator.clipboard.writeText($("config").greeting.value);
      warn("Mensagem copiada.");
    }
    if (d.remove) {
      images.splice(+d.remove, 1);
      gallery();
    }
    if (d.delete) {
      const isSector = page === "sectors";
      const linked = isSector ? db.products.filter(p => p.sector === d.delete).length : 0;
      const message = "Excluir " + name(page, d.delete) + "?" +
        (isSector ? "\n\nNenhum produto será excluído. " +
          (linked ? linked + " produto(s) serão transferidos para o responsável da categoria ou para o atendimento principal. " : "") +
          "Categorias, fotos, preços e demais dados serão preservados." : "");
      if (confirm(message)) {
        const result = await api("delete", { table: page, id: d.delete });
        await load();
        if (isSector) warn("Setor excluído. " + (result.reassigned || 0) + " produto(s) transferidos; nenhum produto excluído.");
      }
    }
    if (d.up || d.down) {
      await api("sort", {
        table: page,
        id: d.up || d.down,
        dir: d.up ? -1 : 1,
      });
      await load();
    }
  } catch (err) {
    denied(err);
  }
});
let statsRequest = 0;
async function stats() {
  const f = $("range"),
    target = $("results"),
    request = ++statsRequest;
  target.innerHTML =
    '<p class="muted" role="status">Consultando estatísticas…</p>';
  try {
    const { counts, sessions, contacts, visitsDaily } = await api(
      "stats?from=" + f.from.value + "&to=" + f.to.value,
    );
    if (!target.isConnected || request !== statsRequest) return;
    const total = (kind) =>
      counts.filter((x) => x.kind === kind).reduce((n, x) => n + x.n, 0);
    const chart = (label, kind, table) => {
      const list = counts.filter((x) => x.kind === kind).slice(0, 10);
      return (
        '<article class="panel"><h2>' +
        label +
        "</h2>" +
        (list
          .map(
            (x) =>
              "<div>" +
              h(table ? name(table, x.item) : x.item) +
              " · " +
              x.n +
              '</div><progress aria-label="' +
              h(label) +
              '" value="' +
              x.n +
              '" max="' +
              list[0].n +
              '"></progress>',
          )
          .join("") || "Sem eventos") +
        "</article>"
      );
    };
    target.innerHTML =
      metrics({
        Visitas: visitTotal(visitsDaily),
        Visualizações: total("view"),
        "Sessões registradas": sessions,
        "Cliques em produtos": total("product"),
        Adições: total("add"),
        WhatsApp: total("contact"),
        "Pedidos iniciados": total("order"),
        "Sessões com clique": sessions
          ? ((100 * contacts) / sessions).toFixed(1) + "%"
          : "—",
      }) +
      '<p>Visitas contam sessões com acesso à loja; visualizações incluem as páginas abertas. Cliques e pedidos iniciados não confirmam vendas. Horário de Brasília.</p><div class="stats">' +
      chart("Atendimento por setor", "contact", "sectors") +
      chart("Produtos mais abertos", "product", "products") +
      chart("Categorias mais acessadas", "category", "categories") +
      chart("Origem das sessões", "source") +
      "</div>";
  } catch (err) {
    if (!target.isConnected || request !== statsRequest) return;
    target.textContent = "Não foi possível consultar este período.";
    denied(err);
  }
}
window.onhashchange = show;
setInterval(() => {
  if (!document.hidden && page === "home") dashboard();
}, 30000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && page === "home") dashboard();
});
load().catch(denied);
