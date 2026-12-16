# Exportador de notas emitidas NFS-e

Extensão não oficial para Chrome e Firefox que exporta as notas emitidas no
[Emissor Nacional da NFS-e](https://www.nfse.gov.br/EmissorNacional/Login) para uma planilha Excel.

- Busca por **competência** ou por **data de emissão** (um dia ou um intervalo).
- Notas canceladas ficam destacadas em vermelho.

A extensão só **lê** a lista de notas emitidas, com a sessão de quem está logado. Ela não clica em nada, não emite, não cancela e não envia dados para lugar nenhum.

## Instalar

### Chrome, Edge, Brave

1. Baixe o projeto ([download do ZIP](https://github.com/maripasa/nfse-exportar/archive/refs/heads/main.zip)) e descompacte.
<img width="482" height="276" alt="Projeto e projeto descompactado" src="https://github.com/user-attachments/assets/25b3bb5b-3d1b-49ee-af5c-e0c0d521ff6b" />

2. Abra `chrome://extensions` (página de extensões) e ative o **Modo do desenvolvedor**.
<img width="1915" height="893" alt="Desenvolvedor" src="https://github.com/user-attachments/assets/84b4a2d7-c813-44ea-9ef6-1e59d10446f0" />

3. Clique em **Carregar sem compactação**. 
<img width="1914" height="872" alt="Botao de carregar sem compactar" src="https://github.com/user-attachments/assets/b6e6bc7c-22ad-4317-a2df-bbfe6fcf6ec4" />

4. Escolha a pasta `nfse-exportar-main`.
<img width="482" height="276" alt="Pasta selecionada" src="https://github.com/user-attachments/assets/bd0bc7fd-180c-4a14-9d8c-6b60c6570ed2" />

### Firefox

Para teste: abra `about:debugging#/runtime/this-firefox`, clique em **Carregar extensão temporária**
e escolha o `manifest.json`. A extensão some quando o Firefox fecha (vou resolver em breve).

### Erros comuns
- **A extensão parou de funcionar:** a pasta foi apagada ou movida. Guarde-a num lugar fixo (ex.: Documentos) e não mexa nela depois de carregar.
- **"Manifesto ausente" ao carregar:** alguns programas, ao descompactar, criam uma pasta dentro de outra (`nfse-exportar-main/nfse-exportar-main/`). Selecione a pasta que tem o arquivo `manifest.json` dentro.

## Usar

1. Entre no Emissor Nacional. O ícone **N** fica verde no site do portal NFS-e.
2. Clique no ícone, escolha competência ou data de emissão e clique em **Gerar planilha**.
3. Escolha onde salvar o arquivo.

---

Projeto independente, sem vínculo com a Receita Federal ou o Portal da NFS-e.
