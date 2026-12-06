# Handoff — ícone PWA Traço em movimento

Data: 06/12/2026

## Decisão

Aplicar ao PWA o conceito 01 aprovado no protótipo `prototipos-vetra/dist/icones-pwa.html`: V como percurso com gradiente cobalto/teal/lima em azul-noite `#102A43`. A geometria SVG foi mantida. As versões maskable reduzem o desenho uniformemente a 70% em torno do centro, mantendo-o dentro da região segura circular.

## Arquivos

- Raster: `assets/icon-180.png` (Apple), `assets/icon-192.png` e `assets/icon-512.png` (`any`), `assets/icon-192-maskable.png` e `assets/icon-512-maskable.png` (`maskable`).
- Fonte SVG: `assets/vetra-pwa.svg`, compartilhada pelo favicon e pelo ícone vetorial `any` do manifesto.
- Integração: `app.html`, `manifest.webmanifest` e `sw.js` (`vetra-app-v19`). `assets/generate-pwa-icons.py` reproduz os PNGs.
- Evidências visuais: [ícone 512](../assets/icon-512.png) e [variante maskable 512](../assets/icon-512-maskable.png).

## Verificação

- Manifesto parseável como JSON; os cinco itens são PNG 192/512 ou SVG e todos os caminhos referenciados existem.
- PNGs raster com dimensões declaradas; inspecionadas visualmente as versões normal e maskable.
- `sw.js` usa cache novo e pré-carrega todos os novos assets. A ativação apaga apenas caches antigas com prefixo `vetra-app-`; não toca nos dados da aplicação.
- O Chrome bloqueou a abertura da origem local usada para conferir a prévia mobile de instalação. Portanto, a aparência dos arquivos está confirmada, mas a tela nativa de instalação mobile não foi verificada nesta sessão.

## Publicação

Autorizada pelo usuário em 06/12/2026. Commit de código `878d415` (`Add Vetra trail PWA icons`) enviado ao branch `main`, que publica no Cloudflare Pages. Em 06/12/2026, `/app.html`, `/manifest.webmanifest`, `/sw.js`, favicon SVG e os cinco PNG retornaram HTTP 200 em `https://vetrafit.com.br`. O manifesto servido lista os cinco ícones; o service worker servido informa `vetra-app-v19` e pré-carrega as variantes novas. Sem migração ou alteração intencional de dados.

A tela nativa de instalação mobile continua sem verificação visual: o Chrome bloqueou a origem de prévia local nesta sessão. Os arquivos raster foram inspecionados diretamente; isso não substitui a confirmação de instalação em navegador mobile.
