/* dados.js — lê o Excel e aplica as regras de negócio
   • VENDA 25 usa "COD C5" como código do produto
   • Código em branco vira "SEM CADASTRO"
   • BASE só vale para DIVISAO = "1 - VAREJO"
   • Sem match na BASE → "SEM CATEGORIA" */
(function () {
  const { $, num, norm, parseDate } = window.Utils;
  const D = window.DADOS;

  const ARQUIVO = "./dados/PLANTAS - VENDA - AVARIA.xlsx";
  const SC = "SEM CADASTRO", SCAT = "SEM CATEGORIA", DIV = "1 - VAREJO";

  // normaliza nome de coluna: sem acento, sem espaço duplo, maiúsculo
  const nk = (k) => String(k).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").trim().toUpperCase();

  async function carregar() {
    try {
      const resp = await fetch(encodeURI(ARQUIVO));
      if (!resp.ok) throw new Error("arquivo não encontrado em " + ARQUIVO);
      processar(await resp.arrayBuffer());
    } catch (e) { mostrarErro(e); }
  }

  function mostrarErro(e) {
    console.error(e);
    $("#loading").classList.add("hidden");
    $("#erro").hidden = false;
    $("#erroMsg").textContent = "Não consegui abrir a planilha (" + e.message + "). " +
      "Se você abriu o index.html direto da pasta, o navegador bloqueia a leitura: " +
      "escolha o arquivo manualmente ou abra o site por um servidor (ex.: Live Server).";
  }

  function processar(buf) {
    const wb = XLSX.read(buf, { type: "array" });
    D.base    = lerAba(wb, "BASE");
    D.venda25 = lerAba(wb, "VENDA 25").map(linhaVenda25).filter(l => l.data);
    const v26 = lerAba(wb, "VENDA 26");
    D.venda26 = (v26.length ? v26 : lerAba(wb, "VENDA 2026")).map(linhaVenda26).filter(l => l.data);
    const a26 = lerAba(wb, "AVARIA 26");
    D.avaria = [
      ...lerAba(wb, "AVARIA 25").map(linhaAvaria25),
      ...(a26.length ? a26 : lerAba(wb, "AVARIA")).map(linhaAvaria)   // aceita o nome antigo "AVARIA"
    ].filter(l => l.data);
    enriquecer();
    $("#erro").hidden = true;
    $("#loading").classList.add("hidden");
    document.dispatchEvent(new CustomEvent("dados:prontos"));
  }

  function lerAba(wb, nome) {
    const real = wb.SheetNames.find(n => nk(n) === nome);
    if (!real) return [];
    return XLSX.utils.sheet_to_json(wb.Sheets[real], { defval: "" }).map(r => {
      const o = {};
      for (const k in r) o[nk(k)] = r[k];
      return o;
    });
  }

  // primeiro valor preenchido entre as colunas candidatas
  const g = (r, ...ks) => { for (const k of ks) if (r[k] !== undefined && r[k] !== "") return r[k]; return ""; };

  function codigo(v) {
    const s = String(v == null ? "" : v).trim();
    if (!s || s === "-" || s.toUpperCase() === "N/A") return SC;
    return s.replace(/\.0+$/, "").toUpperCase();
  }

  // lucro em R$: usa "LUCRATIVIDADE VALOR" (Venda 26) ou "LUCRO_VALOR" (Venda 25)
  const lucroDe = (r, valor) => {
    const lv = g(r, "LUCRATIVIDADE VALOR", "LUCRO_VALOR");
    if (lv !== "") return num(lv);
    const vl = g(r, "VENDA_LIQUIDA"), cl = g(r, "CUSTO_LIQUIDO");
    if (vl !== "" && cl !== "") return num(vl) - num(cl);
    const mg = g(r, "MARGEM_PCT", "MARGEM");
    return mg !== "" ? valor * num(mg) / 100 : null;
  };

  const custoBrutoDe = (r) => {
    const cb = g(r, "CUSTO BRUTO", "CUSTO_BRUTO");
    return cb !== "" ? num(cb) : null;
  };

  const base = (origem, ano, r, cod, desc, qtd, valor) => {
    const v = num(valor);
    return {
      origem, ano, data: parseDate(g(r, "DATA", "DIA")),
      codigo: codigo(cod), descricao: String(desc).trim(),
      quantidade: num(qtd), valor: v,
      lucro: origem === "avaria" ? null : lucroDe(r, v),
      custoBruto: origem === "avaria" ? null : custoBrutoDe(r),
      categoria: SCAT, grupo: SCAT, subgrupo: SCAT
    };
  };

  const linhaVenda25 = (r) => base("venda25", 2025, r, g(r, "COD C5"),
    g(r, "DESCRICAO", "PRODUTO"), g(r, "VENDA_QTD", "QUANTIDADE"), g(r, "VENDA_VALOR", "TOTAL_VENDA", "VALOR_TOTAL"));
  const linhaVenda26 = (r) => base("venda26", 2026, r, g(r, "CODIGO PRODUTO", "CODIGO"),
    g(r, "PRODUTO", "DESCRICAO"), g(r, "VENDA QUANTIDADE"), g(r, "VENDA VALOR"));
  const linhaAvaria = (r) => base("avaria", 2026, r, g(r, "CODIGO PRODUTO", "CODIGO"),
    g(r, "PRODUTO", "DESCRICAO"), g(r, "QUANTIDADE PERDA"),
    g(r, "TOT PERDA LIQUIDO", "VLR TOT.PERDA PRECO ATUAL"));

  // AVARIA 25: produto = "CODIGO C5", qtd = "QUANT.", valor = "TOTAL"
  const linhaAvaria25 = (r) => base("avaria", 2025, r, g(r, "CODIGO C5"),
    g(r, "DESCRICAO", "PRODUTO"), g(r, "QUANT."), g(r, "TOTAL"));

  function enriquecer() {
    const mapa = {};
    D.base.forEach(b => {
      if (!norm(b["DIVISAO"]).includes("VAREJO")) return;   // aceita "VAREJO" e "1 - VAREJO"
      const cod = codigo(g(b, "SEQ PROD", "SEQ FML"));
      if (cod === SC) return;
      mapa[cod] = {
        desc: String(b["DESC"] || "").trim(),
        categoria: norm(b["CATEGORIA"]) || SCAT,
        grupo: norm(b["GRUPO"]) || SCAT,
        subgrupo: norm(b["SUBGRUPO"]) || SCAT
      };
    });
    ["venda25", "venda26", "avaria"].forEach(k => D[k].forEach(r => {
      const b = mapa[r.codigo];
      if (b) {
        r.categoria = b.categoria; r.grupo = b.grupo; r.subgrupo = b.subgrupo;
        if (!r.descricao) r.descricao = b.desc;
      }
      // "SEM CADASTRO" não vira um produto só: separa pela descrição
      r.pkey = r.codigo === SC ? SC + "|" + r.descricao : r.codigo;
      r.plabel = (r.codigo === SC ? SC : r.codigo) + (r.descricao ? " — " + r.descricao : "");
    }));
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("#fArquivo").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { processar(await f.arrayBuffer()); } catch (err) { mostrarErro(err); }
    });
    carregar();
  });
})();
