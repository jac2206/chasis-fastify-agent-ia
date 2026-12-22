# Especificaciones SDD

Definen comportamiento aceptado antes de implementar cambios. La documentación
del backend implementado se mantiene en [docs/main.md](../../docs/main.md);
una spec histórica no demuestra que su contrato siga vigente. Al detectar una
diferencia, identificar el cambio posterior y conservar su trazabilidad.

| Documento | Alcance |
| --- | --- |
| [Chats y agentes](chats-agentes.md) | Sesiones, modelos, tools, SSE, ejecución e idempotencia |
| [Infraestructura y entrega](infraestructura-entrega.md) | Compose con pgvector y pipelines; preparación diferida de la base |
| [Auth](auth.spec.md) | Índice de autenticación y decisiones pendientes |
| [Módulo auth](auth-module.md) | Contratos de usuarios y clientes técnicos |
| [Refresh token](refresh-token.md) | Diseño del intercambio de sesiones; contrastar con hardening vigente |
| [Hardening](chasis-hardening.md) | Scopes, paginación, sesiones; sección PokeAPI histórica y retirada |
| [Migración Fastify](fastify-migration.md) | Cambio histórico del servidor HTTP; nombre health actualizado después |
| [Lealtad](rewards-loyalty-reference.spec.md) | Propuesta de otro dominio, fuera del chasis de agentes |
| [Plantilla](spec.template.md) | Base para especificar una capacidad nueva |

Cada cambio de negocio requiere una spec previa. Reutilizar la estructura
existente y nombres de la capacidad; no introducir reglas monetarias, estados,
retención o permisos sin una decisión explícita. No ejecutar migraciones o
semillas para comprobar una spec documental.

