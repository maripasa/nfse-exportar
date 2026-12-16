const api = typeof browser !== "undefined" ? browser : chrome;

const URL_PORTAL = "https://www.nfse.gov.br/EmissorNacional/Login";
const MESES = ["01 - janeiro", "02 - fevereiro", "03 - março", "04 - abril", "05 - maio", "06 - junho",
  "07 - julho", "08 - agosto", "09 - setembro", "10 - outubro", "11 - novembro", "12 - dezembro"];

const $ = (id) => document.getElementById(id);
const status = $("status");

function mostrarStatus(texto, tipo = "") {
  status.textContent = texto;
  status.className = tipo;
}

function mostrarAviso(texto, comBotao) {
  $("formulario").hidden = true;
  $("aviso").hidden = false;
  $("aviso-texto").textContent = texto;
  $("abrir-portal").hidden = !comBotao;
}

$("abrir-portal").addEventListener("click", () => {
  api.tabs.create({ url: URL_PORTAL });
  window.close();
});

// ---------- campos ----------

function preencherSelects() {
  const agora = new Date();
  const anoAtual = agora.getFullYear();
  for (const id of ["comp-de-mes", "comp-ate-mes"]) {
    MESES.forEach((nome, i) => $(id).add(new Option(nome, String(i + 1))));
  }
  for (const id of ["comp-de-ano", "comp-ate-ano"]) {
    for (let a = anoAtual; a >= anoAtual - 5; a--) $(id).add(new Option(String(a), String(a)));
  }
  // Padrão: mês passado até o mês atual.
  const passado = new Date(anoAtual, agora.getMonth() - 1, 1);
  $("comp-de-mes").value = String(passado.getMonth() + 1);
  $("comp-de-ano").value = String(passado.getFullYear());
  $("comp-ate-mes").value = String(agora.getMonth() + 1);
  $("comp-ate-ano").value = String(anoAtual);

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // Padrão: do dia 1º do mês passado até hoje.
  $("emi-de").value = iso(passado);
  $("emi-ate").value = iso(agora);
  $("emi-de").max = iso(agora);
  $("emi-ate").max = iso(agora);
}

function modoAtual() {
  return document.querySelector('input[name="modo"]:checked').value;
}

document.querySelectorAll('input[name="modo"]').forEach((r) =>
  r.addEventListener("change", () => {
    $("campos-competencia").hidden = modoAtual() !== "competencia";
    $("campos-emissao").hidden = modoAtual() !== "emissao";
    mostrarStatus("");
  }));

// Se a data inicial passar da final, acompanha.
$("emi-de").addEventListener("change", () => {
  if ($("emi-ate").value && $("emi-de").value > $("emi-ate").value) $("emi-ate").value = $("emi-de").value;
});

function montarPedido() {
  if (modoAtual() === "competencia") {
    const de = { mes: +$("comp-de-mes").value, ano: +$("comp-de-ano").value };
    const ate = { mes: +$("comp-ate-mes").value, ano: +$("comp-ate-ano").value };
    if (de.ano * 100 + de.mes > ate.ano * 100 + ate.mes) throw new Error("A competência inicial é depois da final.");
    return { modo: "competencia", de, ate };
  }
  const de = $("emi-de").value;
  const ate = $("emi-ate").value || de;
  if (!de) throw new Error("Informe a data inicial.");
  if (de > ate) throw new Error("A data inicial é depois da final.");
  return { modo: "emissao", de, ate };
}

// ---------- início ----------

let abaPortal = null;

async function iniciar() {
  preencherSelects();
  const [aba] = await api.tabs.query({ active: true, currentWindow: true });
  if (!aba || !/^https:\/\/www\.nfse\.gov\.br\/EmissorNacional\//i.test(aba.url || "")) {
    mostrarAviso("Abra o Emissor Nacional da NFS-e (nfse.gov.br) e faça login para usar a extensão.", true);
    return;
  }
  let st;
  try {
    st = await api.tabs.sendMessage(aba.id, { tipo: "status" });
  } catch {
    mostrarAviso("Recarregue a página do portal (F5) e abra a extensão de novo.", false);
    return;
  }
  if (!st || !st.logado) {
    mostrarAviso("Faça login no Emissor Nacional para exportar as notas.", false);
    return;
  }
  abaPortal = aba;
  $("aviso").hidden = true;
  $("formulario").hidden = false;
  $("logado").textContent = st.cnpj ? `Logado como ${st.cnpj}` : "";
  if (st.emAndamento) mostrarStatus("Uma exportação já está em andamento nesta aba.");
}

$("formulario").addEventListener("submit", (ev) => {
  ev.preventDefault();
  let pedido;
  try {
    pedido = montarPedido();
  } catch (e) {
    mostrarStatus(e.message, "erro");
    return;
  }
  const botao = $("gerar");
  botao.disabled = true;
  mostrarStatus("Começando…");

  const barra = $("barra");
  barra.value = 0;
  barra.hidden = false;

  const porta = api.tabs.connect(abaPortal.id, { name: "nfse-exportar" });
  porta.onMessage.addListener((m) => {
    if (m.tipo === "progresso") {
      mostrarStatus(m.texto);
      if (typeof m.fracao === "number") barra.value = m.fracao;
      return;
    }
    botao.disabled = false;
    barra.hidden = true;
    if (m.tipo === "pronto") {
      const canc = m.canceladas === 1 ? "1 cancelada" : `${m.canceladas} canceladas`;
      mostrarStatus(`Planilha salva: ${m.total} notas (${canc}).`, "ok");
    } else if (m.tipo === "vazio") {
      mostrarStatus(m.texto);
    } else if (m.tipo === "erro") {
      mostrarStatus(m.mensagem, "erro");
    }
    porta.disconnect();
  });
  porta.onDisconnect.addListener(() => {
    botao.disabled = false;
    barra.hidden = true;
  });
  porta.postMessage(pedido);
});

iniciar();
