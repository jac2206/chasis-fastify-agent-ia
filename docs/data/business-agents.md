# InsightsBusinessAgent

El agente principal business-question recibe la pregunta, usa execute_sql para
obtener los datos y devuelve una respuesta en lenguaje natural en message.
ProcessBusinessQuestionUseCase despacha al runner; ChatUseCase conserva la
propiedad de la sesion, consulta el historial y persiste pregunta, respuesta y
tokens. No hay agentes separados para chat general, SQL o resumen de negocio.

La propiedad definition del agente declara tools, hooks y guardrails.
Actualmente selecciona execute_sql y search_kb; esta ultima solo se construye
si KNOWLEDGE_PROVIDER esta configurado. La validacion de salidas es estructurada.
Los prompts y las descripciones de herramientas estan en espanol.

AGENT_PROVIDER y AGENT_MODEL seleccionan el modelo principal. business-question
es el agente predeterminado; AGENT_ID puede seleccionar otro agente registrado.
Los endpoints HTTP y SSE conservan su contrato y aceptan agentId opcional.

## Datos sinteticos

La migracion 20261221220000_agent_demo crea tablas independientes de login y chats.

```mermaid
erDiagram
  customers ||--o{ transactions : realiza
  customers {
    uuid id PK
    varchar name
    varchar city
  }
  transactions {
    uuid id PK
    uuid customer_id FK
    numeric amount
    varchar currency
    varchar category
    timestamptz occurred_at
  }
```

Diccionario: id es UUID estable; name (120) y city (100) describen clientes
ficticios. customer_id referencia al cliente y restringe su borrado si tiene
compras. amount es NUMERIC(14,2) positivo; currency tiene hasta 3 caracteres;
category (80) clasifica la compra y occurred_at representa un instante con zona.
Todos los campos son obligatorios. Hay un indice por cliente y fecha.
El diagrama no se ha renderizado y no se ha medido el rendimiento del indice.

seeds/business-data.json contiene dos clientes y tres compras: 250000 COP en
total. npm run seed:business inserta o actualiza esos UUID en una transaccion,
usando DATABASE_URL del proceso. No crea usuarios de login, no borra otras
filas y no llama a proveedores IA. Migracion y semilla no se han ejecutado.
Antes de aplicar, revisar destino, permisos, respaldo y dependencias. Eliminar
las tablas para revertir perderia los datos de demostracion cargados.

Preguntas de prueba: Cuanto suman las compras por moneda? Que cliente tiene
el mayor total? Cuanto se compro en alimentos por ciudad?

## Limites de execute_sql

Un analizador valida un solo SELECT y reconstruye el SQL desde un AST
restringido. Solo permite agent_demo.customers y agent_demo.transactions,
joins, filtros y agregaciones con funciones conocidas. Rechaza CTEs,
subconsultas, escrituras, funciones arbitrarias y tablas de login o chats.
Ejecuta en transaccion de solo lectura, search_path pg_catalog, timeout de
sentencia de 3 segundos y maximo 100 filas. Consultas con mas grupos pueden
truncarse; se deben usar agregaciones y limites apropiados a la pregunta.
Los datos demo se comparten entre usuarios autenticados y deben ser sinteticos.
El agente utiliza este repositorio y validacion en cada llamada a execute_sql.
No se registra SQL ni filas completas en logs. El consumo de cada agente
se agrega al intercambio; valores desconocidos se conservan como null.
