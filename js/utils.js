/* utils.js — helpers e estado global */
(function () {
  const Utils = {};
  Utils.$  = (s) => document.querySelector(s);
  Utils.$$ = (s) => document.querySelectorAll(s);

  // Aceita "1.234,56", "29,9" e "29.9" (ponto decimal sem vírgula)
  Utils.num = (v) => {
    if (v === null || v === undefined || v === "") return 0;
    if (typeof v === "number") return v;
    let s = String(v).trim();
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  };

  Utils.fmtBRL = (v) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  Utils.fmtNum = (v) => (v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  Utils.norm = (s) => String(s || "").trim().toUpperCase();

  // Sempre devolve a data à meia-noite local (evita o erro de 1 dia do fuso)
  Utils.parseDate = function (v) {
    if (!v && v !== 0) return null;
    if (v instanceof Date) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
    if (typeof v === "number") {
      const d = new Date(Math.round((v - 25569) * 86400000));
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    return null;
  };

  window.Utils = Utils;
  window.State = {};
  window.DADOS = { base: [], venda25: [], venda26: [], avaria: [] };
})();
