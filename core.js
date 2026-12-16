// Lógica principal: monta os períodos de busca, lê as páginas de "Notas emitidas"
// do Emissor Nacional (GET simples, com a sessão do próprio usuário), organiza as notas
// e monta a planilha.

var NFSeCore = (() => {
  const LISTA = "/EmissorNacional/Notas/Emitidas";
  const PAUSA_MS = 250; // pausa entre requisições, para não sobrecarregar o portal
  // Uma nota pode ser emitida com competência passada sem limite fixo (a regra nacional só
  // proíbe competência posterior à emissão — rejeição E0015). Por isso, ao buscar por
  // competência, lemos as emissões desde o início da competência inicial até hoje.

  const SITUACAO_CANCELADA = "NFS-e cancelada";

  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
    "agosto", "setembro", "outubro", "novembro", "dezembro"];

  // ---------- datas ----------

  const pad = (n) => String(n).padStart(2, "0");
  const fmtData = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  const hoje = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const ultimoDia = (ano, mes) => new Date(ano, mes, 0); // mes 1-12
  const minData = (a, b) => (a < b ? a : b);

  function lerData(s) { // "dd/mm/aaaa" ou "aaaa-mm-dd"
    let m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    throw new Error(`Data inválida: ${s}`);
  }

  // "11/2026" -> 202611 (para comparar e ordenar)
  function chaveCompetencia(s) {
    const m = /^(\d{2})\/(\d{4})$/.exec(String(s).trim());
    return m ? +m[2] * 100 + +m[1] : 0;
  }

  // Quebra [inicio, fim] em pedaços dentro de um mesmo mês (o portal aceita no máximo 30 dias;
  // um mês inteiro, de 01 a 31, é aceito).
  function periodosMensais(inicio, fim) {
    const out = [];
    let a = new Date(inicio);
    while (a <= fim) {
      const b = minData(ultimoDia(a.getFullYear(), a.getMonth() + 1), fim);
      out.push([new Date(a), b]);
      a = new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1);
    }
    return out;
  }

  // Transforma o pedido do popup em: períodos de emissão a ler + filtro de competência.
  // pedido.modo = "competencia": { de: {ano, mes}, ate: {ano, mes} } (inclusivo)
  // pedido.modo = "emissao":     { de: "aaaa-mm-dd", ate: "aaaa-mm-dd" } (inclusivo)
  function planejar(pedido) {
    const limite = hoje();
    if (pedido.modo === "competencia") {
      const de = pedido.de.ano * 100 + pedido.de.mes;
      const ate = pedido.ate.ano * 100 + pedido.ate.mes;
      if (de > ate) throw new Error("A competência inicial é depois da final.");
      const inicio = new Date(pedido.de.ano, pedido.de.mes - 1, 1);
      if (inicio > limite) throw new Error("A competência inicial ainda não começou.");
      return {
        periodos: periodosMensais(inicio, limite),
        filtro: (n) => n.chaveCompetencia >= de && n.chaveCompetencia <= ate,
        descricao: de === ate
          ? `competência ${pad(pedido.de.mes)}/${pedido.de.ano}`
          : `competências ${pad(pedido.de.mes)}/${pedido.de.ano} a ${pad(pedido.ate.mes)}/${pedido.ate.ano}`,
        arquivo: de === ate
          ? `notas-emitidas_competencia_${pedido.de.ano}-${pad(pedido.de.mes)}.xlsx`
          : `notas-emitidas_competencias_${pedido.de.ano}-${pad(pedido.de.mes)}_a_${pedido.ate.ano}-${pad(pedido.ate.mes)}.xlsx`,
      };
    }
    if (pedido.modo === "emissao") {
      const inicio = lerData(pedido.de);
      const fimPedido = lerData(pedido.ate || pedido.de);
      if (inicio > fimPedido) throw new Error("A data inicial é depois da final.");
      if (inicio > limite) throw new Error("A data inicial ainda não chegou.");
      const fim = minData(fimPedido, limite);
      const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const umDia = +inicio === +fimPedido;
      return {
        periodos: periodosMensais(inicio, fim),
        filtro: () => true,
        descricao: umDia ? `emissão em ${fmtData(inicio)}` : `emissão de ${fmtData(inicio)} a ${fmtData(fimPedido)}`,
        arquivo: umDia
          ? `notas-emitidas_emissao_${iso(inicio)}.xlsx`
          : `notas-emitidas_emissao_${iso(inicio)}_a_${iso(fimPedido)}.xlsx`,
      };
    }
    throw new Error("Modo de busca desconhecido.");
  }

  // ---------- leitura do portal ----------

  function formatarDocumento(d) {
    if (/^\d{11}$/.test(d)) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    if (/^\d{14}$/.test(d)) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
    return d;
  }

  const texto = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

  function lerValor(tr) {
    const bruto = tr.getAttribute("data-valor") || texto(tr.querySelector(".td-valor"));
    // "3074,76" ou "3.074,76"
    const n = Number(String(bruto).replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }

  function lerLinha(tr) {
    const tds = [...tr.querySelectorAll("td")];
    const tdPara = tr.querySelector(".td-texto-grande") || tds[2];
    // O portal mostra o CPF/CNPJ só com dígitos ("19683170000146 - NOME"); formatamos.
    const emitidaPara = texto(tdPara).replace(/^(\d{11}|\d{14})(?=\s*-)/, (d) => formatarDocumento(d));
    const imgSituacao = tr.querySelector(".td-situacao img");
    const codigoSituacao = tr.getAttribute("data-situacao") || "";
    const situacao = (imgSituacao && (imgSituacao.getAttribute("alt") || imgSituacao.getAttribute("data-original-title"))) ||
      codigoSituacao;
    const linkVer = tr.querySelector('a[href*="/Notas/Visualizar/Index/"]');
    const emissao = texto(tr.querySelector(".td-data") || tds[0]);
    const competencia = texto(tr.querySelector(".td-competencia") || tds[1]);
    const cancelada = /CANCEL/i.test(codigoSituacao) || /cancelad/i.test(situacao);
    return {
      emissao,
      competencia,
      emitidaPara,
      municipio: texto(tr.querySelector(".td-center") || tds[3]),
      valor: lerValor(tr),
      situacao: cancelada ? SITUACAO_CANCELADA : situacao,
      cancelada,
      chave: linkVer ? linkVer.getAttribute("href").split("/").pop() : "",
      chaveCompetencia: chaveCompetencia(competencia),
      dataEmissao: lerData(emissao),
    };
  }

  function estaLogado(doc) {
    return /Logado como/i.test(doc.body ? doc.body.textContent : "");
  }

  async function lerPagina(inicio, fim, pg) {
    const url = `${LISTA}?datainicio=${fmtData(inicio)}&datafim=${fmtData(fim)}&pg=${pg}`;
    const resp = await fetch(url, { credentials: "include" });
    if (/\/Login/i.test(resp.url)) throw new Error("Sessão expirada. Faça login no portal novamente.");
    if (!resp.ok) throw new Error(`O portal respondeu com erro ${resp.status}.`);
    const doc = new DOMParser().parseFromString(await resp.text(), "text/html");
    if (!estaLogado(doc)) throw new Error("Sessão expirada. Faça login no portal novamente.");
    const erro = texto(doc.querySelector(".validation-summary-errors"));
    if (erro) throw new Error(`O portal recusou a busca: ${erro}`);
    const linhas = [...doc.querySelectorAll("table tbody tr[data-situacao]")].map(lerLinha);
    const total = +((doc.body.textContent.match(/Total de (\d+) registros?/) || [])[1] || 0);
    return { linhas, total };
  }

  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  // Lê todas as notas dos períodos planejados.
  // progresso(texto, fracao) recebe a mensagem e o andamento de 0 a 1, para o popup.
  async function coletar(plano, progresso = () => {}) {
    const vistas = new Set();
    const notas = [];
    let ordem = 0;
    const qtdPeriodos = plano.periodos.length;
    for (const [i, [inicio, fim]] of plano.periodos.entries()) {
      const nomeMes = `${MESES[inicio.getMonth()]}/${inicio.getFullYear()}`;
      let pg = 1;
      let paginas = 1;
      while (pg <= paginas) {
        const fracao = (i + (pg - 1) / Math.max(paginas, 1)) / qtdPeriodos;
        progresso(
          `Lendo emissões de ${nomeMes} (mês ${i + 1} de ${qtdPeriodos}) — página ${pg}${paginas > 1 ? ` de ${paginas}` : ""}…`,
          fracao,
        );
        const { linhas, total } = await lerPagina(inicio, fim, pg);
        if (pg === 1) paginas = linhas.length ? Math.ceil(total / linhas.length) : 0;
        if (!linhas.length) break;
        for (const n of linhas) {
          const id = n.chave || `${n.emissao}|${n.competencia}|${n.emitidaPara}|${n.valor}|${ordem}`;
          if (vistas.has(id)) continue;
          vistas.add(id);
          n.ordem = ordem++;
          notas.push(n);
        }
        pg++;
        await esperar(PAUSA_MS);
      }
    }
    return notas.filter(plano.filtro);
  }

  // Competência, depois data de emissão. No mesmo dia, o portal lista da mais nova para a
  // mais antiga; invertemos para ficar em ordem cronológica.
  function ordenar(notas) {
    return [...notas].sort((a, b) =>
      a.chaveCompetencia - b.chaveCompetencia ||
      a.dataEmissao - b.dataEmissao ||
      b.ordem - a.ordem);
  }

  // ---------- planilha ----------

  function montarPlanilha(notasOrdenadas) {
    const X = NFSeXlsx;
    const S = X.S;
    const cab = (v) => ({ v, s: S.cabecalho });
    const rows = [[
      cab("Competência"), cab("Emissão"), cab("Emitida para"), cab("Município emissor"),
      cab("Preço do serviço (R$)"), cab("Situação"),
      null,
      cab("Competência"), cab("Total de todas as notas (R$)"), cab("Total sem as canceladas (R$)"),
    ]];

    for (const n of notasOrdenadas) {
      const c = n.cancelada;
      const d = n.dataEmissao;
      rows.push([
        { v: n.competencia, s: c ? S.canceladaTexto : 0 },
        { v: X.excelDate(d.getFullYear(), d.getMonth() + 1, d.getDate()), t: "n", s: c ? S.canceladaData : S.data },
        { v: n.emitidaPara, s: c ? S.canceladaTexto : 0 },
        { v: n.municipio, s: c ? S.canceladaTexto : 0 },
        { v: round2(n.valor), t: "n", s: c ? S.canceladaDinheiro : S.dinheiro },
        { v: n.situacao, s: c ? S.canceladaTexto : 0 },
      ]);
    }

    // Resumo por competência, ao lado dos dados (colunas H, I, J), com fórmulas
    // (recalculam se a planilha for editada) e o valor já calculado.
    const ultima = notasOrdenadas.length + 1;
    const faixa = (col) => `$${col}$2:$${col}$${Math.max(ultima, 2)}`;
    const competencias = [...new Set(notasOrdenadas.map((n) => n.competencia))];
    let somaTodas = 0;
    let somaValidas = 0;
    competencias.forEach((comp, i) => {
      const daComp = notasOrdenadas.filter((n) => n.competencia === comp);
      const todas = round2(daComp.reduce((s, n) => s + n.valor, 0));
      const validas = round2(daComp.filter((n) => !n.cancelada).reduce((s, n) => s + n.valor, 0));
      somaTodas += todas;
      somaValidas += validas;
      const r = i + 1;
      rows[r] = rows[r] || [null, null, null, null, null, null];
      rows[r][6] = null;
      rows[r][7] = { v: comp };
      // SUMPRODUCT compara texto com texto; SUMIFS poderia interpretar "11/2026" como data.
      rows[r][8] = { f: `SUMPRODUCT((${faixa("A")}=H${r + 1})*${faixa("E")})`, v: todas, s: S.dinheiro };
      rows[r][9] = {
        f: `SUMPRODUCT((${faixa("A")}=H${r + 1})*(${faixa("F")}<>"${SITUACAO_CANCELADA}")*${faixa("E")})`,
        v: validas,
        s: S.dinheiro,
      };
    });
    const rTotal = competencias.length + 1;
    rows[rTotal] = rows[rTotal] || [null, null, null, null, null, null];
    rows[rTotal][6] = null;
    rows[rTotal][7] = { v: "Total", s: S.totalTexto };
    rows[rTotal][8] = { f: competencias.length ? `SUM(I2:I${rTotal})` : "0", v: round2(somaTodas), s: S.totalDinheiro };
    rows[rTotal][9] = { f: competencias.length ? `SUM(J2:J${rTotal})` : "0", v: round2(somaValidas), s: S.totalDinheiro };

    return {
      name: "Notas emitidas",
      rows,
      widths: [13, 12, 60, 20, 22, 18, 3, 13, 28, 28],
      freezeHeader: true,
      autoFilter: `A1:F${Math.max(ultima, 1)}`,
    };
  }

  const round2 = (n) => Math.round(n * 100) / 100;

  function resumo(notas) {
    const canceladas = notas.filter((n) => n.cancelada).length;
    return { total: notas.length, canceladas };
  }

  return { planejar, coletar, ordenar, montarPlanilha, resumo, estaLogado, periodosMensais, lerData, chaveCompetencia };
})();

if (typeof module !== "undefined") module.exports = NFSeCore;
