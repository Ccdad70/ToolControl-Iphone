# NÉVIX TV — Firebase, fase 1 (entorno aislado)

Esta aplicación **no sustituye la versión pública**. No modifica `nevix-web`, `nevix-api`, ToolControl, Stripe, Supabase ni los datos de usuarios existentes. El modo predeterminado usa exclusivamente el proyecto ficticio `demo-nevix-preview` y exige que tanto Auth como Firestore apunten a emuladores locales. No ejecutar un despliegue automático de esta carpeta.

## Implementado

* Alta con correo y contraseña de 12 caracteres como mínimo, confirmación de contraseña, envío/reenvío de verificación, recuperación y cierre de sesión mediante Firebase Auth.
* Perfil (nombre, apellido, cédula venezolana, teléfono venezolano y consentimiento) únicamente tras confirmar el correo. El servidor verifica el token de Firebase, su proyecto, emisor, estado de revocación y correo confirmado; no acepta roles, plan, UID ni identidad de usuario suministrados por el cliente. La validación es también del lado del servidor.
* Alta atómica del perfil y reserva única de cédula, con reintentos idempotentes. Documentos separados en `preview_nevix_profiles` y `preview_nevix_identity_index`. No almacenar ni registrar contraseñas, tokens, cédula o teléfono en logs. La API devuelve solo nombre/apellido, no la cédula ni el teléfono. El hash privado se usa solo como índice de unicidad (no es anonimización).
* Firestore cerrado para todos los clientes. Solo el servidor de pruebas accede por Admin SDK. No publicar estas reglas en un proyecto que contenga otras aplicaciones.
* La prueba no emite derechos de catálogo, no activa Free/Premium en la versión pública ni toca la facturación.

## Prueba local sin tocar cuentas reales

Requisitos: Node.js 22 o posterior, npm, Firebase CLI y el JDK necesario para la versión instalada del emulador de Firestore (consultar la documentación actual).

Desde esta carpeta:

```sh
npm ci
npm test
firebase emulators:start --project demo-nevix-preview --only auth,firestore
```

En otra terminal, desde esta carpeta:

```sh
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
PORT=8787 npm start
```

Abrir `http://127.0.0.1:8787`. Los enlaces de comprobación de correo y recuperación deben obtenerse del emulador Auth, no de un buzón real. Utilizar únicamente correos y perfiles ficticios; la pantalla confirma explícitamente que es una prueba.

Prueba manual completa: crear cuenta nueva, comprobar que no guarda datos sin verificación; confirmar correo; refrescar estado, completar perfil, cerrar sesión y volver a entrar; probar recuperación; intentar duplicar una cédula desde otro usuario; confirmar en Firestore que no se creó otro perfil y que las reglas rechazan accesos directos. Revisar que la cuenta original de NEVIX TV no se modificó.

## Modo de ensayo autorizado (no habilitado)

El código tiene una modalidad `NEVIX_FIREBASE_MODE=authorized-test` que exige origen HTTPS, proyecto exacto `nevix-tv-ea0af`, secreto `NEVIX_FIREBASE_SERVICE_ACCOUNT_JSON`, configuración web pública `NEVIX_FIREBASE_WEB_CONFIG` y una lista explícita `NEVIX_FIREBASE_TEST_EMAILS`. No generar, pegar ni guardar claves privadas en GitHub o en el chat. No activar esta modalidad hasta contar con una previsualización protegida, reglas verificadas, aprobación para crear cuentas de ensayo y un procedimiento para eliminar *solo* sus datos. La lista de correos restringe la API de perfil, no sustituye un control de acceso al proyecto de Firebase Auth; no exponer públicamente la previsualización. Asegurar también los dominios de retorno autorizados y el envío real de correo. El SDK web se carga con versión fijada desde el CDN oficial.

## Fases posteriores (bloquean el cambio público)

1. Completar pruebas de emuladores y de navegador, y después pruebas autorizadas en `nevix-tv-ea0af`. Verificar recepción de correos reales, plantillas, enlaces y cuotas.
2. Recuperar acceso al Supabase original; crear copia de seguridad verificable de usuarios, perfiles, derechos Premium y mapeos Stripe antes de cualquier traslado. Auditar duplicados. Determinar el método de importación compatible de credenciales o establecer recuperación de contraseña. No fusionar cuentas solo por correo sin verificación de titularidad. No copiar contraseñas en texto plano.
3. Implementar un puente de identidad auditado entre el identificador anterior y el UID Firebase; migrar perfiles y derechos con verificación por cuenta. Mantener privacidad, unicidad de cédulas, administrador autorizado y permisos de catálogo.
4. Adaptar todas las dependencias de Supabase en `nevix-web` y `nevix-api` (sesión, catálogo, administrador, miembros y Stripe). Habilitar derechos Premium únicamente tras confirmación de facturación del servidor. Mantener íntegro el catálogo y almacenamiento existentes.
5. Pruebas de regresión: acceso de usuarios antiguos, registro de nuevos, recuperación, administración, reproducción, contabilización de publicidad, Stripe y plan Premium, además de revisión de seguridad. Realizar transición reversible después de aprobación explícita. Mantener el branch `nevix-tv-live` como base hasta entonces.

Documentación oficial: https://firebase.google.com/docs/auth/web/password-auth ; https://firebase.google.com/docs/auth/admin/verify-id-tokens ; https://firebase.google.com/docs/emulator-suite/ .

## Verificación realizada el 29 de diciembre de 2026

* 10 pruebas unitarias pasaron. Se comprobó que los 13 archivos originales en la rama de migración coincidían exactamente con los archivos locales probados.
* 6 verificaciones adicionales pasaron contra Firebase Authentication Emulator y Cloud Firestore Emulator (CLI 14.17.0, Firestore Emulator 1.19.8, JDK 21, Node 24). No se usaron credenciales, datos ni proyectos reales. No se modificó VOYGO ni la rama de producción.
* El script `emulator-test.mjs` reproduce estas verificaciones: bloqueo del perfil sin correo confirmado, alta/confirmación e inicio de sesión, guardado/reintentos de perfil, rechazo de cédula duplicada, rechazo de acceso directo a Firestore y recuperación de contraseña conservando el perfil.

Para reproducir con Firebase CLI y JDK compatibles instalados, desde esta carpeta:

```sh
npm ci
npm test
firebase emulators:exec --project demo-nevix-preview --only auth,firestore 'node emulator-test.mjs'
```

**Límites de esta comprobación:** las seis pruebas son contra los emuladores reales, no contra los servicios cloud de NÉVIX. Aún no se ha comprobado la entrega de correo real, el frontend en un navegador ni el acceso al proyecto cloud. No está autorizada ni realizada la sustitución del backend de producción.

## Proyecto cloud nuevo, 29 de diciembre de 2026

El proyecto `nevix-tv-ea0af` fue creado en Firebase (Spark, USD 0), con proveedor correo/contraseña habilitado, Firestore Standard en `nam5` en modo producción cerrado y app web `NEVIX TV Web` registrada. El entorno autorizado sigue desactivado; faltan credenciales del servidor configuradas como secreto, control de acceso de staging, dominio autorizado y ensayo cloud real. No se ha recuperado ni migrado ningún usuario histórico; no modificar producción ni VOYGO.
