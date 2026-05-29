# Plataforma Interna de Propostas Comerciais

MVP local para organizar empresas, eventos, modelos, contrapartidas e propostas comerciais, com importacao de `.docx` e exportacao de propostas em Word editavel.

## Como rodar neste workspace

Use o Node empacotado pelo Codex:

```powershell
& 'C:\Users\JuliaAraújo\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' server.js
```

Depois acesse:

```text
http://localhost:4173/login
```

## Logins de teste

| Papel | Email | Senha |
| --- | --- | --- |
| Admin | admin@propostas.local | admin123 |
| Editor | editor@propostas.local | editor123 |
| Leitor | leitor@propostas.local | leitor123 |

## O que esta versao entrega

- Login com papeis Admin, Editor e Leitor.
- Dashboard com busca e filtros por empresa, evento, status e responsavel.
- Kanban operacional com etapas `Em confeccao`, `Proposta enviada`, `Em formalizacao`, `Em realizacao` e `Finalizado`.
- CRUD de empresas, eventos, modelos, contrapartidas e propostas.
- Importacao de documento Word de patrocinios para segmentar ano, acao/cota, valor e contrapartidas.
- Busca e filtro por ano para selecionar contrapartidas dentro da proposta.
- Editor interno para modelos e propostas.
- Variaveis de modelo como `{{empresa}}`, `{{evento}}`, `{{valor}}`, `{{data}}`, `{{local}}`, `{{responsavel}}` e `{{contrapartidas}}`.
- Endereco da empresa com a variavel `{{endereco}}`.
- Data da proposta por extenso em `{{data}}`, data do evento em `{{data_evento}}` e codigo de busca em `{{codigo}}`.
- Importacao simples de `.docx`, extraindo texto para o editor e preservando o arquivo original em `data/uploads`.
- Exportacao de proposta em `.docx`, preservando o Word importado quando houver arquivo original.
- Historico de versoes ao finalizar ou exportar proposta.

## Nota tecnica

Para manter o MVP executavel sem downloads externos, esta versao usa Node nativo, arquivos JSON e pacotes ja disponiveis no runtime do Codex. A camada de dados foi isolada em `server.js` para facilitar evolucao futura para PostgreSQL e Prisma.

## Publicacao para acesso remoto

Recomendacao atual para esta versao: Render Web Service com disco persistente.

Motivo: a plataforma nao e apenas uma pagina estatica. Ela precisa de servidor Node, login, banco JSON, historico, uploads de Word e geracao de `.docx`. GitHub Pages nao atende esse formato sozinho.

### Arquivos preparados para deploy

- `package.json`: declara `docx` e `jszip` para instalacao no servidor.
- `render.yaml`: configura o servico Node e um disco persistente em `/var/data`.
- `server.js`: aceita `PROPOSAL_DATA_DIR`, permitindo salvar `db.json` e uploads no disco persistente.
- `.gitignore`: evita subir `data/db.json` e `data/uploads`, que podem conter dados internos, senhas e modelos Word.

### Passo a passo sugerido

1. Criar um repositorio privado no GitHub.
2. Subir estes arquivos do projeto para o repositorio.
3. No Render, criar um novo Blueprint ou Web Service conectado ao repositorio.
4. Usar:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Environment variable: `PROPOSAL_DATA_DIR=/var/data`
   - Persistent Disk: mount path `/var/data`, tamanho inicial `1 GB`
5. Apos o deploy, acessar a URL gerada pelo Render.

### Sobre os dados atuais

Por seguranca, o banco local (`data/db.json`) e os documentos importados (`data/uploads`) nao devem ser publicados em repositorio publico. Se a equipe quiser levar os dados atuais para o servidor, suba o repositorio como privado e depois migre esses arquivos para o disco persistente do Render.

## Modelos Word

Para preservar melhor logo, cabecalho, rodape e assinaturas, suba o `.docx` original em Modelos. Se o proprio Word tiver variaveis como `{{empresa}}`, `{{endereco}}`, `{{data}}`, `{{codigo}}` e `{{contrapartidas}}`, o sistema substitui essas variaveis dentro do arquivo original. Se o arquivo Word for apenas um exemplo sem variaveis, o sistema usa a estrutura visual do arquivo, troca o corpo pelo conteudo editado da proposta e atualiza o codigo de busca no rodape.
