# Datópolis

**Convierte tu base de datos o tu Excel en una ciudad 3D. Los datos rotos están ardiendo.**

![Una ciudad 3D creada a partir de una base de datos: las manzanas son tablas, los edificios son columnas y los que tienen datos rotos están ardiendo](docs/city.webp)

[English](README.md) · [Instalar en cualquier agente](AGENTS.md)

Dile a tu agente *«convierte tienda.db en una ciudad de datos»* y tendrás un archivo HTML que puedes recorrer. Haz clic
en un problema: la cámara vuela hasta el edificio y te enseña **la consulta SQL que lo demuestra**. En una hoja de cálculo, también **las filas
que debes mirar**.

## Nada es decorado

| En la ciudad | En tus datos |
|---|---|
| Manzana | Tabla |
| Edificio | Columna |
| Altura | Valores distintos (escala logarítmica) |
| Ventanas encendidas | Datos rellenos. Las apagadas son datos que faltan |
| Calle con tráfico | Relación entre tablas |
| 🔥 Fuego y grietas | Referencias a registros que no existen, identificadores repetidos, posibles duplicados |
| Torre inclinada | Totales que no coinciden con la suma de sus líneas |
| Calle roja cortada | Relación con referencias rotas |

## Instalación

**Claude Code**

```
/plugin marketplace add luismgonzalezp/datopolis
/plugin install datopolis@datopolis
```

**Codex, Cursor, Gemini CLI y otros agentes**

```bash
npx skills add luismgonzalezp/datopolis
```

**Sin ningún agente** (Python 3.9 o superior, sin instalar nada más)

```bash
git clone https://github.com/luismgonzalezp/datopolis && cd datopolis
python demo/make_demo.py
python skills/datopolis/scripts/datopolis.py demo/shop.db --lang es -o ciudad.html
```

Lee SQLite, `.xlsx`, `.csv` y carpetas de `.csv`. Con PostgreSQL, MySQL u Oracle, exporta las tablas a CSV.

Las hojas de cálculo pueden estar como las escribe la gente: con títulos encima de la cabecera, una fila de total al final
o pestañas que no son listados. Te dice qué ha dejado fuera.

## Tus datos se quedan contigo

- El script abre los datos en **solo lectura** y no se conecta a internet. La página, tampoco.
- La página contiene nombres de tablas y columnas y hasta cinco identificadores de ejemplo por problema.
  Usa `--anonymous` antes de compartirla: oculta nombres, consultas, ejemplos y números de fila, pero los recuentos siguen a la vista.

## ¿Funciona?

La tienda de ejemplo tiene 55.000 registros inventados con errores puestos a propósito. Los
[tests](tests/test_datopolis.py) comprueban que el script encuentra exactamente esos, ni uno más ni uno menos, y que
todas las consultas se pueden ejecutar a mano.

**Límites.** Hace cinco comprobaciones: una ciudad sin fuegos no demuestra que los datos estén bien. Las relaciones que
la base de datos no declara se deducen por el nombre de las columnas, y se indica. Probada con un Excel de 135.000 filas
(unos 10 segundos), aún no con cientos de tablas ni con millones de registros. Si se equivoca con tus datos,
[abre una incidencia](https://github.com/luismgonzalezp/datopolis/issues).

## Por qué

Programé diez años en AS/400, donde un proceso que no cuadraba no estaba terminado. Un dato roto se ignora fácilmente
en un informe. Cuesta más ignorarlo cuando el edificio está ardiendo.

## Autor

**Luis González Peralta**: consultor certificado de Oracle, 13 certificaciones tecnológicas, formador en IA.

[luisgonzalezperalta.com](https://luisgonzalezperalta.com/) · También mía: [show-me-proof](https://github.com/luismgonzalezp/show-me-proof)

## Licencia

[MIT](LICENSE). La página incluye [three.js](https://threejs.org) (MIT). Su código está en `viewer/` y se regenera con `node viewer/build.mjs`.

---

⭐ Dale una estrella si tu base de datos tiene al menos un edificio ardiendo.
