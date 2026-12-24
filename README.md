# Acácia Floricultura · RNCWEB

[Loja](https://acacia-demo.rncwebb.workers.dev/) · [Gestão](https://acacia-demo.rncwebb.workers.dev/admin)

A página pública conserva as cores, o texto de abertura e o catálogo do projeto original. O painel tem navegação e arquivos próprios. O Worker atende HTML, CSS, módulos JavaScript e API na mesma origem. Não há biblioteca de execução no cliente.

## Operação

1. Entre em **Segurança** e altere a senha inicial. Há uma conta administrativa. A troca encerra todas as sessões.
2. Em **Setores**, confirme os dois telefones provisórios e os responsáveis com a proprietária. Cadastre DDD e número brasileiro, sem o código do país. Cestas e presentes e Administrativo e financeiro começam sem telefone. Não divulgue campanhas antes de validar destinatários, estoque, preços e fotos.
3. Em **Atendimento**, configure o WhatsApp principal. Em **Setores**, crie um setor com o mesmo nome da categoria e informe o responsável. Esse setor ativo tem prioridade sobre os vínculos individuais dos produtos: sem ele, o WhatsApp principal recebe pedidos e dúvidas. Sem WhatsApp principal configurado, os produtos de categorias sem setor correspondente mantêm o vínculo antigo. Alternativas específicas continuam disponíveis para ajuda manual.
4. Organize **Categorias** e **Setores** pelas setas. Categorias com produtos vinculados não podem ser excluídas até a reatribuição manual. Ao confirmar a exclusão de um setor, os produtos vinculados são transferidos automaticamente para o setor ativo da categoria ou para o WhatsApp principal, sem excluir produtos. Se necessário, o sistema cria apenas nesse momento um setor de vínculo Atendimento geral (principal), gerenciado por Atendimento. Sem destino válido, a exclusão é bloqueada. As alterações são atômicas; não há migração de cadastros na publicação. **Produtos** permite destacar, ocultar, definir promoções e anexar até seis fotos. A primeira é a capa. Consulte **Visão geral** para localizar setores sem atendimento.
5. Use **Copiar link** para campanhas. Exemplos de endereços válidos na carga inicial são [buquê](https://acacia-demo.rncwebb.workers.dev/?utm_source=instagram#produto/1) e [plantas](https://acacia-demo.rncwebb.workers.dev/?utm_source=whatsapp#categoria/plantas). Use utm_source antes do fragmento, por exemplo instagram, google, whatsapp ou anuncio.
6. Em **Configurações**, revise a saudação e copie para WhatsApp Business → Ferramentas comerciais → Mensagem de saudação somente com autorização da proprietária. O site não configura o aplicativo.

> Olá! Que bom receber você na Acácia 🌿 Conheça nosso catálogo em https://acacia-demo.rncwebb.workers.dev/ e conte como podemos ajudar.

O carrinho salva apenas IDs e quantidades no navegador. Dados de entrega, cartão e observações compõem a URL wa.me no dispositivo e podem ficar no histórico. O Worker recebe apenas itens para cotação. São até 99 unidades por item e 80 linhas por setor, sujeitos ao tamanho máximo de requisição e aos limites externos de link. Em pedidos longos, divida as mensagens. Frete, estoque e confirmação dependem do atendimento. O site não registra vendas.

### Dados e indicadores

O catálogo, os contatos e a configuração são compartilhados por D1. A vitrine consulta ao abrir, ao voltar à aba e a cada minuto em primeiro plano. Reabra ou recarregue o painel para receber edições de outra sessão. Vale a última gravação. Dados de demonstração alterados em navegadores antigos não são importados para a loja.

O painel conta sessões por identificador aleatório de aba, renovado após 30 minutos sem atividade. A taxa é a fração das sessões do período com clique em contato. Produtos mais abertos e categorias acessadas medem interesse por cliques. A busca textual não envia termos pessoais ao servidor. Origens são classes de referência ou campanha, sem armazenar URLs. Ausência de origem inclui acessos não identificáveis.

As datas usam UTC−3. A consulta permite até 100 dias inclusivos. Uma limpeza probabilística durante a coleta remove eventos com mais de 100 dias e sessões e limites expirados. O painel não gera visitas. A coleta ignora sessões administrativas válidas e alguns robôs, limita frequência e deduplica por sessão, tipo e item em intervalos de cinco segundos ou um minuto para pedidos iniciados. Bloqueadores e tráfego automatizado ainda podem afetar as contagens. Não há detecção de mensagem enviada, lida ou sem resposta.

## Desenvolvimento

Use Node.js 24 e npm. O servidor local inicia um banco e um bucket descartáveis. A senha aleatória de desenvolvimento aparece apenas no terminal local. Não redirecione essa saída para arquivos ou serviços de logs.

```sh
npm ci
npm run dev
```

Em outro terminal, execute os testes com navegadores instalados. Defina CHROME e EDGE com caminhos dos executáveis reais para distinguir os produtos. Sem esses caminhos o Playwright usaria Chromium nas duas variantes.

```sh
npm test
node tests/routing.js
node tests/sector-delete.js
npx playwright install chromium firefox webkit
CHROME=/caminho/do/chrome EDGE=/caminho/do/msedge npm run test:browser
```

Os testes HTTPS locais aceitam o certificado do Miniflare somente no contexto de teste. As imagens ficam em .local/shots ou SHOTS. A suíte intercepta wa.me. Não use o banco operacional nos testes.

## Cloudflare Workers, D1 e R2

- O Worker é acacia-demo com domínio workers.dev e data de compatibilidade 2026-04-01. O build reúne os recursos de public/ e worker.js em dist/worker.js. O hash CSP do CSS é recalculado a cada build.
- O vínculo DB aponta para acacia-db. Em banco **novo e vazio**, execute schema.sql e, se quiser os cadastros originais, seed.sql uma única vez pelo console D1 ou pela API autenticada. Não reaplique a carga na produção já configurada.
- O primeiro acesso requer uma linha em admin. Para uma nova instalação, use ferramenta privada fora do repositório com gerador seguro, salt individual aleatório de 24 bytes representado em hexadecimal, PBKDF2-HMAC-SHA256 com 100000 iterações, entrada UTF-8 do salt em hexadecimal e saída de 32 bytes em hexadecimal. Envie apenas salt e hash por parâmetros ao D1 em `INSERT INTO admin(id,salt,hash) VALUES(1,?,?)`. Não há cadastro público. Não publique arquivos de acesso.
- Depois da autorização de cobrança e da ativação do R2 na conta, crie um bucket privado, por exemplo acacia-fotos, e vincule-o como PHOTOS. Não ative exposição pública do bucket. Para publicação por script informe ACACIA_BUCKET com o nome, sem definir ACACIA_USE_D1_PHOTOS. Confirme **Configurações → R2** e teste envio e leitura. As fotos anteriores continuam acessíveis em D1. Não há migração automática.
- Sem PHOTOS, novas fotos usam temporariamente a tabela photos. As chaves são aleatórias e o Worker serve WebP. Desvincular uma foto não apaga o objeto armazenado. Verifique espaço, leituras e escritas no painel Cloudflare. Este modo é limitado pela capacidade do D1 e pelo custo de transferir BLOBs. Não remova um vínculo R2 que já contenha fotos em uso.
- Para republicar com recursos existentes, faça checkout limpo da revisão aprovada. Configure em ambiente privado CLOUDFLARE_ACCOUNT_ID, ACACIA_DATABASE_ID e CLOUDFLARE_API_TOKEN de escopo mínimo para publicação de Workers. Defina ACACIA_BUCKET ou, somente no modo provisório, ACACIA_USE_D1_PHOTOS=1. Execute `npm ci`, `npm test`, os testes de navegador e `npm run deploy`. Esse comando atualiza diretamente o Worker existente, substitui os vínculos declarados e não contrata recursos. Confira /, /admin e /api/catalog, autenticação e expiração da sessão após sair. Não coloque tokens em argumentos, arquivos versionados ou no frontend.

## Controles e limites

As rotas públicas de leitura são a vitrine, recursos estáticos, /api/catalog e imagens. POST /api/quote e /api/event são públicos e limitados. /api/login verifica a senha. /api/password exige sessão e senha atual. Demais rotas de gestão exigem sessão. A página de login é pública. Cookies são Secure, HttpOnly e SameSite Strict, válidos por oito horas. O D1 armazena o hash do token. Três erros bloqueiam novas tentativas dentro da janela de 15 minutos iniciada na primeira falha. Há ainda limite por origem de rede. Esse bloqueio global pode afetar a gestora durante tentativas de terceiros.

O Worker confere origem e cabeçalho próprio para escritas, parametriza os valores SQL, restringe tabelas, valida preços em centavos e verifica o setor e os itens antes de criar o link. A interface escapa texto e a CSP restringe recursos, formulários e enquadramento. O upload aceita no navegador JPEG, PNG ou WebP de até 12 MB e reduz a dimensão maior a 1440 px. O Worker verifica estrutura de WebP opaco, comprimento e dimensões até 1600 px e limita a 500000 bytes. A validação estrutural não é uma decodificação completa. A entrega usa URLs públicas compartilháveis. Envie apenas fotos destinadas à divulgação.

Não há backup, recuperação de dados, automação de WhatsApp ou confirmação de pagamento nesta etapa.
