# Arquitectura del chasis Fastify Agent IA

## Alcance y estado de la evidencia

Este backend reutilizable ejecuta agentes con Strands 1.25, expone chats HTTP
con progreso SSE y guarda sesiones, ejecuciones y consumo en PostgreSQL. Su
agente de demostración responde preguntas sobre compras sintéticas; el chasis
puede ampliarse con otros agentes y casos de uso. No incluye frontend.

Esta revisión describe el código y configuración locales, consultados el 22 de
diciembre de 2026, sobre HEAD `a61ae2e` y un árbol con cambios sin confirmar.
Las migraciones, Compose y Dockerfile describen archivos, no prueban su aplicación
ni un despliegue. La arquitectura anterior describía una plataforma de lealtad
con microservicios y colas de otro dominio; se reemplaza por esta vista del chasis.

## Componentes y recorrido

La [vista Mermaid](component-diagram.mmd) y la [vista editable Draw.io](component-diagram.drawio)
representan los mismos componentes lógicos, sin asociarlos a una nube.

| Componente | Responsabilidad y evidencia |
| --- | --- |
| Cliente HTTP | Consume JSON o SSE; el frontend no está incluido. [Controller](../../src/infraestructure/controllers/v1/chat.controller.ts). |
| API Fastify | Validación, autenticación y rutas. [Servidor](../../src/server.ts), [controllers](../../src/infraestructure/controllers/v1/index.ts). |
| Casos de uso | `ChatUseCase` reserva turno, carga historial y coordina cierre; `ProcessBusinessQuestionUseCase` despacha. [Chat](../../src/application/use-cases/chat/chat.usecase.ts), [despacho](../../src/application/use-cases/agents/process-business-question.usecase.ts). |
| Runner y registro | Resuelven el agente por ID. [Runner](../../src/infraestructure/services/agent-runner.service.ts), [registro](../../src/infraestructure/agents/agent.registry.ts). |
| Agentes, hooks y tools | Cada agente elige modelo, prompt y herramientas. `execute_sql` y `search_kb` son opcionales según el agente y la configuración. [Agente principal](../../src/infraestructure/agents/insights-business.agent.ts). |
| PostgreSQL y pgvector | Chats, uso, cuentas, datos sintéticos y conocimiento vectorial configurado. [Modelos](../../prisma/models/), [repositorios](../../src/infraestructure/database/repositories/). |
| Proveedores externos | Modelos Bedrock, Gemini, OpenAI, Anthropic o Groq; conocimiento Bedrock o pgvector. La búsqueda pgvector usa embeddings OpenAI o Gemini. [Modelo](../../src/infraestructure/agents/models/model.factory.ts), [conocimiento](../../src/infraestructure/agents/knowledge/knowledge-search.ts). |

El chat actual pasa por `ProcessBusinessQuestionUseCase`, aun con otro `agentId`.
Otro caso de uso puede invocar el puerto del runner si se implementa; no recibe
automáticamente las garantías de sesión ni SSE. Ver [crear agentes](../agents/crear-agente.md).

## Datos, seguridad y operación

Los JWT y scopes protegen las rutas según su contrato; la propiedad se comprueba
para los chats. El progreso SSE no publica SQL ni argumentos de herramientas.
El índice parcial de ejecución activa está en una migración SQL; la reserva y
el cierre transaccional evitan solapar turnos por sesión. No hay una transacción
abierta durante la llamada al modelo. Consultar [ejecuciones](../data/executions.md)
y [autenticación](../data/usuarios-autenticacion.md).

Compose configura API, PostgreSQL con pgvector y utilidades Floci/SQS para
desarrollo local; el chat no usa una cola. La imagen Docker no ejecuta
migraciones ni semillas. Los pipelines están comentados. [Compose](../../docker-compose.yml),
[Dockerfile](../../Dockerfile), [operación](../operations/puesta-en-marcha.md).

## Propuesta AWS — no desplegada

El [candidato editable AWS](aws-infrastructure-candidate.drawio) propone un ALB que dirige
HTTPS a la aplicación en ECS/Fargate, PostgreSQL con pgvector en RDS y acceso
opcional a Bedrock; proveedores directos siguen externos. Secrets Manager y
CloudWatch son opciones propuestas para configuración sensible y observabilidad.
Cuenta, región, subredes, disponibilidad, costos y salida de red quedan por decidir.
No implica que estos recursos existan ni que el proyecto incluya IaC para crearlos.

El ALB admite servicios ECS y su tiempo de inactividad debe coordinarse con SSE
y los timeouts; RDS ofrece pgvector, sujeto a versión y permisos de extensión.
Fuentes: [balanceo ECS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-load-balancing.html),
[timeout del ALB](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html),
[pgvector en RDS](https://docs.aws.amazon.com/prescriptive-guidance/latest/choosing-an-aws-vector-database-for-rag-use-cases/vector-db-options.html).

Antes de desplegar: definir red y acceso a modelos, certificados, permisos IAM,
secretos, respaldos y restauración, migraciones, métricas, límites de costos y
pruebas reales de SSE, concurrencia y proveedores. El health actual no verifica
activamente la base. Ninguna de estas capacidades propuestas se considera validada.

## Evidencia y verificaciones de diagramas

Las conexiones muestran dependencias lógicas, no topología de producción.
La [vista interactiva Archify](component-archify.html) se generó desde su
[candidato](component-archify.candidate.json), con
[recibo de validación](component-archify.finalize-summary.json). Archify verificó
11 referencias en el commit indicado; los cambios de trabajo posteriores al commit
no quedan verificados por ese recibo. No se hizo revisión visual de los Draw.io.

La comprobación estructural general del diagrama de componentes y del candidato
AWS no encontró errores, aunque advierte de rutas automáticas no revisadas
visualmente. El documento y el diagrama no acreditan un despliegue.

### Candidato AWS con iconos oficiales

El [candidato editable](aws-infrastructure-candidate.drawio) conserva la misma
propuesta y añade SVG incrustados del [paquete oficial AWS del 31 de julio de 2026](https://d1.awsstatic.com/onedam/marketing-channels/website/public/shared/architecture-icon-release/Icon-package_07312026.5846e92413caa21490223536cc97f1269e44fa92.zip).
El exportador de Draw.io agotó 90 segundos al preparar la comparación visual con
el diagrama anterior, que ya no está en el árbol actual; no se afirma que el
candidato haya sido revisado visualmente. La revisión estructural general pasó sin
errores; advierte que las rutas automáticas necesitan revisión en el editor.
La comprobación específica AWS falla porque exige stencils nativos y no cuenta
los SVG oficiales incrustados como iconos AWS, aunque sí reconoce y valida sus
seis imágenes SVG. El mapeo del paquete es:

| Servicio propuesto | Archivo oficial SVG de 64 px |
| --- | --- |
| Application Load Balancer | `Arch_Elastic-Load-Balancing_64.svg` (categoría de balanceo) |
| Amazon ECS/Fargate | `Arch_Amazon-Elastic-Container-Service_64.svg` |
| Amazon RDS PostgreSQL | `Arch_Amazon-RDS_64.svg` |
| Amazon Bedrock | `Arch_Amazon-Bedrock_64.svg` |
| AWS Secrets Manager | `Arch_AWS-Secrets-Manager_64.svg` |
| Amazon CloudWatch | `Arch_Amazon-CloudWatch_64.svg` |

Los nombres son etiquetas editables separadas; el cliente usa la figura UML de
persona. La red de salida y los accesos privados siguen pendientes de diseño.
