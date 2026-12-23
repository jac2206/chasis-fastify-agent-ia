# Estrategia de pruebas

## Niveles y fuentes

| Nivel | Objetivo | Herramientas |
| --- | --- | --- |
| Dominio y aplicación | Propiedad, reintento, idempotencia, timeout, orquestación y errores | Vitest y dobles tipados |
| Infraestructura | Mapeos Prisma, reserva/cierre, factories, SDK hooks y restricciones SQL | Vitest con borde simulado |
| HTTP | Rutas completas, Zod, JWT/scopes, cuerpos JSON, SSE y OpenAPI | app.inject |
| Integración real | Migraciones, locks PostgreSQL, proveedor IA, SQL/KB y proxy SSE | Entorno de pruebas explícitamente autorizado |

Cada criterio de una spec debe poder rastrearse a una prueba. En este chasis
priorizar sesiones ajenas, clave repetida, contenido cambiado, turno ocupado,
uso informado en fallos, respuesta bloqueada y recuperación tras timeout.
Conservar también las pruebas de usuarios, refresh de un solo uso y scopes.

## Comandos y límites

- `npm run test:run` ejecuta la suite una vez; `npm run test:coverage` es el
  comando de ambas pipelines. `npm run build` comprueba compilación.
- Para cambios Prisma, validar y generar sin conectarse a bases reales. No
  aplicar migraciones ni semillas como parte de esta verificación.
- Usar `DOTENV_CONFIG_PATH=__no_env_file__` para no cargar archivos de entorno.
- Tests unitarios no llaman modelos, Bedrock, embeddings ni PostgreSQL real.
  Sus resultados no demuestran compatibilidad externa ni concurrencia real.
- `npm run mutation` es una verificación específica, no rutinaria.

## Cobertura

`vitest.config.ts` y `sonar-project.properties` excluyen de cobertura el punto de
entrada `main.ts`, código generado, DTOs, interfaces y declaraciones de tipos.
Controladores, entidades, composición, configuración y logger con código ejecutable
permanecen en el alcance. Las exclusiones no sustituyen pruebas de comportamiento.
No excluir lógica para ocultar brechas ni perseguir un porcentaje aislado. Ver
[patrones](patterns.md) y la skill local
[vitest-backend](../skills/vitest-backend/SKILL.md).

Las pruebas actuales de ejecución y repositorios usan dobles. Antes de producción
comprobar dos peticiones simultáneas y expiración sobre PostgreSQL y el flujo de
pregunta con el proveedor seleccionado, según la
[guía operativa](../../docs/operations/puesta-en-marcha.md).

