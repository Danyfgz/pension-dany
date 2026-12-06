# Pensión Dany – estudio de pensión IMSS (Ley 73 · Ley 97 · Modalidad 40)

## Cómo obtener el APK (igual que tus otras apps)
1. Crea un repositorio nuevo en GitHub (cuenta Danyfgz) y sube TODO el contenido de esta carpeta
   (deben quedar en la raíz: `www/`, `android/`, `.github/`).
2. Entra a la pestaña **Actions** → **Compilar APK** → *Run workflow* (o se ejecuta solo al subir).
3. Al terminar (3-6 min) descarga el artefacto **PensionDany-apk**, descomprime e instala `app-debug.apk`
   en tu OPPO (permite "instalar apps desconocidas").
4. Si la compilación falla, mándame el log del paso que quedó en rojo y lo corrijo.

## Probar sin compilar
Abre `www/index.html` en el navegador de la computadora: es la misma app.

## Estructura
- `www/` app completa (HTML/JS). `www/js/engine.js` es el motor de cálculo; `www/js/xlsx-export.js` el Excel con dashboard.
- `android/` envoltorio nativo mínimo (WebView) que guarda el Excel en Descargas.
- `tests/` pruebas de validación contra tu constancia y el estudio de calculadorapension.mx.
