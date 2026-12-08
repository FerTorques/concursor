# Reporte de BPs y Bibliotecas — Concursor vs dataset CRM (510)

Fecha: 2026-12-01

## Resumen
- Cargos en Supabase (`public.cargos`): **334**
- BPs distintas usadas en Concursor: **246**
- BPs que matchean con el dataset de 510 bibliotecas: **246 / 246 (100%)**
- BPs del dataset que todavía NO se usan (disponibles para futuros concursos): **264**
- BPs del seed local que NO existen en el dataset: **189, 102, 112**

## Conclusión clave
Todas las bibliotecas que usa el concurso actual tienen coordenadas.
El dataset de 510 cubre el 100% de lo cargado hoy y sirve de pool para
futuros concursos, pero **no debe atarse a las 246 actuales**: hay que
embeber las 510 y resolver por BP en tiempo de ejecución.

## BPs que matchean (246)
1, 4, 5, 8, 9, 10, 11, 13, 14, 15, 17, 18, 21, 23, 27, 28, 29, 30, 32, 33,
34, 36, 37, 39, 40, 43, 44, 45, 46, 47, 49, 51, 53, 54, 55, 56, 57, 58, 60,
61, 63, 65, 66, 68, 70, 73, 74, 75, 76, 77, 78, 80, 82, 83, 85, 86, 87, 91,
99, 105, 106, 118, 122, 125, 126, 128, 129, 130, 136, 137, 140, 143, 148, 151,
152, 155, 156, 157, 169, 172, 173, 175, 179, 180, 182, 194, 195, 199, 201, 202,
203, 204, 206, 208, 210, 215, 216, 218, 219, 220, 223, 224, 226, 229, 234, 236,
239, 240, 241, 242, 244, 245, 248, 249, 252, 254, 255, 256, 259, 260, 261, 264,
265, 266, 267, 268, 269, 273, 275, 277, 278, 280, 282, 284, 285, 287, 290, 292,
294, 297, 299, 300, 302, 303, 304, 306, 307, 308, 309, 310, 316, 317, 320, 321,
322, 328, 329, 330, 331, 333, 334, 335, 336, 337, 338, 339, 341, 347, 348, 352,
353, 354, 355, 357, 359, 360, 361, 364, 365, 366, 372, 375, 376, 381, 384, 388,
389, 392, 394, 395, 401, 403, 404, 405, 406, 407, 411, 413, 415, 420, 422, 428,
429, 430, 431, 434, 435, 438, 439, 441, 449, 450, 453, 455, 460, 461, 469, 476,
478, 484, 489, 490, 491, 494, 496, 497, 498, 499, 500, 507, 508, 518, 525, 531,
533, 538, 543, 545, 548, 600, 601, 602, 603, 604, 605, 606

## BPs sin match (0)
Ninguna de las BPs usadas actualmente queda sin coordenadas.

## BPs del seed local SIN coordenadas en el dataset
| BP | Nombre (seed) | Localidad | Estado |
|----|---------------|-----------|--------|
| 189 | B.P. N° 189 'Héroes de Malvinas' | Misión Nueva Pompeya | No existe en el dataset 510 |
| 102 | B.P. N° 102 'Domingo Faustino Sarmiento' | Charata | No existe en el dataset 510 |
| 112 | B.P. N° 112 | (seed) | No existe en el dataset 510 |

> El seed local no es la fuente real (Supabase sí). Igual conviene prever
> un fallback para BPs que no estén en el dataset.

## BPs del dataset no usadas aún (264)
2, 3, 6, 7, 12, 16, 19, 20, 22, 24, 26, 31, 35, 38, 41, 42, 48, 50, 52, 59,
62, 67, 71, 72, 79, 81, 84, 88, 89, 101, 108, 109, 110, 111, 113, 115, 116,
117, 119, 120, 121, 123, 124, 131, 132, 133, 134, 135, 138, 139, 141, 142, 144,
145, 149, 150, 154, 158, 159, 160, 161, 162, 163, 164, 165, 166, 168, 170, 171,
176, 178, 183, 184, 186, 190, 191, 198, 200, 205, 209, 211, 213, 221, 222, 227,
228, 232, 235, 237, 238, 243, 246, 250, 251, 257, 258, 263, 270, 271, 272, 274,
276, 279, 281, 286, 288, 289, 291, 293, 296, 298, 301, 305, 311, 312, 313, 314,
315, 318, 319, 323, 324, 325, 326, 327, 332, 340, 342, 343, 344, 345, 346, 349,
350, 351, 356, 358, 362, 363, 367, 369, 370, 371, 373, 374, 378, 379, 380, 382,
383, 385, 386, 387, 390, 391, 393, 396, 397, 398, 399, 400, 402, 408, 409, 410,
412, 414, 416, 417, 418, 419, 421, 423, 424, 425, 426, 427, 432, 433, 436, 437,
442, 443, 444, 445, 446, 447, 448, 451, 452, 454, 456, 457, 458, 459, 462, 463,
464, 465, 467, 468, 471, 472, 473, 474, 475, 477, 479, 480, 481, 482, 483, 485,
486, 487, 488, 493, 495, 501, 502, 503, 504, 505, 506, 509, 511, 512, 513, 514,
515, 516, 517, 519, 520, 521, 522, 523, 524, 526, 527, 528, 529, 530, 532, 534,
535, 536, 537, 539, 540, 541, 542, 544, 546, 547, 549, 550, 551, 552, 553, 554,
555, 556, 557

## Observaciones de calidad de datos
8 BPs tienen la misma biblioteca con variantes de localidad (no afecta el
match por BP, solo la muestra):
- 329: Pampa Del Infierno / Pampa del Infierno
- 140: Presidencia de la Plaza / Pres. de la Plaza
- 40 / 224 / 136: General José de San Martín / Gral. José de San Martín
- 401: Gral. Pinedo / General Pinedo
- 309: Presidencia Roca / Pres. Roca
- 348: Puerto Tirol - Col. Cruce Viejo / Puerto Tirol Cruce Viejo

## Implicancia para el plan de implementación
1. Embeber las **510** bibliotecas (no solo 246) en `bibliotecaCoords.js`,
   indexadas por BP normalizado (quitando ceros a la izquierda, tomando el
   primer número si viene tipo `025/026`).
2. En runtime, resolver `getBibliotecaCoords(cargo.bp)` para cualquier
   concurso/conjunto de datos que se cargue.
3. Fallback para BP fuera del dataset: coordenadas de la localidad o
   geocodificación Nominatim, y opción de carga manual.
4. No depender de la lista actual de Supabase: los datos de coordenadas son
   estáticos e independientes del concurso.
