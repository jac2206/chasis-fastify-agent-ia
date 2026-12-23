# Integración y despliegue continuo

**Estado actual:** `.github/workflows/ci_cd.yml` y `azure-pipelines.yml` están completamente comentados. Las etapas descritas abajo son la configuración conservada para una futura reactivación; no ejecutan pruebas, Sonar ni despliegues en su estado actual. La activación o configuración de la plataforma externa no se ha verificado.

GitHub Actions es el flujo principal previsto y Azure Pipelines el adicional. Los YAML son la fuente de verdad; actualiza este resumen cuando cambien.

## Tecnologías y comandos

- Runtime de CI: Node.js 24.
- Dependencias: `npm ci`.
- Cliente de base de datos: `npm run prisma:generate` genera Prisma Client antes de compilar o probar.
- Pruebas: `npm run test:coverage` ejecuta Vitest con cobertura V8.
- Compilación: `npm run build` ejecuta TypeScript (`tsc`).
- Biome: `npm run check` se ejecuta en Azure Pipelines, pero no en GitHub Actions. La validación de Prisma (`npm run prisma:validate`) sigue disponible localmente y no está configurada en las pipelines.
- Las pipelines no aplican migraciones de base de datos.

## Flujo principal: GitHub Actions

Archivo: `.github/workflows/ci_cd.yml`.

- Se activa con push a `master` y pull request hacia `develop` o `master`.
- Los trabajos se ejecutan en Ubuntu y siguen la secuencia `test` → `build` → `sonar`.
- `test` instala dependencias, genera Prisma Client y ejecuta cobertura; no ejecuta Biome.
- `build` vuelve a instalar dependencias, genera Prisma Client y compila.
- `sonar` vuelve a instalar dependencias, genera Prisma Client, ejecuta cobertura y llama a SonarQube Scan. Usa el secreto `TOKEN_SONAR` como `SONAR_TOKEN`.
- `deploy` depende de `sonar` y solo corre en push a `master`; instala Railway CLI y ejecuta `railway up --service chasis-fastify-agent-ia --ci` con el secreto `RAILWAY_TOKEN`.

## Flujo adicional: Azure Pipelines

Archivo: `azure-pipelines.yml`.

- Se activa con push a `master` y pull request hacia `develop` o `master`.
- Usa Ubuntu y Node.js 24. Las etapas declaradas son `Test` → `Build` → `Sonar` → `Deploy`.
- `Test` instala dependencias, ejecuta Biome, genera Prisma Client y ejecuta cobertura.
- `Build` instala dependencias, genera Prisma Client y compila.
- `Sonar` instala dependencias, genera Prisma Client y cobertura. El YAML contiene un comentario que indica que SonarCloud debe configurarse allí; no declara un paso de análisis.
- Al reactivarse, `Deploy` estaría condicionado a una ejecución CI exitosa en `master`; instalaría Railway CLI y ejecutaría `railway up --service chasis-fastify-agent-ia --ci` con `RAILWAY_TOKEN`.

## Diferencias que requieren verificación

- Ambas pipelines apuntan al servicio Railway `chasis-fastify-agent-ia`, igual que el nombre del paquete. El servicio y el proyecto Sonar deben existir en el destino; editar estos nombres no crea recursos remotos.
- La etapa `Sonar` de Azure no tiene configurado un análisis en el YAML actual, mientras que GitHub Actions sí invoca una acción de escaneo.
- La validacion de esquema Prisma (`npm run prisma:validate`) no es un control configurado en las pipelines.

## Límites operativos

- No ejecutes un despliegue para validar documentación o cambios locales.
- No apliques migraciones desde estas pipelines: los YAML inspeccionados no las ejecutan. Sigue el procedimiento operativo aprobado para cada entorno.
- Trata `TOKEN_SONAR` y `RAILWAY_TOKEN` como nombres de secretos; nunca imprimas ni solicites sus valores en logs o documentos.

## Independencia de las pruebas unitarias

Las pipelines conservan sus jobs y pasos originales, con el nombre de servicio
actualizado. Azure corrige únicamente la indentación del cierre de su condición
multilínea de despliegue, sin cambiarla. No incluyen Docker, Compose, PostgreSQL como servicio, artefactos
compartidos ni variables adicionales. Generar Prisma Client no abre una conexión
a una base; las pruebas unitarias utilizan dobles para persistencia y proveedores.
Las comprobaciones con PostgreSQL/modelos reales y la construcción local de una
imagen son actividades separadas, fuera de estos YAML.

Sonar utiliza `sonar-project.properties`, con la organización conservada y la
clave `jac2206_chasis-fastify-agent-ia`. No se crea un proyecto remoto al cambiar
esa propiedad. Se conservan `TOKEN_SONAR` y `RAILWAY_TOKEN` como secretos de CI.
