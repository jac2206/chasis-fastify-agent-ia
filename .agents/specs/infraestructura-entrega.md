# Infraestructura local y entrega del chasis de agentes

## Alcance autorizado

Preparar Compose con PostgreSQL 15 y pgvector, conservar las pipelines originales
cambiando el nombre de destino a `chasis-fastify-agent-ia` y mantener la estructura
y contenido vigente del README agregando agentes. La preparación efectiva de una
base queda para el inicio. Esta precisión reemplaza la ampliación anterior de CI.

## Comportamiento verificable

- La imagen PostgreSQL incluye los binarios de pgvector y conserva la versión
  mayor 15. La migración de conocimiento sigue siendo quien crea la extensión.
- Compose conserva el volumen existente; no borra datos, aplica migraciones ni
  carga semillas al arrancar. La API depende de `db` sin condición de salud;
  el orden de inicio no garantiza que PostgreSQL esté listo para conexiones.
- CI conserva jobs, pasos y condiciones originales: generación de Prisma,
  cobertura y compilación; Azure mantiene además Biome. No agrega validación de
  Compose, builds Docker, servicios PostgreSQL, artefactos ni variables nuevas.
- GitHub y Azure apuntan al servicio Railway `chasis-fastify-agent-ia`; Sonar
  conserva la organización y usa la clave del nuevo repositorio. Los secretos
  siguen inyectándose con los nombres originales.
- Ninguna pipeline ni el proceso de arranque ejecutan migraciones o semillas.
  Antes de publicar contra una base vacía se sigue el procedimiento documentado.
- README es la entrada; `docs/main.md` describe el backend implementado;
  `docs/use-case/` contiene los contratos y flujos; `.agents/` contiene reglas
  de trabajo y enlaza esas fuentes, sin duplicarlas.

## Verificación y límites

Para cambios de README y pipelines, comparar con los originales de Git, validar
YAML, referencias y codificación y comprobar que solo cambie el destino de los
YAML, salvo correcciones mínimas de sintaxis que preserven el flujo. No levantar
Docker/PostgreSQL ni ejecutar migraciones, semillas, reinicios,
eliminación de volúmenes o despliegues para verificar estos archivos.
