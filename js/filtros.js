/* filtros.js — comparação entre dois períodos (ou 2025 × 2026), gráfico e tabelas dinâmicas.
   Cada linha recebe um "slot" (1 ou 2) e uma data de referência r.ref, que alinha os dois lados dia a dia. */
(function () {
  const { $, $$, fmtBRL, fmtNum, norm } = window.Utils;
  const D = window.DADOS, S = window.State;
  const TB = {
    tblSub: { dim: "subgrupo", sub: "produto", sort: { k: null, dir: 1 } },
    tbl:    { dim: "dia",      sub: "produto", sort: { k: null, dir: 1 } }
  };
  Object.assign(S, { metrica: "valor", modo: "periodo", nomes: ["1", "2"], congelada: null });

  const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  const SEM = ["dom","seg","ter","qua","qui","sex","sáb"];
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dm = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  const pd = (v) => { if (!v) return null; const [a, b, c] = v.split("-"); return new Date(+a, +b - 1, +c); };
  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const dmy = (d) => `${dm(d)}/${d.getFullYear()}`;
  const fmtDiaY = (d) => `${dmy(d)} (${SEM[d.getDay()]})`;
  const fmtDia = (d) => `${dm(d)} (${SEM[d.getDay()]})`;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pc = (v) => (v > 0 ? "+" : "") + v.toFixed(1).replace(".", ",") + "%";
  const pf = (v) => v == null ? "—" : v.toFixed(2).replace(".", ",") + "%";

  S.sel = { categoria: new Set(), grupo: new Set(), subgrupo: new Set() };
  const ROTULO = { categoria: "Todas", grupo: "Todos", subgrupo: "Todos" };
  const PADRAO = ["BUQUE", "FLORES", "PLANTAS", "ROSAS"];   // marcados por padrão
  let off = 0, todas = [], lim = null, atual = [], total = null;
  const charts = {}, abertos = new Set();

  const DIMS = {
    dia:       { nome: "Dia", k: r => ymd(r.ref),
                 l: r => S.modo === "periodo" ? fmtDiaY(add(r.ref, -off)) + " × " + fmtDiaY(r.ref) : fmtDia(r.ref) },
    mes:       { nome: "Mês", k: r => pad(r.ref.getMonth()), l: r => MESES[r.ref.getMonth()] },
    categoria: { nome: "Categoria", k: r => r.categoria, l: r => r.categoria },
    grupo:     { nome: "Grupo", k: r => r.grupo, l: r => r.grupo },
    subgrupo:  { nome: "Subgrupo", k: r => r.subgrupo, l: r => r.subgrupo },
    produto:   { nome: "Produto", k: r => r.pkey, l: r => r.plabel }
  };

  /* ---------- agregação ---------- */
  const novo = (k, label) => ({ k, label, q1: 0, v1: 0, q2: 0, v2: 0, qa1: 0, va1: 0, qa2: 0, va2: 0, vc1: 0, ct1: 0, vc2: 0, ct2: 0, vcb1: 0, cb1: 0, vcb2: 0, cb2: 0, rows: [] });
  function somar(o, r) {
    const p = r.origem === "avaria" ? "a" : "";
    o["q" + p + r.slot] += r.quantidade; o["v" + p + r.slot] += r.valor;
    // lucratividade vem da planilha (só nas vendas que têm esse dado); ct = custo implícito = venda − lucro
    if (!p && r.lucro != null) { o["vc" + r.slot] += r.valor; o["ct" + r.slot] += r.valor - r.lucro; }
    // Mark Down (%) = 1 - Custo Bruto / Venda Valor
    if (!p && r.custoBruto != null) { o["vcb" + r.slot] += r.valor; o["cb" + r.slot] += r.custoBruto; }
  }
  function met(o) {
    o.dv = o.v2 - o.v1;
    o.dp = o.v1 > 0 ? (o.dv / o.v1) * 100 : null;
    o.pa1 = o.v1 > 0 ? (o.va1 / o.v1) * 100 : null;
    o.pa2 = o.v2 > 0 ? (o.va2 / o.v2) * 100 : null;
    o.l1 = o.vc1 - o.ct1; o.l2 = o.vc2 - o.ct2;
    o.m1 = o.vcb1 > 0 ? (1 - o.cb1 / o.vcb1) * 100 : null;
    o.m2 = o.vcb2 > 0 ? (1 - o.cb2 / o.vcb2) * 100 : null;
    return o;
  }
  function agrupar(rows, dim) {
    const m = new Map(), d = DIMS[dim];
    for (const r of rows) {
      const k = d.k(r);
      let o = m.get(k);
      if (!o) { o = novo(k, d.l(r)); m.set(k, o); }
      somar(o, r); o.rows.push(r);
    }
    return [...m.values()].map(met);
  }
  const totais = (rows) => { const t = novo("", "Total"); rows.forEach(r => somar(t, r)); return met(t); };

  /* ---------- períodos e alinhamento ---------- */
  function prepararRef() {
    const A = [pd($("#fPaIni").value), pd($("#fPaFim").value)];
    const B = [pd($("#fPbIni").value), pd($("#fPbFim").value)];
    const dentro = (d, p) => p[0] && p[1] && d >= p[0] && d <= p[1];
    if (S.modo === "periodo") {
      off = A[0] && B[0] ? Math.round((B[0] - A[0]) / 864e5) : 0;
      S.nomes = [A[0] && A[1] ? `${dmy(A[0])} a ${dmy(A[1])}` : "P1", B[0] && B[1] ? `${dmy(B[0])} a ${dmy(B[1])}` : "P2"];
    } else S.nomes = ["2025", "2026"];

    todas.forEach(r => {
      r.slot = null; r.ref = null;
      const d = r.data;
      if (S.modo === "periodo") {
        if (dentro(d, A)) { r.slot = "1"; r.ref = add(d, off); }
        else if (dentro(d, B)) { r.slot = "2"; r.ref = d; }
      } else {
        r.slot = r.ano === 2025 ? "1" : "2";
        r.ref = r.ano !== 2025 ? d : S.alinha === "semana" ? add(d, 364) : new Date(2026, d.getMonth(), d.getDate());
      }
    });
  }

  /* ---------- filtros ---------- */
  function fill(sel, lista, cur, rotulo) {
    const el = $(sel);
    el.innerHTML = `<option value="todos">${rotulo}</option>` + lista.map(v => `<option>${esc(v)}</option>`).join("");
    el.value = lista.includes(cur) ? cur : "todos";
    return el.value;
  }
  function renderMs(k, lista) {
    const set = S.sel[k], box = $(`[data-ms="${k}"]`), ul = box.querySelector(".ms-list");
    [...set].forEach(v => { if (!lista.includes(v)) set.delete(v); });
    const top = ul.scrollTop;
    box.querySelector("summary").textContent = !set.size ? ROTULO[k] : set.size <= 2 ? [...set].join(", ") : set.size + " selecionados";
    ul.innerHTML = lista.map(v => `<label><input type="checkbox" value="${esc(v)}"${set.has(v) ? " checked" : ""}> ${esc(v)}</label>`).join("");
    ul.scrollTop = top;
  }
  const uniq = (rows, c) => [...new Set(rows.map(r => r[c]))].sort();

  function lerFiltros() {
    S.modo = $("#fModo").value; S.alinha = $("#fAlinha").value; S.comum = $("#fComum").checked;
    S.metrica = $("#metrica").value; S.busca = norm($("#fBusca").value);
    $$(".f-per").forEach(e => e.classList.toggle("hidden", S.modo !== "periodo"));
    $$(".f-ano").forEach(e => e.classList.toggle("hidden", S.modo !== "ano"));
    renderMs("categoria", uniq(todas, "categoria"));
    const a = todas.filter(r => !S.sel.categoria.size || S.sel.categoria.has(r.categoria));
    renderMs("grupo", uniq(a, "grupo"));
    const b = a.filter(r => !S.sel.grupo.size || S.sel.grupo.has(r.grupo));
    renderMs("subgrupo", uniq(b, "subgrupo"));
  }

  function passa(r) {
    if (!r.slot) return false;
    if (S.modo === "ano" && S.comum && lim && (r.ref < lim[0] || r.ref > lim[1])) return false;
    const ok = (k, v) => !S.sel[k].size || S.sel[k].has(v);
    if (!ok("categoria", r.categoria) || !ok("grupo", r.grupo) || !ok("subgrupo", r.subgrupo)) return false;
    return !S.busca || norm(r.plabel).includes(S.busca);
  }

  function aplicar() {
    lerFiltros(); prepararRef();
    atual = todas.filter(passa);
    total = totais(atual);
    kpis(total); grafico(atual);
    Object.keys(TB).forEach(id => renderTb(id));
    const dias = new Set(atual.map(r => ymd(r.ref))).size;
    const vt = total.v1 + total.v2, sem = vt - total.vc1 - total.vc2;
    $("#periodo").textContent = S.modo === "periodo"
      ? `Comparando ${S.nomes[0]} com ${S.nomes[1]}, dia 1 × dia 1 (${dias} dias). Avaria pelo custo líquido (Tot Perda Liquido).`
      : `Comparando 2025 com 2026 (${dias} dias). Avaria 2025 pela coluna TOTAL; avaria 2026 pelo Tot Perda Liquido.`;
    if (sem > vt * 0.0005) $("#periodo").textContent += ` Lucratividade Valor vem da planilha (Lucratividade Valor / LUCRO_VALOR); ${(sem / vt * 100).toFixed(1).replace(".", ",")}% da venda está sem lucratividade informada e fica fora desse cálculo.`;
  }

  /* ---------- KPIs: um card por medida, período 1 em cima, período 2 embaixo ---------- */
  const txtD = (d, pp) => `${d > 0 ? "▲" : "▼"} ${Math.abs(d).toFixed(pp ? 2 : 1).replace(".", ",")}${pp ? " p.p." : "%"}`;

  // devolve o html dos cards e a variação (período 2 × período 1) de cada um.
  // ref = variações da consulta congelada (ou null): aparece como linha extra de comparação
  function cardsHtml(t, nomes, ref) {
    const [n1, n2] = nomes, diffs = [];
    const card = (cls, titulo, a, b, fmt, ruim, pp) => {
      let msg = "sem base no período 1", cor = "", dd = null;
      if (a != null && b != null && (pp || a > 0)) {
        const d = pp ? b - a : ((b - a) / a) * 100;
        if (Math.abs(d) < 0.005) { msg = "igual ao período 1"; dd = 0; }
        else {
          dd = d;
          msg = `${txtD(d, pp)} ${d > 0 ? "a mais" : "a menos"} que o período 1`;
          cor = (d > 0) === ruim ? "var-neg" : "var-pos";
        }
      }
      const i = diffs.push(dd) - 1;
      let cmp = "";
      if (ref && ref[i] != null && dd != null) {
        const x = ref[i];
        cmp = `<small class="cmp">Consulta A: <b>${Math.abs(x) < 0.005 ? "igual" : txtD(x, pp)}</b></small>`;
      }
      return `<div class="kpi ${cls}"><h3>${titulo}</h3>
        <div class="kp p1"><span>${esc(n1)}</span><b>${fmt(a)}</b></div>
        <div class="kp p2"><span>${esc(n2)}</span><b>${fmt(b)}</b></div>
        <small class="dif ${cor}">${msg}</small>${cmp}</div>`;
    };
    const un = (v) => fmtNum(v) + " un";
    const html = [
      card("kpi-green", "Venda em R$", t.v1, t.v2, fmtBRL, false),
      card("kpi-green", "Venda em quantidade", t.q1, t.q2, un, false),
      card("kpi-red", "Avaria em R$", t.va1, t.va2, fmtBRL, true),
      card("kpi-red", "Avaria em quantidade", t.qa1, t.qa2, un, true),
      card("kpi-orange", "Avaria sobre a venda", t.pa1, t.pa2, pf, true, true),
      card("kpi-purple", "Lucratividade Valor", t.l1, t.l2, fmtBRL, false),
      card("kpi-purple", "Mark Down (%)", t.m1, t.m2, pf, false, true)
    ].join("");
    return { html, diffs };
  }

  function kpis(t) {
    $("#kpis").innerHTML = cardsHtml(t, S.nomes, S.congelada ? S.congelada.diffs : null).html;
  }

  // descreve a consulta (períodos + filtros) para o rótulo do bloco congelado
  function resumoConsulta() {
    const p = [S.nomes[0] + " × " + S.nomes[1]];
    const rot = { categoria: "Categoria", grupo: "Grupo", subgrupo: "Subgrupo" };
    Object.keys(rot).forEach(k => { if (S.sel[k].size) p.push(rot[k] + ": " + [...S.sel[k]].join(", ")); });
    if (S.busca) p.push("Produto: " + S.busca);
    return p.join(" · ");
  }

  function renderCongelada() {
    const c = S.congelada;
    $("#blocoA").hidden = !c;
    $("#tituloB").textContent = c ? "Consulta B (atual)" : "Consulta atual";
    $("#btnCongelar").textContent = c ? "❄ Substituir a congelada pela atual" : "❄ Congelar esta consulta para comparar";
    if (c) { $("#kpisA").innerHTML = c.html; $("#resumoA").textContent = c.resumo; }
  }

  function congelar() {
    const r = cardsHtml(total, S.nomes, null);
    S.congelada = { html: r.html, diffs: r.diffs, resumo: resumoConsulta() };
    renderCongelada(); kpis(total);
  }
  function descongelar() { S.congelada = null; renderCongelada(); kpis(total); }

  /* ---------- gráfico ---------- */
  function grafico(rows) {
    Chart.defaults.font.family = "inherit"; Chart.defaults.color = "#64706a";
    const q = S.metrica === "qtd", [n1, n2] = S.nomes;
    const f = (o, p) => o[(q ? "q" : "v") + p];
    const fmt = (v) => q ? fmtNum(v) : fmtBRL(v);
    const dias = agrupar(rows, "dia").sort((a, b) => a.k < b.k ? -1 : 1);
    const linha = (label, p, cor) => ({ label, data: dias.map(o => f(o, p)), borderColor: cor, backgroundColor: cor,
      tension: .25, pointRadius: 2, borderWidth: 2, order: 1 });
    const barra = (label, p, cor) => ({ type: "bar", label, data: dias.map(o => f(o, p)), backgroundColor: cor, yAxisID: "y2", order: 2 });
    const ds = [linha("Venda " + n1, "1", "#2563eb"), linha("Venda " + n2, "2", "#16a34a")];
    if (total.va1) ds.push(barra("Avaria " + n1, "a1", "#fb923ccc"));
    ds.push(barra("Avaria " + n2, "a2", "#dc2626aa"));
    if (charts.dia) charts.dia.destroy();
    charts.dia = new Chart($("#chartDia"), {
      type: "line",
      data: { labels: dias.map(o => o.label.slice(0, 5)), datasets: ds },
      options: { maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
        plugins: { legend: { position: "bottom" }, tooltip: { callbacks: {
          title: (i) => dias[i[0].dataIndex].label,
          label: c => `${c.dataset.label}: ${fmt(c.parsed.y)}` } } },
        scales: { y: { beginAtZero: true, ticks: { callback: fmt } },
          y2: { position: "right", beginAtZero: true, grid: { drawOnChartArea: false },
                title: { display: true, text: "Avaria" }, ticks: { callback: fmt } } } }
    });
  }

  /* ---------- tabelas dinâmicas ---------- */
  function montarCards() {
    const opt = (sel, nenhum) => (nenhum ? '<option value="nenhum">Sem detalhe</option>' : "") +
      Object.entries(DIMS).map(([k, d]) => `<option value="${k}"${k === sel ? " selected" : ""}>${d.nome}</option>`).join("");
    const mk = (id, titulo) => `<section class="card"><div class="card-head"><h2>${titulo}</h2><div class="tools">
      <label>Linhas <select data-tb="${id}" data-f="dim">${opt(TB[id].dim)}</select></label>
      <label>Abrir em <select data-tb="${id}" data-f="sub">${opt(TB[id].sub, true)}</select></label>
      <button class="btn btn-gray" data-tb="${id}" data-a="abrir">Abrir todas</button>
      <button class="btn btn-gray" data-tb="${id}" data-a="fechar">Fechar todas</button></div></div>
      <div class="table-wrapper"><table id="${id}"><thead></thead><tbody></tbody><tfoot></tfoot></table></div>
      <p class="table-footer" id="${id}Info"></p></section>`;
    $("#tabelas").innerHTML = mk("tblSub", "Visão por subgrupo") + mk("tbl", "Tabela dinâmica");
  }

  function head(id) {
    const c = TB[id], [n1, n2] = S.nomes;
    const th = (k, t, cls) => `<th data-k="${k}" class="${cls}${c.sort.k === k ? (c.sort.dir > 0 ? " asc" : " desc") : ""}">${t}</th>`;
    $("#" + id + " thead").innerHTML = "<tr>" + th("label", c.dim === "dia" && S.modo === "periodo" ? "Dia (período 1 × período 2)" : DIMS[c.dim].nome, "") +
      th("q1", "Qtd " + n1, "num g1") + th("v1", "R$ " + n1, "num g1") +
      th("q2", "Qtd " + n2, "num g2") + th("v2", "R$ " + n2, "num g2") +
      th("dv", "Dif. R$", "num") + th("dp", "Dif. %", "num") +
      th("qa1", "Qtd avaria " + n1, "num gav") + th("va1", "R$ avaria " + n1, "num gav") +
      th("qa2", "Qtd avaria " + n2, "num gav") + th("va2", "R$ avaria " + n2, "num gav") +
      th("pa1", "Avaria/venda " + n1, "num gav") + th("pa2", "Avaria/venda " + n2, "num gav") +
      th("l1", "Lucratividade Valor " + n1, "num glu") + th("m1", "Mark Down % " + n1, "num glu") +
      th("l2", "Lucratividade Valor " + n2, "num glu") + th("m2", "Mark Down % " + n2, "num glu") + "</tr>";
  }

  const zero = (v, fn) => v ? fn(v) : '<span class="zero">–</span>';
  const badge = (p) => p == null ? "—" :
    `<span class="badge-perc ${p < 2 ? "ok" : p < 5 ? "warn" : "bad"}">${pf(p)}</span>`;
  function linha(o, nivel, estado, id) {
    const cv = o.dv > 0 ? "var-pos" : o.dv < 0 ? "var-neg" : "";
    const dp = o.dp == null ? (o.v2 > 0 ? "novo" : "—") : pc(o.dp);
    const n = (v) => `<td class="num">${zero(v, fmtNum)}</td>`, b = (v) => `<td class="num">${zero(v, fmtBRL)}</td>`;
    return `<tr class="n${nivel}"${id ? ` data-id="${esc(id)}"` : ""}><td class="lbl ${estado}">${esc(o.label)}</td>
      ${n(o.q1)}${b(o.v1)}${n(o.q2)}${b(o.v2)}
      <td class="num ${cv}">${o.dv ? fmtBRL(o.dv) : "–"}</td><td class="num ${cv}">${dp}</td>
      ${n(o.qa1)}${b(o.va1)}${n(o.qa2)}${b(o.va2)}
      <td class="num">${badge(o.pa1)}</td><td class="num">${badge(o.pa2)}</td>
      ${b(o.l1)}<td class="num">${pf(o.m1)}</td>${b(o.l2)}<td class="num">${pf(o.m2)}</td></tr>`;
  }
  function ordenar(arr, dim, sort) {
    const { k, dir } = sort;
    if (!k) return arr.sort(dim === "dia" || dim === "mes" ? (a, b) => a.k < b.k ? -1 : 1
                                                            : (a, b) => b.v2 - a.v2 || b.v1 - a.v1);
    return arr.sort((a, b) => {
      const x = k === "label" ? a.label : (a[k] ?? -Infinity), y = k === "label" ? b.label : (b[k] ?? -Infinity);
      return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });
  }
  function renderTb(id) {
    const c = TB[id], dim = c.dim, sub = c.sub !== "nenhum" && c.sub !== dim ? c.sub : null;
    head(id);
    const g = ordenar(agrupar(atual, dim), dim, c.sort);
    let h = "";
    g.slice(0, 1500).forEach(o => {
      const k = id + "|" + o.k, ab = sub && abertos.has(k);
      h += linha(o, 0, sub ? (ab ? "open" : "closed") : "", sub ? k : "");
      if (ab) ordenar(agrupar(o.rows, sub), sub, c.sort).slice(0, 500).forEach(x => h += linha(x, 1, "", ""));
    });
    $("#" + id + " tbody").innerHTML = h;
    $("#" + id + " tfoot").innerHTML = linha(total, 0, "", "");
    $("#" + id + "Info").textContent = `${g.length} linha(s)` + (sub ? `. Clique numa linha para abrir por ${DIMS[sub].nome.toLowerCase()}.` : "");
  }

  /* ---------- eventos ---------- */
  function padrao() {
    $("#fModo").value = "periodo"; $("#fAlinha").value = "data"; $("#fComum").checked = true; $("#fBusca").value = "";
    $("#fPaIni").value = "2025-10-10"; $("#fPaFim").value = "2025-11-09";
    $("#fPbIni").value = "2026-10-10"; $("#fPbFim").value = "2026-11-09";
    Object.values(S.sel).forEach(x => x.clear());
    const sg = uniq(todas, "subgrupo").filter(v => PADRAO.includes(v));
    (sg.length ? sg : uniq(todas, "grupo").filter(v => PADRAO.includes(v)))
      .forEach(v => S.sel[sg.length ? "subgrupo" : "grupo"].add(v));
  }
  function ligar() {
    ["#fModo", "#fAlinha", "#fComum", "#metrica",
     "#fPaIni", "#fPaFim", "#fPbIni", "#fPbFim"].forEach(s => $(s).addEventListener("change", aplicar));
    let t; $("#fBusca").addEventListener("input", () => { clearTimeout(t); t = setTimeout(aplicar, 200); });
    $(".filters").addEventListener("change", e => {
      const t = e.target; if (!t.matches(".ms-list input")) return;
      const k = t.closest("[data-ms]").dataset.ms;
      t.checked ? S.sel[k].add(t.value) : S.sel[k].delete(t.value);
      aplicar();
    });
    $(".filters").addEventListener("click", e => {
      const b = e.target.closest(".ms-clear"); if (!b) return;
      S.sel[b.closest("[data-ms]").dataset.ms].clear(); aplicar();
    });
    document.addEventListener("click", e => $$(".ms details[open]").forEach(d => { if (!d.contains(e.target)) d.open = false; }));
    $("#btnLimpar").addEventListener("click", () => { padrao(); aplicar(); });
    $("#btnCongelar").addEventListener("click", congelar);
    $("#btnDescongelar").addEventListener("click", descongelar);

    const box = $("#tabelas");
    box.addEventListener("change", e => {
      const s = e.target, id = s.dataset.tb; if (!id) return;
      TB[id][s.dataset.f] = s.value; TB[id].sort = { k: null, dir: 1 }; abertos.clear(); renderTb(id);
    });
    box.addEventListener("click", e => {
      const bt = e.target.closest("button[data-a]");
      if (bt) {
        const id = bt.dataset.tb;
        if (bt.dataset.a === "abrir") agrupar(atual, TB[id].dim).forEach(o => abertos.add(id + "|" + o.k));
        else [...abertos].filter(k => k.startsWith(id + "|")).forEach(k => abertos.delete(k));
        return renderTb(id);
      }
      const th = e.target.closest("th[data-k]");
      if (th) {
        const id = th.closest("table").id, c = TB[id], k = th.dataset.k;
        c.sort = c.sort.k === k ? { k, dir: -c.sort.dir } : { k, dir: k === "label" ? 1 : -1 };
        return renderTb(id);
      }
      const tr = e.target.closest("tr[data-id]");
      if (tr) { const k = tr.dataset.id; abertos.has(k) ? abertos.delete(k) : abertos.add(k); renderTb(k.split("|")[0]); }
    });
  }

  let ligado = false;
  document.addEventListener("dados:prontos", () => {
    todas = [...D.venda25, ...D.venda26, ...D.avaria];
    const dv = D.venda26.map(r => r.data);
    lim = dv.length ? [new Date(Math.min(...dv)), new Date(Math.max(...dv))] : null;
    if (!ligado) { montarCards(); padrao(); ligar(); ligado = true; }
    aplicar();
  });
})();
