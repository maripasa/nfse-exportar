// Ícone "N" colorido nas páginas do Emissor Nacional e cinza nas demais;
// e o download da planilha com a janela "Salvar como" do sistema.

const api = typeof browser !== "undefined" ? browser : chrome;

const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const icone = (estado) => ({
  16: `icons/n-${estado}-16.png`,
  32: `icons/n-${estado}-32.png`,
  48: `icons/n-${estado}-48.png`,
  128: `icons/n-${estado}-128.png`,
});

function noPortal(url) {
  return /^https:\/\/www\.nfse\.gov\.br\/EmissorNacional\//i.test(url || "") &&
    !/\/EmissorNacional\/(Login|Acesso)/i.test(url || "");
}

async function atualizarIcone(tabId, url) {
  try {
    await api.action.setIcon({ tabId, path: icone(noPortal(url) ? "ativo" : "inativo") });
  } catch {
    /* aba fechada */
  }
}

async function atualizarTodas() {
  const abas = await api.tabs.query({});
  for (const aba of abas) atualizarIcone(aba.id, aba.url);
}

api.tabs.onUpdated.addListener((tabId, info, aba) => {
  if (info.url || info.status === "complete") atualizarIcone(tabId, aba.url);
});
api.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const aba = await api.tabs.get(tabId);
    atualizarIcone(tabId, aba.url);
  } catch {
    /* aba fechada */
  }
});
api.runtime.onInstalled.addListener(atualizarTodas);
api.runtime.onStartup.addListener(atualizarTodas);

async function baixar({ base64, arquivo }) {
  let url;
  let liberar = () => {};
  if (typeof URL.createObjectURL === "function") {
    // Firefox (página de fundo): blob URL.
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    url = URL.createObjectURL(new Blob([bytes], { type: MIME_XLSX }));
    liberar = () => setTimeout(() => URL.revokeObjectURL(url), 60000);
  } else {
    // Chrome (service worker não tem createObjectURL): data URL.
    url = `data:${MIME_XLSX};base64,${base64}`;
  }
  try {
    return await api.downloads.download({ url, filename: arquivo, saveAs: true, conflictAction: "uniquify" });
  } finally {
    liberar();
  }
}

api.runtime.onMessage.addListener((msg, _sender, responder) => {
  if (!msg || msg.tipo !== "baixar") return;
  baixar(msg).then(
    (id) => responder(id === undefined ? { ok: false, cancelado: true } : { ok: true, id }),
    (e) => {
      const texto = String((e && e.message) || e);
      responder(/cancel/i.test(texto) ? { ok: false, cancelado: true } : { ok: false, erro: texto });
    },
  );
  return true; // resposta assíncrona
});
