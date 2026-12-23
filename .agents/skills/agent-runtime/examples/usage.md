# Guía de uso: agentes de aplicación

Instrucciones de la skill: [SKILL.md](../SKILL.md).

## Descripción

La skill guía la creación o modificación de agentes ejecutados por la API,
respetando el registro, las herramientas y las reglas del chasis.

## Contexto

Ejecuta la solicitud en la raíz de este repositorio. Reemplaza `<capacidad>`
por el comportamiento y las herramientas autorizadas para el agente.

## Prompt de ejemplo

```text
Usa agent-runtime para crear un agente que realice <capacidad> en este repositorio.
Regístralo y agrega pruebas y documentación pertinentes. No ejecutes migraciones
ni llames proveedores reales. Pregunta si faltan reglas de negocio decisivas.
```

## Resultado esperado

Un agente integrado con su configuración y pruebas pertinentes, o una pregunta
concreta si una regla decisiva no puede inferirse. No implica despliegue.

## Criterios de revisión

- El agente se registra con un ID estable y posee sus propias herramientas y hooks.
- La salida informa las comprobaciones reales y cualquier integración no ejecutada.

## Estado de ejecución

Escenario ilustrativo; no ejecutado como parte de la creación de esta skill.
