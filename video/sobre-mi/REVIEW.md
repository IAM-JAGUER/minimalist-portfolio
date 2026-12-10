# REVIEW — Sobre mí

## Llamadas creativas

- Capturas reales de los proyectos como héroe; cero UI inventada. El film va del montaje a tres casos y cierra con el stack y el mosaico de los 9 proyectos.
- Paleta exacta del portafolio (tema oscuro #020617, cian #06b6d4) y tarjeta final en el tema claro #f8fafc para que el logo IAM real se lea.
- Español, 32,5 s, 1920×1080 a 30 fps, sin audio y sin voz: pensado para el autoplay silencioso y en bucle del hero, en el lugar que ocupaba el logo (tarjeta 16:9 con controles).
- Variante en inglés en `video/sobre-mi-en` (`sobre-mi-en.mp4`); el toggle ES/EN del sitio cambia fuente, póster y aria-label.
- Storylines no construidas: "La línea de tiempo" y "Solo tipo" quedan en `STORYLINES.md` por si se quiere otra versión.

## Medido y mirado

- `hyperframes check`: lint, runtime, layout, motion, contraste y audio sin issues. Render final de 32,5 s (ES/EN) y póster extraído a los 5 s.
- Snapshots de las 8 escenas, los 7 empalmes y la hoja a 360 px; frames de revisión del MP4 final. ffprobe: H.264, 1920×1080, 30 fps, 32,5 s, sin pista de audio. El cambio ES/EN se probó con navegador: `src`, `poster` y `aria-label` cambian y el video vuelve a reproducirse.
- El sonido no existe por diseño; nadie lo escuchó porque no hay mezcla.
- `npm run build`: `astro check` 0 errores y `astro build` completo; el MP4 y el póster quedan en `dist/videos/`.

## Punto más débil

La captura de Comunidad Raid Dominion ya incluye texto promocional en español dentro de la imagen; convive con los rótulos del video, pero en la versión inglesa el contraste de idiomas se nota. El retrato del intro y del cierre refuerza la autoría; el fondo blanco se resolvió con marco y anillo cian.

## Notas de entrega

- El film se mantiene mudo por diseño para el autoplay del hero.
- Check final sin issues; render ES/EN de 32,5 s y póster extraído a los 5 s.
