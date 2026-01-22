# Plataforma SaaS Multi-Vertical (Psycho & Beauty)

Uma solução SaaS completa para gestão de negócios com duas verticais: **PsychoManager** para psicólogos e **BeautyBoss** para salões de beleza, ambas com agentes de IA integrados.

## 🏗️ Arquitetura

```
┌─────────────────────────────────────────────────────────────────┐
│                     CONTROL PLANE (Admin)                       │
│   • Gestão de Tenants • Pagamentos • Feature Flags              │
└─────────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┴─────────────────────┐
        ▼                                           ▼
┌───────────────────────┐               ┌───────────────────────┐
│    PSYCHOMANAGER      │               │      BEAUTYBOSS       │
│   (Saúde Mental)      │               │      (Beleza)         │
├───────────────────────┤               ├───────────────────────┤
│ • Gestão de Pacientes │               │ • Gestão de Clientes  │
│ • Prontuário Imutável │               │ • Agenda Inteligente  │
│ • Agendamento Sessões │               │ • Serviços & Preços   │
│ • IA: Secretária      │               │ • IA: Assistente      │
│   Clínica "Clara"     │               │   Trendy "Bella"      │
└───────────────────────┘               └───────────────────────┘
```

## 🚀 Quick Start

### Pré-requisitos

- Node.js 18+
- PostgreSQL 15+
- (Opcional) Chave API OpenAI para agentes de IA

### Instalação

```bash
# 1. Clonar o repositório
cd Projeto_SAAS

# 2. Instalar dependências do backend
cd backend
npm install

# 3. Configurar variáveis de ambiente
cp .env.example .env
# Editar .env com as suas configurações

# 4. Inicializar base de dados
npx prisma db push
npx prisma generate

# 5. Iniciar o servidor backend
npm run dev

# 6. Em outro terminal, instalar e iniciar o frontend
cd ../frontend
npm install
npm run dev
```

### URLs de Acesso

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:3000
- **Health Check:** http://localhost:3000/health

## 📁 Estrutura do Projeto

```
Projeto_SAAS/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma      # Schema da base de dados
│   └── src/
│       ├── config/            # Configurações
│       ├── middleware/        # Auth, Error handling
│       ├── modules/
│       │   ├── ai-agents/     # Agentes de IA
│       │   ├── beauty/        # Vertical BeautyBoss
│       │   ├── control-plane/ # Gestão SaaS
│       │   ├── messaging/     # WhatsApp/Telegram
│       │   └── psycho/        # Vertical PsychoManager
│       ├── observability/     # Logging, Tracing, Metrics
│       ├── routes/            # Rotas da API
│       └── server.js          # Entrada do servidor
│
└── frontend/
    └── src/
        ├── components/        # Componentes partilhados
        ├── modules/
        │   ├── beauty/        # Páginas BeautyBoss
        │   ├── control-plane/ # Páginas Admin
        │   └── psycho/        # Páginas PsychoManager
        ├── pages/             # Páginas gerais
        ├── services/          # API client, State management
        └── styles/            # CSS global
```

## 🔐 Funcionalidades Principais

### Control Plane (Admin)
- ✅ Provisionamento Zero-Touch de tenants
- ✅ Validação de CPF/CNPJ
- ✅ Kill Switch financeiro
- ✅ Feature Flags por tenant/vertical/plano

### PsychoManager (Psicologia)
- ✅ Gestão de pacientes
- ✅ Prontuário clínico imutável
- ✅ Agendamento de sessões
- ✅ Agente IA "Clara" - Secretária clínica
- ✅ Deteção de risco (suicídio/automutilação)
- ✅ Gestão de cobranças

### BeautyBoss (Beleza)
- ✅ Gestão de clientes
- ✅ Catálogo de serviços
- ✅ Agenda inteligente (cálculo de slots)
- ✅ Agente IA "Bella" - Assistente Trendy
- ✅ Processamento de imagens de referência
- ✅ Gestão de pagamentos

### Observabilidade
- ✅ Trace ID universal (X-Request-ID)
- ✅ Sanitização de logs (PII)
- ✅ Tracking de consumo de tokens IA
- ✅ Alertas de latência

## 📡 API Endpoints

### Admin API
```
POST /admin/v1/tenants/provision  # Criar novo tenant
GET  /admin/v1/tenants            # Listar tenants
GET  /admin/v1/tenants/:id        # Detalhes do tenant
POST /admin/v1/tenants/:id/suspend # Suspender tenant
```

### PsychoManager API
```
GET/POST    /api/v1/psycho/patients      # Pacientes
GET/PATCH   /api/v1/psycho/patients/:id
GET/POST    /api/v1/psycho/appointments  # Sessões
GET         /api/v1/psycho/appointments/today
POST        /api/v1/psycho/notes         # Prontuário
```

### BeautyBoss API
```
GET/POST    /api/v1/beauty/clients       # Clientes
GET/POST    /api/v1/beauty/services      # Serviços
GET/POST    /api/v1/beauty/appointments  # Agendamentos
GET         /api/v1/beauty/slots         # Horários disponíveis
```

## 🤖 Agentes de IA

### Clara (PsychoManager)
- Persona empática e profissional
- Agendamento e remarcação
- Cobranças e lembretes
- **Deteção de risco** com alertas imediatos
- Nunca fornece diagnósticos ou conselhos clínicos

### Bella (BeautyBoss)
- Persona informal e trendy 💇‍♀️
- Agendamento com cálculo automático de duração
- Processamento de fotos de referência
- Sugestões de serviços
- Cobranças simpáticas

## 🛡️ Segurança

- Autenticação JWT segregada por vertical
- Prontuários clínicos imutáveis
- Logs de auditoria com retenção de 20 anos
- Sanitização automática de PII em logs
- Feature Flags com override por tenant

## 📈 Roadmap

- [ ] Integração real com WhatsApp Business API
- [ ] Pagamentos via Stripe
- [ ] Relatórios e analytics
- [ ] App mobile (React Native)
- [ ] Multi-idioma

## 📄 Licença

MIT
