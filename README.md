# Documentación oficial del API Gateway de Monolegal

Este repositorio contiene el sitio de documentación técnica de la API pública de **Monolegal** (`https://api.monolegal.co/v1`), construido con [Mintlify](https://mintlify.com) en español y alineado con el *Manual de colores de Monolegal*.

## Estructura del proyecto

- `docs.json`: manifiesto principal de navegación, identidad de marca, tipografía (`DM Sans`), modo claro estricto y configuración pública.
- `logo/Logo-monoleal-WEB.svg`: logotipo vectorial oficial de Monolegal para fondo claro (sin modificaciones).
- `estilos/monolegal.css`: tokens visuales del manual de marca (`#9AD306`, `#0088CC`, `#486907`, `#353535`, `#606060`, `#FFFFFF`).
- `index.mdx`: página de inicio y accesos rápidos.
- `primeros-pasos.mdx`, `autenticacion.mdx`, `procesos/vision-general.mdx`, `errores.mdx`: secciones principales del ciclo inicial.
- `guias/`: guías paso a paso de los flujos de integración.
- `referencia/`: referencia de la API organizada en los 10 grupos funcionales de la plataforma.
- `valores-fijos.mdx` y `registro-de-cambios.mdx`: catálogos de valores constantes e historial de cambios.
- `scripts/validar-sitio.mjs`: validador unitario determinista del contrato visual, navegación e higiene de contenido.

## Requisitos locales

- Node.js 20 o superior.

## Comandos de desarrollo y validación

Validar el contrato de marca, la integridad del logotipo y el árbol de navegación:

```bash
node scripts/validar-sitio.mjs
```

Validar el esquema y enlaces de Mintlify:

```bash
npx --yes mint validate
npx --yes mint broken-links
```

Levantar la vista previa local en `http://localhost:3000`:

```bash
npx --yes mint dev
```

## Soporte

Para consultas sobre el servicio o la integración, visita el [Centro de ayuda de Monolegal](https://helpcenter.monolegal.co).
