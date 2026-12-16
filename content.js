// Roda nas páginas do Emissor Nacional. Recebe o pedido do popup, lê as notas com a sessão
// do usuário, gera a planilha e pede ao background para abrir a janela "Salvar como".
// Não clica em nada na página.

(() => {
  if (window.__nfseExportCarregado) return;
  window.__nfseExportCarregado = true;

  const api = typeof browser !== "undefined" ? browser : chrome;
  let emAndamento = false;

  function cnpjLogado() {
    const m = /Logado como:?\s*([\d./-]+)/i.exec(document.body ? document.body.textContent : "");
    return m ? m[1] : "";
  }

  api.runtime.onMessage.addListener((msg, _sender, responder) => {
    if (msg && msg.tipo === "status") {
      responder({
        logado: !/\/Login/i.test(location.pathname) && NFSeCore.estaLogado(document),
        cnpj: cnpjLogado(),
        emAndamento,
      });
    }
  });

  function paraBase64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  api.runtime.onConnect.addListener((porta) => {
    if (porta.name !== "nfse-exportar") return;
    let aberta = true;
    porta.onDisconnect.addListener(() => { aberta = false; });
    const enviar = (m) => { if (aberta) { try { porta.postMessage(m); } catch { /* popup fechado */ } } };

    porta.onMessage.addListener(async (pedido) => {
      if (emAndamento) {
        enviar({ tipo: "erro", mensagem: "Já existe uma exportação em andamento nesta aba." });
        return;
      }
      emAndamento = true;
      try {
        const plano = NFSeCore.planejar(pedido);
        const notas = NFSeCore.ordenar(
          await NFSeCore.coletar(plano, (texto, fracao) => enviar({ tipo: "progresso", texto, fracao })),
        );
        const { total, canceladas } = NFSeCore.resumo(notas);
        if (!total) {
          enviar({ tipo: "vazio", texto: `Nenhuma nota encontrada (${plano.descricao}).` });
          return;
        }
        enviar({ tipo: "progresso", texto: `Montando a planilha com ${total} notas…`, fracao: 1 });
        const bytes = await NFSeXlsx.build(NFSeCore.montarPlanilha(notas));
        enviar({ tipo: "progresso", texto: "Escolha onde salvar o arquivo…", fracao: 1 });
        const r = await api.runtime.sendMessage({ tipo: "baixar", base64: paraBase64(bytes), arquivo: plano.arquivo });
        if (r && r.ok) {
          enviar({ tipo: "pronto", total, canceladas, descricao: plano.descricao });
        } else if (r && r.cancelado) {
          enviar({ tipo: "erro", mensagem: "Download cancelado." });
        } else {
          enviar({ tipo: "erro", mensagem: `Não foi possível salvar: ${(r && r.erro) || "erro desconhecido"}` });
        }
      } catch (e) {
        enviar({ tipo: "erro", mensagem: e && e.message ? e.message : String(e) });
      } finally {
        emAndamento = false;
      }
    });
  });
})();
