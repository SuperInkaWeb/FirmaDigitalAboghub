# Firma App — Frontend

Página web de Firma App: iniciar sesión, verificar la identidad, firmar documentos PDF y comprobar firmas.

Backend: https://github.com/SuperInkaWeb/FirmaDigitalBackend

Producción: https://firma-digital-aboghub.vercel.app

## Tecnologías

Next.js 16 (React 19), TypeScript, Tailwind CSS 4, Auth0 y pdf.js.

## Instalación local

Necesita Node.js 20.9 o superior y el backend encendido.

```bash
git clone https://github.com/SuperInkaWeb/FirmaDigitalAboghub.git
cd FirmaDigitalAboghub
npm install
copy .env.example .env.local   # y completar los valores
npm run dev
```

Abrir http://localhost:3000

## Configuración (variables de entorno)

| Variable | Para qué |
|---|---|
| `NEXT_PUBLIC_API_URL` | Dirección del backend |
| `NEXT_PUBLIC_AUTH0_DOMAIN` | Dominio de Auth0 |
| `NEXT_PUBLIC_AUTH0_CLIENT_ID` | Client ID de Auth0 |

Estas variables son visibles en el navegador: no poner aquí claves secretas.

## Despliegue en Vercel, paso a paso

1. Publicar primero el backend y copiar su dirección.
2. En [Vercel](https://vercel.com): *Add New* → *Project* → elegir este repositorio.
3. Vercel reconoce Next.js solo. Agregar las tres variables de la tabla.
4. Pulsar *Deploy*.
5. Copiar la dirección que entrega Vercel.

El plan gratuito de Vercel es solo para uso personal; para una empresa corresponde el plan Pro.

## Conectar frontend y backend

1. En Vercel: `NEXT_PUBLIC_API_URL` = dirección del backend.
2. En el backend: `ORIGENES_PERMITIDOS` y `URL_PUBLICA` = dirección del frontend.
3. En Auth0: agregar la dirección del frontend en *Allowed Callback URLs*, *Allowed Logout URLs* y *Allowed Web Origins*.
4. Volver a publicar ambos (*Redeploy*) para que tomen los cambios.

Los cambios en variables `NEXT_PUBLIC_*` necesitan volver a publicar el frontend.

## Mantenimiento en producción

- Cada cambio subido a `main` se publica solo.
- Si falla, revisar *Deployments* en Vercel.
- El código QR de cada documento firmado apunta a la dirección de esta página: conviene no cambiarla.

## Pantallas

| Ruta | Qué hace |
|---|---|
| `/` | Inicio de sesión y firma de documentos |
| `/verificacion` | Fotos de documento y selfie |
| `/verificar` | Comprobar un PDF firmado |
| `/usuarios` | Usuarios registrados (administrador) |
