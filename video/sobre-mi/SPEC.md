# SPEC — Sobre mí (Ioan Andrés Muñoz)

GOAL: que quien llega al hero recuerde que Ioan construye productos completos y reales, y que contacte para su próximo proyecto.

OUTPUT: HyperFrames, 1920×1080, 30 fps, 32,5 s (975 frames). Pista musical «Signal», underscore cinematográfico/tech; el hero la reproduce con controles.

TIME: 30 fps · 975 frames.
- montaje 0,0–3,0
- intro 3,0–6,5
- AgendaYa 6,5–11,5
- LingoCraft 11,5–16,5
- Comunidad Raid Dominion 16,5–21,5
- CTA 21,5–25,0
- mosaico + números 25,0–28,5
- tarjeta final 28,5–32,5

LOOK:
- Suelo #020617; rejilla #06b6d4 al 6–8 % (líneas de 1 px cada 120 px, desvanecida en los bordes); viñeta negra al 20 %.
- Tinta #ffffff; secundario #cbd5e1; terciario #94a3b8.
- Acento único #22d3ee en eyebrows y una palabra; #06b6d4 para la franja/curtina; ámbar #f59e0b solo en los puntos del meta.
- Inter 900 para display, Inter 700/600 para cuerpo; tracking −0,04 em en nombres; eyebrows 22 px, mayúsculas, tracking 0,3 em.
- Tarjetas de proyecto: 1240×827 px (3:2, escala nativa de las capturas), radio 24 px, borde 1 px rgba(148,163,184,0.25), sombra 0 40px 100px rgba(0,0,0,0.55).
- Chips de tecnología con los colores del sitio: FE #7dd3fc, BE #6ee7b7, DB #c4b5fd, INF #fcd34d, PAY #67e8f9; fondo del color al 12 %, borde al 25 %.
- Tarjeta final: papel #f8fafc, tinta #0f172a, acento #0891b2, logo IAM real sobre papel.

OBJECTS: capturas reales de AgendaYa, LingoCraft, Comunidad Raid Dominion, Defensa de la Ciudadela, Silueta Pro, Ruleta de la Fortuna, Colmillo de Acero y Gestor de Estudiantes; retrato del autor en intro, CTA y tarjeta final; logo IAM; iconos GitHub y LinkedIn del sitio. Cero UI inventada.

SOUND: «Signal» (assets/audio/hero-theme.wav), 120 BPM, D menor con coda en F mayor. Base armónica estable: Dm–Bb–F–C (i–VI–III–VII), 4 s por acorde, bajo raíz-quinta cada 1 s y groove de medio tiempo sin reinicios. Tema de 8 compases (16 s) que se repite con octava; coda Bb–Gm–C–F (IV–ii–V–I) que resuelve en F a los 28,0 s. Pads de sierra cálidos, pluck FM tipo Rhodes, aire y reverb estéreo. Mezcla medida: −15,5 LUFS y −4,3 dBTP en el WAV y en el MP4 del hero.

MOTION:
- Entradas: expo.out/power4.out de 0,45–0,6 s; palabras con blur 8→0 px en 0,18 s, 0,07 s de separación; chips 0,06 s de stagger.
- Salidas: 0,4–0,5 s power3.in; nunca slide-stop-slide.
- Transiciones: zoom a la rejilla (montaje→intro), cortina cian vertical (intro→AgendaYa), fundido a suelo (AgendaYa→LingoCraft y CTA→mosaico), entrada lateral (LingoCraft), inundación cian (Comunidad Raid Dominion→CTA), inundación de papel (mosaico→final). Seis tipos, cada uno con causa en pantalla.
- Paneos Ken Burns de 1,00→1,04 sobre las capturas, nunca sobre un elemento con clip.

SHOTS:
- 0,0–0,75 AgendaYa a sangre, placa sólida con nombre y "SaaS de citas"; sans escala 1,05→1,00.
- 0,75–1,50 LingoCraft a sangre, placa "Aprendizaje de idiomas".
- 1,50–2,25 Defensa de la Ciudadela a sangre, placa "Tower defense en Canvas".
- 2,25–3,00 Comunidad Raid Dominion a sangre; a 2,55 el encuadre se acerca para entrar en la rejilla del intro.
- 3,00–6,50 intro: rejilla; eyebrow "SOBRE MÍ"; nombre en 3 palabras; rol en cian; meta "SaaS · multiusuario · despliegues"; retrato a la derecha; a 6,05 una cortina cian sube y llena el cuadro.
- 6,50–11,50 AgendaYa: la cortina sube y descubre tarjeta a la derecha (x 584, 1240×827) y columna de texto a la izquierda; nombre 92 px; línea "Citas, roles y chat en tiempo real"; chips React, TypeScript, Supabase; Ken Burns; salida fundida.
- 11,50–16,50 LingoCraft: tarjeta a la izquierda (x 96, 1180×787), texto a la derecha; línea "Idiomas con XP, roles y suscripciones"; chips React, Supabase, PayPal; salida fundida.
- 16,50–21,50 Comunidad Raid Dominion: tarjeta a la derecha; línea "Comunidad, Discord y streaming"; chips Discord, Twitch, YouTube; a 20,7 una inundación cian llena el cuadro.
- 21,50–25,00 CTA: la inundación cian se retira; retrato a la derecha; eyebrow "TRABAJEMOS JUNTOS"; claim "Hablemos de / tu proyecto" (120 px, "proyecto" en cian); línea "Respondo en menos de 24 horas."; pill cian "Contactarme"; línea "Disponible para nuevos proyectos"; salida a la izquierda. En inglés: "LET'S WORK TOGETHER", "Let's talk about / your project", "I reply within 24 hours.", "Contact me", "Available for new projects".
- 25,00–28,50 mosaico 3×3 a sangre con las 9 capturas; franja inferior con "1+ año de experiencia profesional · 9 proyectos reales"; a 28,1 el papel inunda desde abajo.
- 28,50–32,50 tarjeta final sobre papel: retrato circular, logo IAM, nombre, rol, barra cian, GitHub y LinkedIn, "Disponible para proyectos"; todo aterriza antes de 30,6 y sostiene hasta el final.

BANNED: fondo-void con elementos pequeños flotando; glow/neón/partículas; degradados púrpura-azul; papel crema + serif itálica + etiquetas mono numeradas; todo centrado y fundido a la vez; tarjetas flotantes en 3D; tres tarjetas en fila; título sobre captura atenuada; logo en la esquina; UI inventada; fechas inventadas; cualquier texto que se mueva después de aterrizar.

QA:
- 0,0: AgendaYa a sangre con placa legible (thumbnail).
- 1,5: Defensa con placa.
- 3,1: rejilla del intro sin la captura anterior.
- 5,0: nombre, rol y retrato legibles.
- 7,2: AgendaYa, tarjeta nítida y texto sin desbordar.
- 13,0: LingoCraft espejado.
- 18,5: Comunidad Raid Dominion.
- 22,5: CTA legible con retrato, claim y pill.
- 26,0: mosaico completo; 9 tiles sin huecos negros.
- 29,5: tarjeta final con retrato, logo y enlaces legibles.
- 32,0: último frame estable, sin cortes.
