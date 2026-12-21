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
  home: "Visão geral",
  products: "Produtos",
  categories: "Categorias",
  sectors: "Setores",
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
const name = (table, id) => find(db[table], id)?.name || "Removido";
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
        (page === key ? "current" : "") +
        '" href="#' +
        key +
        '">' +
        label +
        "</a>",
    )
    .join("");
  $("title").textContent = pages[page];
  const box = $("body");
  if (page === "home") {
    const missing = db.sectors.filter((x) => !x.phone || !x.active);
    box.innerHTML =
      metrics({
        Produtos: db.products.length,
        Visíveis: db.products.filter((p) => p.visible).length,
        Esgotados: db.products.filter((p) => p.status === "Esgotado").length,
        "Setores ativos": db.sectors.filter((s) => s.active).length,
      }) +
      '<section class="panel"><h2>Atendimento</h2><p>' +
      (missing.length
        ? "Sem atendimento direto · " + missing.map((x) => h(x.name)).join(", ")
        : "Todos os setores têm contato cadastrado.") +
      '</p><a class="btn light" href="#sectors">Conferir contatos</a></section><div class="actions"><a href="#products" class="btn">Gerir produtos</a><a href="#stats" class="btn light">Consultar estatísticas</a></div>';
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
        ? "<h2>Contato alternativo geral</h2><p>Usado quando o setor não tem alternativa própria. O visitante escolhe se quer procurar ajuda. O site não monitora respostas.</p>" +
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
          button("Editar", "edit", x.id) +
          button("Excluir", "delete", x.id, "line") +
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
      select("Setor responsável", "sector", db.sectors) +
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
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(Error("Não foi possível abrir a foto.")); };
      img.src = url;
    }
  });
  const c = document.createElement("canvas"),
    factor = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
  c.width = Math.max(1, Math.round(bitmap.width * factor));
  c.height = Math.max(1, Math.round(bitmap.height * factor));
  c.getContext("2d", { alpha: false }).drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close?.();
  // Safari may silently export PNG when WebP is requested.
  for (const format of ["image/webp", "image/jpeg"]) {
    for (const quality of [0.84, 0.65, 0.45, 0.3]) {
      const blob = await new Promise((resolve) => c.toBlob(resolve, format, quality));
      if (blob?.type === format && blob.size <= 500000)
        return (await api("upload", blob)).id;
      if (blob?.type !== format) break;
    }
  }
  throw Error("Não foi possível reduzir a foto para 500 KB. Escolha uma imagem menor.");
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
  const d = e.target.dataset;
  try {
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
    if (d.delete && confirm("Excluir " + name(page, d.delete) + "?")) {
      await api("delete", { table: page, id: d.delete });
      await load();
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
async function stats() {
  const f = $("range"),
    target = $("results");
  try {
    const { counts, sessions, contacts } = await api(
      "stats?from=" + f.from.value + "&to=" + f.to.value,
    );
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
        Visualizações: total("view"),
        Sessões: sessions,
        "Cliques em produtos": total("product"),
        Adições: total("add"),
        WhatsApp: total("contact"),
        "Pedidos iniciados": total("order"),
        "Sessões com clique": sessions
          ? ((100 * contacts) / sessions).toFixed(1) + "%"
          : "—",
      }) +
      '<p>Cliques e pedidos iniciados não confirmam vendas. Horário de Brasília.</p><div class="stats">' +
      chart("Atendimento por setor", "contact", "sectors") +
      chart("Produtos mais abertos", "product", "products") +
      chart("Categorias mais acessadas", "category", "categories") +
      chart("Origem das sessões", "source") +
      "</div>";
  } catch (err) {
    denied(err);
  }
}
window.onhashchange = show;
load().catch(denied);
