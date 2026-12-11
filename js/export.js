/* export.js — exporta as tabelas visíveis (subgrupo + dinâmica) */
(function () {
  const { $ } = window.Utils;
  function exportarLinhas() {
    const out = [];
    ["tblSub", "tbl"].forEach(id => {
      const t = document.getElementById(id);
      if (!t) return;
      if (out.length) out.push([]);
      t.querySelectorAll("tr").forEach(tr =>
        out.push([...tr.querySelectorAll("th,td")].map(td => td.textContent.trim())));
    });
    return out;
  }
  function baixar(blob, nome) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = nome; a.click();
    URL.revokeObjectURL(a.href);
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("#btnCSV").addEventListener("click", () => {
      const csv = exportarLinhas().map(l => l.map(c => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
      baixar(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }), "dashboard_plantas.csv");
    });
    $("#btnExcel").addEventListener("click", () => {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(exportarLinhas()), "Dashboard");
      XLSX.writeFile(wb, "dashboard_plantas.xlsx");
    });
  });
})();
