# Cartão → Google Sheets (PWA Mobile-First)

Aplicativo **PWA (Progressive Web App)** mobile-first focado em **Android**, sem necessidade de Node.js, build ou APK: pronto para hospedar grátis em segundos e instalar na tela inicial do celular.

---

## Recursos incluídos

- **Formulário rápido para 1 mão só:**
  - **Valor (R$)** com máscara automática de moeda e teclado numérico.
  - **Descrição da despesa** (ex.: `Farmácia`, `Mercado`, `Prime video`, `Aluguel`).
  - **Data** preenchida com o dia de hoje + atalhos **Hoje / Ontem**.
  - **Cartão / Aba de destino** pré-configurados com as abas da planilha (`Itaú`, `BBrasil`, `Picpay`, `Caixa`, `Bradesco`, `MP`, `C&A`, `Despesas Fixas`, `Despesas Variáveis`) + cadastro rápido.
  - **Modalidade (`Crédito` / `Débito`)** e **Tipo (`À vista` / `Parcelado`)**:
    - Selecionar **Débito** trava automaticamente em **À vista**.
    - Selecionar **Crédito → Parcelado** exibe o seletor de parcelas (atalhos 2x–12x + até 48x) com cálculo automático do valor por parcela e distribuição automática nos meses seguintes do Dashboard.
  - **Para quem foi a compra (Responsável)** pré-configurado com `Alexandre` e `Paloma` + memorização automática de novos nomes.
  - **Divisão de pagamento (`1 pessoa só` / `Dividido`)**:
    - Divisão igualitária 50/50 lança automaticamente como `"Dividir"` no Dashboard; divisão desigual ou com 3+ pessoas lança 1 linha por pessoa com o valor exato.
- **Integração Gravação Dupla Inteligente com Google Sheets (`Code.gs` v2.0):**
  - Alimenta automaticamente a aba certa no bloco mensal correspondente (`Jan = A:D`, `Fev = F:I` ... `Dez = BD:BG`) sem precisar mexer nas fórmulas do `Dashboard`.
  - Mantém também o log completo (11 colunas) na aba `Registro_App`:
    `Data | Descrição | Cartão | Modalidade | Valor Total | Tipo (À vista/Parcelado) | Parcelas | Para Quem | Divisão | Detalhes da Divisão | Data/Hora do Registro`
  - Também suporta o modo `Tabela única` para outras planilhas simples e botão **Testar conexão** direto nas Configurações.
- **Histórico rápido + Fila offline:**
  - Cache local dos lançamentos com resumo do mês, busca, filtros e exportação CSV.
  - Se estiver sem internet, salva na **fila offline** e envia automaticamente assim que a conexão voltar (ou manualmente com 1 toque).
- **Visual moderno:** tema escuro / claro / automático seguindo o sistema do Android, botões grandes e vibração tátil suave.

---

## Passo 1 — Conectar sua planilha do Google Sheets (2 minutos)

1. Abra ou crie uma planilha no [Google Sheets](https://sheets.google.com).
2. No menu superior, clique em **Extensões → Apps Script** (ou acesse [script.google.com](https://script.google.com) se quiser um script independente para controlar várias planilhas).
3. Apague o conteúdo inicial do arquivo `Code.gs` e cole todo o código de [`google-apps-script/Code.gs`](./google-apps-script/Code.gs).
   - *(Opcional)* Se quiser proteção extra por senha, preencha `const SECRET_TOKEN = 'sua-senha';` no topo do script.
4. Salve (**Ctrl + S**).
5. Clique em **Implantar → Nova implantação**.
6. Clique no ícone de engrenagem ao lado de *Selecionar tipo* e escolha **App da Web**:
   - **Executar como:** `Eu`
   - **Quem pode acessar:** `Qualquer pessoa`
7. Clique em **Implantar**, autorize o acesso à sua conta Google e copie a **URL do app da Web** (termina em `/exec`).
8. Abra o app **Cartão → Sheets**, vá na aba **Ajustes**:
   - Cole a **URL do Apps Script** (e o token, se definiu).
   - *(Opcional)* Em **Planilha de destino ativa**, clique em **Editar** ou **Nova planilha** e cole o link ou ID de qualquer planilha sua do Google Drive + o nome da aba (padrão `Compras`).
   - Toque em **Testar conexão com a planilha** para confirmar!

---

## Passo 2 — Rodar e instalar no Android

### Opção A — Mais rápida e recomendada para instalar como PWA real (HTTPS grátis em 30 segundos)

O Android Chrome exige **HTTPS** para exibir o botão oficial **"Instalar aplicativo"** e ativar o modo offline (Service Worker). Como este projeto não precisa de build:

1. Acesse **[app.netlify.com/drop](https://app.netlify.com/drop)** no computador (não precisa configurar nada).
2. Arraste e solte a pasta `Resgistro de compras` inteira na página.
3. Em poucos segundos você receberá um link `https://...netlify.app`.
4. Abra esse link no **Google Chrome do seu Android**.
5. Toque no menu **`⋮` → Adicionar à tela inicial → Instalar** (ou use o botão **Instalar** que aparece na aba *Ajustes* do app).

*(Alternativas igualmente grátis e diretas: **GitHub Pages**, **Cloudflare Pages** ou **Vercel**.)*

### Opção B — Testar localmente no computador / Wi-Fi (sem instalar nada)

Na pasta `D:\PROJETOS DE AI\Resgistro de compras`, execute no PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File "D:\PROJETOS DE AI\Resgistro de compras\serve.ps1"
```

O script exibirá o endereço `http://localhost:8080` (para o PC) e o IP da sua rede Wi-Fi (`http://192.168.x.x:8080`) para abrir direto no navegador do celular na mesma rede.

---

## Estrutura do projeto

```text
Resgistro de compras/
├── index.html                    # Shell do aplicativo PWA
├── manifest.webmanifest          # Manifesto de instalação Android
├── sw.js                         # Service Worker (cache e modo offline)
├── serve.ps1                     # Servidor local zero-dependência (Windows)
├── icons/
│   ├── icon-192.png
│   └── icon-512.png
├── styles/
│   └── main.css                  # Design system mobile-first (Dark/Light/Auto)
├── google-apps-script/
│   └── Code.gs                   # Ponte Google Apps Script pronta para colar
└── src/
    ├── main.js                   # Inicialização, rotas, offline sync e tema
    ├── state/
    │   └── store.js              # Persistência local (cartões, pessoas, planilhas, histórico)
    ├── services/
    │   └── sheetsApi.js          # Comunicação CORS-safe com Google Apps Script
    ├── utils/
    │   ├── currency.js           # Máscara e formatação BRL + cálculos de divisão
    │   ├── date.js               # Datas no fuso local
    │   ├── sheetsUrl.js          # Extração automática de ID do Google Sheets
    │   ├── icons.js              # Ícones SVG embutidos (100% offline)
    │   └── appsScriptCode.js     # Cópia do Code.gs para copiar pelo app
    └── components/
        ├── header.js
        ├── bottomNav.js
        ├── toast.js
        ├── purchaseForm.js       # Formulário principal e regras condicionais
        ├── splitEditor.js        # Divisão de pagamento (R$ / %, igualitária editável)
        ├── historyView.js        # Histórico rápido, filtros, fila offline e CSV
        └── settingsView.js       # Planilhas, Apps Script, cartões, pessoas e tema
```
