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

seeds/business-data.json contiene ocho clientes y 33 compras: 2445000 COP y
325 USD por separado. npm run seed:business inserta o actualiza esos UUID en una transaccion,
usando DATABASE_URL del proceso. No crea usuarios de login, no borra otras
filas y no llama a proveedores IA. El usuario reportó haber probado el flujo en
su entorno local; el estado de otras bases no se ha verificado.
Antes de aplicar, revisar destino, permisos, respaldo y dependencias. Eliminar
las tablas para revertir perderia los datos de demostracion cargados.

En una base demo limpia, preguntas y resultados esperados:

- ¿Cuánto suman las compras por moneda? 2445000 COP y 325 USD; no sumarlos.
- ¿Quién compró más en alimentos en COP? Empate: Cliente Demo E y Cliente Demo H,
  con 120000 COP cada uno.
- ¿Cuántas compras hay? 33 transacciones entre ocho clientes.
- ¿Qué significa la categoría alimentos? Consultar los fragmentos de conocimiento
  después de cargar `seeds/knowledge.json` y configurar `search_kb`.

El script no elimina filas previas: estos totales solo aplican a una base demo
que no tenga transacciones adicionales. La semilla de conocimiento tiene ocho
fragmentos sintéticos con definiciones de categorías, monedas, fechas y clientes.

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
