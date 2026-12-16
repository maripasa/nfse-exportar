# Exportador de notas emitidas NFS-e

Extensão não oficial para Chrome e Firefox que exporta as notas emitidas no
[Emissor Nacional da NFS-e](https://www.nfse.gov.br/EmissorNacional/Login) para uma planilha Excel.

- Busca por **competência** ou por **data de emissão** (um dia ou um intervalo).
- Notas canceladas ficam destacadas em vermelho.


A extensão só **lê** a lista de notas emitidas, com a sessão de quem está logado. Ela não clica em nada, não emite, não cancela e não envia dados para lugar nenhum.

## Instalar

### Chrome, Edge, Brave

1. Baixe o projeto ([download do ZIP](https://github.com/maripasa/nfse-exportar/archive/refs/heads/main.zip)) e descompacte.
2. Abra `chrome://extensions` (página de extensões) e ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `nfse-exportar-main`.

> [!IMPORTANT]
> Guarde a pasta num lugar fixo (ex.: Documentos). Se ela for apagada ou movida, a extensão para de funcionar.

### Firefox

Para teste: abra `about:debugging#/runtime/this-firefox`, clique em **Carregar extensão temporária**
e escolha o `manifest.json`. A extensão some quando o Firefox fecha (vou resolver em breve).

## Usar

1. Entre no Emissor Nacional. O ícone **N** fica verde no site do portal NFS-e.
2. Clique no ícone, escolha competência ou data de emissão e clique em **Gerar planilha**.
3. Escolha onde salvar o arquivo.