# Datos INVENTADOS para mirar el Inicio en local (solo base elevar_e2e). Nombres «Prueba …», correos @ejemplo.com.
import random
from datetime import timedelta, datetime, time
from decimal import Decimal
from django.conf import settings
assert settings.DATABASES["default"]["NAME"] == "elevar_e2e", "solo base local"
from django.utils import timezone
from zoneinfo import ZoneInfo
from leads.models import Lead, LeadSource, LeadStatus
from orders.models import AvisoCobro, Order, OrderItem, OrderStatus, PaymentMethod, TipoAvisoCobro
from catalog.models import Course, CourseSession, Modality, SessionStatus, WebinarRegistration
from panel import auditoria
from django.contrib.auth import get_user_model
AR = ZoneInfo("America/Argentina/Cordoba")
random.seed(7)
YA = Lead.objects.filter(email__startswith="semilla.").exclude(email__startswith="semilla.extra").exists()
u = get_user_model().objects.get(username="visor.local@ejemplo.com")
def _primera_tanda():
    hoy = timezone.localtime(timezone.now(), AR).date()
    fuentes = [s for s, _ in LeadSource.choices]
    leads = []
    for d in range(365):
        dia = hoy - timedelta(days=d)
        base = 1.2 + 1.6 * (1 - d / 365)  # viene creciendo
        if dia.weekday() >= 5: base *= 0.35
        for i in range(max(0, int(random.gauss(base, 1.2)))):
            hora = random.choice([9, 10, 10, 11, 11, 12, 14, 15, 15, 16, 17, 18, 20, 22])
            cuando = datetime.combine(dia, time(hora, random.randint(0, 59)), AR)
            estado = LeadStatus.NEW if d < 6 and random.random() < .7 else random.choice([s for s, _ in LeadStatus.choices])
            leads.append((Lead(name=f"Prueba Consulta {len(leads)+1}", email=f"semilla.{len(leads)+1}@ejemplo.com",
                               company=random.choice(["", "Laboratorio Prueba", "Lab Ficticio SA"]), source=random.choice(fuentes),
                               status=estado, subject="Consulta de prueba"), cuando))
    Lead.objects.bulk_create([l for l, _ in leads])
    for l, c in zip(Lead.objects.filter(email__startswith="semilla.").order_by("id"), [c for _, c in leads]):
        Lead.objects.filter(pk=l.pk).update(created_at=c)
    cursos = list(Course.objects.all()[:14])
    pesos = [3, 3, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1][:len(cursos)]
    n = 0
    for d in range(365):
        if random.random() > 0.22 + 0.2 * (1 - d / 365): continue
        dia = hoy - timedelta(days=d)
        cuando = datetime.combine(dia, time(random.randint(9, 21), random.randint(0, 59)), AR)
        curso = random.choices(cursos, weights=pesos)[0]; lugares = random.choice([1, 1, 1, 2, 3])
        usd = random.random() < .15
        precio = Decimal(random.choice(["180.00", "240.00"])) if usd else Decimal(random.choice(["48000.00", "65000.00", "92000.00"]))
        estado = OrderStatus.PAID if d < 10 and random.random() < .5 else OrderStatus.FULFILLED
        n += 1
        o = Order.objects.create(buyer_email=f"semilla.compra{n}@ejemplo.com", buyer_name=f"Prueba Comprador {n}", status=estado,
                                 subtotal=precio * lugares, total=precio * lugares, currency="USD" if usd else "ARS", paid_at=cuando)
        Order.objects.filter(pk=o.pk).update(created_at=cuando)
        OrderItem.objects.create(order=o, course=curso, title_snapshot=curso.title, unit_price=precio, quantity=lugares)
    web = Course.objects.filter(modality=Modality.WEBINAR).first() or cursos[0]
    for i, dias in enumerate([3, 9, 17]):
        s = CourseSession.objects.create(course=web, starts_at=timezone.now() + timedelta(days=dias), ends_at=timezone.now() + timedelta(days=dias, hours=2),
                                         status=SessionStatus.SCHEDULED, capacity=[60, 40, 80][i])
        for k in range([47, 12, 31][i]):
            WebinarRegistration.objects.create(session=s, name=f"Prueba Inscripta {i}-{k}", email=f"semilla.ins{i}-{k}@ejemplo.com")
    for accion, ent in [("consulta.estado", "lead"), ("orden.cumplida", "order"), ("curso.cambio", "course"), ("consulta.estado", "lead"), ("fecha.alta", "course_session")]:
        auditoria.registrar(actor=u, accion=accion, entidad=ent, entidad_id=1)
    print("sembrado:", len(leads), "consultas,", n, "compras")



# --- Segunda tanda (2026-11-24): lo que piden los tres pisos del Inicio. No se repite. ---
def _segunda_tanda():
    if Lead.objects.filter(email__startswith="semilla.extra").exists():
        print("segunda tanda ya sembrada"); return
    ahora = timezone.now()
    # Un pedido de arrepentimiento sin contestar, de hace 5 horas (vence en 19).
    a = Lead.objects.create(name="Prueba Arrepentimiento", email="semilla.extra.arrep@ejemplo.com",
                            source=LeadSource.ARREPENTIMIENTO, status=LeadStatus.NEW, subject="Arrepentimiento de prueba")
    Lead.objects.filter(pk=a.pk).update(created_at=ahora - timedelta(hours=5))
    # Compras que no se completaron: fallidas, canceladas y pendientes viejas.
    for k, (estado, horas) in enumerate([(OrderStatus.FAILED, 30), (OrderStatus.PENDING, 6), (OrderStatus.CANCELLED, 80),
                                         (OrderStatus.FAILED, 200), (OrderStatus.PENDING, 400), (OrderStatus.FAILED, 9)]):
        o = Order.objects.create(buyer_email=f"semilla.extra.intento{k}@ejemplo.com", buyer_name=f"Prueba Intento {k + 1}",
                                 status=estado, total=Decimal("65000.00"), subtotal=Decimal("65000.00"))
        Order.objects.filter(pk=o.pk).update(created_at=ahora - timedelta(hours=horas))
    # Las inscripciones al próximo webinar repartidas en los últimos 20 días, para el ritmo.
    prox = CourseSession.objects.filter(starts_at__gte=ahora, status=SessionStatus.SCHEDULED).order_by("starts_at").first()
    if prox:
        for k, r in enumerate(WebinarRegistration.objects.filter(session=prox).order_by("id")):
            WebinarRegistration.objects.filter(pk=r.pk).update(created_at=ahora - timedelta(days=20 - (k * 20) // 47, hours=k % 5))
    # Algunas inscriptas que después compraron (mismo correo, pago posterior).
    regs = list(WebinarRegistration.objects.filter(email__startswith="semilla.ins").order_by("id")[:9])
    curso = Course.objects.first()
    for r in regs:
        o = Order.objects.create(buyer_email=r.email, buyer_name=r.name, status=OrderStatus.FULFILLED,
                                 total=Decimal("65000.00"), subtotal=Decimal("65000.00"), paid_at=ahora - timedelta(hours=3))
        OrderItem.objects.create(order=o, course=curso, title_snapshot=curso.title, unit_price=Decimal("65000.00"), quantity=1)
    # Consultas contestadas desde el panel, para el tiempo de respuesta (la auditoría queda con la hora de ahora).
    for horas in (2, 3, 5, 8, 26, 40):
        lead = Lead.objects.create(name="Prueba Contestada", email=f"semilla.extra.resp{horas}@ejemplo.com",
                                   source=LeadSource.CONTACTO, status=LeadStatus.CONTACTED)
        Lead.objects.filter(pk=lead.pk).update(created_at=ahora - timedelta(hours=horas))
        auditoria.registrar(actor=u, accion="consulta.estado", entidad="lead", entidad_id=lead.pk)
    print("segunda tanda sembrada")


# --- Tercera tanda (2026-11-25): lo que pide Órdenes. Stripe en dólares, participantes, demoradas y devueltas. ---
def _tercera_tanda():
    if Order.objects.filter(buyer_email__startswith="semilla.orden").exists():
        print("tercera tanda ya sembrada"); return
    from orders.models import PaymentMethod
    ahora = timezone.now()
    cursos = list(Course.objects.all()[:4])
    filas = [
        # (nombre, medio, moneda, total, estado, horas desde el pago, devuelta, participantes)
        ("Prueba Stripe Uno", PaymentMethod.STRIPE, "USD", "180.00", OrderStatus.PAID, 3, False, 2),
        ("Prueba Demorada", PaymentMethod.MERCADOPAGO, "ARS", "96000.00", OrderStatus.PAID, 50, False, 1),
        ("Prueba Laboratorio Con Un Nombre Largo de Verdad SRL", PaymentMethod.MERCADOPAGO, "ARS", "144000.00", OrderStatus.PAID, 8, False, 3),
        ("Prueba Devuelta", PaymentMethod.MERCADOPAGO, "ARS", "48000.00", OrderStatus.PAID, 30, True, 1),
        ("Prueba Stripe Devuelta", PaymentMethod.STRIPE, "USD", "90.00", OrderStatus.FULFILLED, 120, True, 1),
        ("Prueba Cumplida Stripe", PaymentMethod.STRIPE, "USD", "90.00", OrderStatus.FULFILLED, 70, False, 1),
    ]
    for k, (nombre, medio, moneda, total, estado, horas, devuelta, gente) in enumerate(filas):
        pagada = ahora - timedelta(hours=horas)
        o = Order.objects.create(
            buyer_email=f"semilla.orden{k}@ejemplo.com", buyer_name=nombre, buyer_phone="3446000000", buyer_dni="30111222",
            buyer_company="Laboratorio Prueba" if k % 2 else "", status=estado, payment_method=medio, currency=moneda,
            total=Decimal(total), subtotal=Decimal(total), paid_at=pagada,
            fulfilled_at=pagada + timedelta(hours=2) if estado == OrderStatus.FULFILLED else None,
            refunded_at=pagada + timedelta(hours=5) if devuelta else None,
            mp_payment_id=f"pago-prueba-{k}" if medio == PaymentMethod.MERCADOPAGO else "",
            stripe_payment_intent_id=f"pi_prueba_{k}" if medio == PaymentMethod.STRIPE else "",
        )
        Order.objects.filter(pk=o.pk).update(created_at=pagada - timedelta(minutes=4))
        curso = cursos[k % len(cursos)]
        OrderItem.objects.create(order=o, course=curso, title_snapshot=curso.title, unit_price=Decimal(total) / gente, quantity=gente,
                                 attendees=[{"name": f"Prueba Participante {k}-{j + 1}", "email": f"semilla.orden{k}.p{j + 1}@ejemplo.com"} for j in range(gente)])
        if devuelta:
            auditoria.registrar(actor=None, accion="orden.devuelta", entidad="order", entidad_id=o.public_id,
                                detalle={"motivo": "refunded", "medio": medio, "pago": "prueba"})
    print("tercera tanda sembrada")


# --- Cuarta tanda (2026-11-25): lo que pide Inscripciones. Órdenes pagadas de cursos en vivo con su fecha y sus
# participantes: una fecha llena, una con un comprador que no cargó a su gente y una devuelta que no cuenta. ---
def _cuarta_tanda():
    if Order.objects.filter(buyer_email__startswith="semilla.vivo").exists():
        print("cuarta tanda ya sembrada"); return
    ahora = timezone.now()
    fechas = list(CourseSession.objects.filter(course__modality=Modality.LIVE, starts_at__gte=ahora, status=SessionStatus.SCHEDULED)
                  .select_related("course").order_by("starts_at")[:3])
    if len(fechas) < 3:
        print("cuarta tanda: faltan fechas en vivo"); return
    # (fecha, comprador, estado, lugares, participantes con nombre, devuelta, horas desde el pago)
    filas = [
        (0, "Prueba Laboratorio Norte", OrderStatus.FULFILLED, 2, 2, False, 200),
        (0, "Prueba Ana Vivo", OrderStatus.PAID, 2, 2, False, 20),
        (1, "Prueba Laboratorio Sur", OrderStatus.PAID, 3, 3, False, 60),
        (1, "Prueba Sin Participantes", OrderStatus.PAID, 2, 0, False, 10),
        (1, "Prueba Vivo Devuelta", OrderStatus.PAID, 1, 1, True, 90),
        (2, "Prueba María de los Ángeles Fernández Echeverría", OrderStatus.FULFILLED, 1, 1, False, 400),
    ]
    for k, (n, nombre, estado, lugares, nombrados, devuelta, horas) in enumerate(filas):
        f = fechas[n]
        pagada = ahora - timedelta(hours=horas)
        total = Decimal("48000.00") * lugares
        o = Order.objects.create(
            buyer_email=f"semilla.vivo{k}@ejemplo.com", buyer_name=nombre, buyer_phone="3446000000", status=estado,
            total=total, subtotal=total, paid_at=pagada, mp_payment_id=f"pago-vivo-{k}",
            fulfilled_at=pagada + timedelta(hours=2) if estado == OrderStatus.FULFILLED else None,
            refunded_at=pagada + timedelta(hours=5) if devuelta else None,
        )
        Order.objects.filter(pk=o.pk).update(created_at=pagada - timedelta(minutes=4))
        OrderItem.objects.create(
            order=o, course=f.course, session=f, title_snapshot=f.course.title, unit_price=Decimal("48000.00"), quantity=lugares,
            attendees=[{"name": f"Prueba Asistente {k}-{j + 1}", "email": f"semilla.vivo{k}.p{j + 1}@ejemplo.com"} for j in range(nombrados)],
        )
    # Los lugares ocupados, como los deja el aviso de pago (las devueltas los liberan). La primera queda llena.
    for n, f in enumerate(fechas):
        ocupados = sum(l for (m, _a, _b, l, _c, dev, _h) in filas if m == n and not dev)
        CourseSession.objects.filter(pk=f.pk).update(seats_taken=ocupados, capacity=ocupados if n == 0 else 20)
    print("cuarta tanda sembrada")


# --- Quinta tanda (2026-11-26): lo que pide Cursos. Dos borradores (uno con el título más largo que entra), un webinar
#     publicado sin fecha y un curso en dólares con etiqueta. Códigos SEM*. No se repite. ---
def _quinta_tanda():
    from catalog.models import Category, Course, Modality
    if Course.objects.filter(code__startswith="SEM").exists():
        print("quinta tanda ya sembrada"); return
    cat = Category.objects.order_by("order", "id").first()
    if cat is None:
        print("quinta tanda: no hay categorías"); return
    largo = ("Prueba de título largo: validación de métodos analíticos fisicoquímicos y microbiológicos en "
             "laboratorios de ensayo acreditados bajo la norma ISO/IEC 17025:2017, con ejercicios prácticos")[:200]
    cursos = [
        ("SEM1", "Prueba borrador sin ficha", Modality.ASYNC, False, "", "65000.00", None),
        ("SEM2", largo, Modality.LIVE, False, "NUEVO", "120000.00", "95.00"),
        ("SEM3", "Prueba webinar sin fecha", Modality.WEBINAR, True, "PROXIMO", "0.00", None),
        ("SEM4", "Prueba taller en dólares", Modality.WORKSHOP, True, "", "80000.00", "70.00"),
    ]
    for code, titulo, modalidad, publicado, etiqueta, precio, usd in cursos:
        Course.objects.create(
            code=code, title=titulo, slug=f"prueba-{code.lower()}", category=cat, modality=modalidad,
            is_published=publicado, badge=etiqueta, price=Decimal(precio), price_usd=Decimal(usd) if usd else None,
            summary="" if code == "SEM1" else "Resumen inventado para probar la tarjeta.", position=900,
        )
    print("quinta tanda sembrada")


# --- Sexta tanda (2026-11-27): avisos de cobro. Una orden por tipo (correos semilla.aviso*), un pago sin orden y una
#     fecha en vivo dentro de 2 días con lugares sin nombre. No se repite. ---
def _sexta_tanda():
    if Order.objects.filter(buyer_email__startswith="semilla.aviso").exists():
        print("sexta tanda ya sembrada"); return
    ahora = timezone.now()
    curso = Course.objects.filter(modality=Modality.LIVE, is_published=True).order_by("position", "id").first()
    if curso is None:
        print("sexta tanda: no hay cursos en vivo"); return
    T = TipoAvisoCobro
    # (tipo, comprador, estado, medio, moneda, horas atrás, detalle)
    filas = [
        (T.MONTO_DISTINTO, "Prueba Monto Distinto", OrderStatus.PENDING, PaymentMethod.MERCADOPAGO, "ARS", 30,
         {"cobrado": "4800.00", "moneda_cobrada": "ARS", "total": "48000.00", "moneda": "ARS"}),
        (T.SIN_LUGAR, "Prueba Sin Lugar", OrderStatus.PAID, PaymentMethod.MERCADOPAGO, "ARS", 5, None),
        (T.CONFIRMACION_FALLIDA, "Prueba Sin Confirmación", OrderStatus.PAID, PaymentMethod.STRIPE, "USD", 3,
         {"error": "RuntimeError"}),
        (T.ALERTA_FALLIDA, "Prueba Sin Aviso de Venta", OrderStatus.FULFILLED, PaymentMethod.MERCADOPAGO, "ARS", 50,
         {"error": "RuntimeError"}),
        (T.DEVOLUCION_PARCIAL, "Prueba Devolución Parcial", OrderStatus.FULFILLED, PaymentMethod.MERCADOPAGO, "ARS", 70,
         {"devuelto": "12000.00", "moneda": "ARS"}),
    ]
    fecha = CourseSession.objects.create(course=curso, starts_at=ahora + timedelta(days=2), ends_at=ahora + timedelta(days=2, hours=4),
                                         capacity=10, seats_taken=4)
    for k, (tipo, nombre, estado, medio, moneda, horas, detalle) in enumerate(filas):
        cuando = ahora - timedelta(hours=horas)
        total = Decimal("48000.00") if moneda == "ARS" else Decimal("60.00")
        pago = f"pago-aviso-{k}" if medio == PaymentMethod.MERCADOPAGO else f"pi_prueba_aviso_{k}"
        o = Order.objects.create(
            buyer_email=f"semilla.aviso{k}@ejemplo.com", buyer_name=nombre, buyer_phone="3446000000", status=estado,
            payment_method=medio, currency=moneda, total=total, subtotal=total,
            paid_at=cuando if estado != OrderStatus.PENDING else None,
            fulfilled_at=cuando + timedelta(hours=1) if estado == OrderStatus.FULFILLED else None,
            mp_payment_id=pago if medio == PaymentMethod.MERCADOPAGO else "",
            stripe_payment_intent_id=pago if medio == PaymentMethod.STRIPE else "",
        )
        Order.objects.filter(pk=o.pk).update(created_at=cuando - timedelta(minutes=3))
        OrderItem.objects.create(order=o, course=curso, session=fecha if tipo == T.SIN_LUGAR else None, title_snapshot=curso.title,
                                 unit_price=total, quantity=1,
                                 attendees=[{"name": nombre, "email": f"semilla.aviso{k}@ejemplo.com"}])
        if tipo == T.SIN_LUGAR:
            detalle = {"fecha": fecha.pk, "inicio": fecha.starts_at.isoformat(), "curso": curso.title, "lugares": 1,
                       "cupo": 10, "ocupados": 10}
        a = AvisoCobro.objects.create(tipo=tipo, order=o, medio=medio, pago=pago, detalle=detalle)
        AvisoCobro.objects.filter(pk=a.pk).update(created_at=cuando)
    a = AvisoCobro.objects.create(tipo=T.PAGO_SIN_ORDEN, medio=PaymentMethod.MERCADOPAGO, pago="pago-sin-orden-1",
                                  detalle={"estado": "approved", "referencia": "otra-cosa"})
    AvisoCobro.objects.filter(pk=a.pk).update(created_at=ahora - timedelta(hours=8))
    # Lugares sin nombre: compró 3 lugares para la fecha de pasado mañana y cargó un solo nombre.
    o = Order.objects.create(buyer_email="semilla.aviso.nombres@ejemplo.com", buyer_name="Prueba Faltan Nombres",
                             buyer_phone="3446000000", status=OrderStatus.PAID, total=Decimal("144000.00"),
                             subtotal=Decimal("144000.00"), paid_at=ahora - timedelta(hours=26), mp_payment_id="pago-nombres")
    OrderItem.objects.create(order=o, course=curso, session=fecha, title_snapshot=curso.title, unit_price=Decimal("48000.00"),
                             quantity=3, attendees=[{"name": "Prueba Una Persona", "email": "semilla.aviso.n1@ejemplo.com"}])
    print("sexta tanda sembrada")


# --- Séptima tanda (2026-11-27): lo que pide Cobros. Ventas a mano (correos semilla.mano*) en pesos y dólares, con
# total acordado, una anulada y una de hace dos meses. No pasan por el servicio: no reservan lugar ni mandan mail. ---
def _septima_tanda():
    if Order.objects.filter(buyer_email__startswith="semilla.mano").exists():
        print("séptima tanda ya sembrada"); return
    from orders.models import FormaManual
    ahora = timezone.now()
    cursos = list(Course.objects.filter(price__gt=0)[:3])
    filas = [
        # (nombre, empresa, forma, comprobante, moneda, total, motivo, días desde el cobro, anulada, lugares)
        ("Prueba Laboratorio Norte SA", "Laboratorio Norte", FormaManual.FACTURA, "FC-A 0003-00001245", "ARS", "250000.00", "Precio acordado con la empresa", 2, False, 3),
        ("Prueba Transferencia", "", FormaManual.TRANSFERENCIA, "TRF-889123", "ARS", "48000.00", "", 5, False, 1),
        ("Prueba Desde Chile", "", FormaManual.TRANSFERENCIA, "WIRE-5521", "USD", "120.00", "Pagó en dólares desde Chile", 9, False, 1),
        ("Prueba Cargada Dos Veces", "", FormaManual.EFECTIVO, "", "ARS", "48000.00", "", 3, True, 1),
        ("Prueba Mes Viejo", "Laboratorio Sur", FormaManual.TRANSFERENCIA, "TRF-700001", "ARS", "96000.00", "", 58, False, 2),
    ]
    for k, (nombre, empresa, forma, comprobante, moneda, total, motivo, dias, anulada, lugares) in enumerate(filas):
        cobro = ahora - timedelta(days=dias)
        curso = cursos[k % len(cursos)]
        o = Order.objects.create(
            buyer_email=f"semilla.mano{k}@ejemplo.com", buyer_name=nombre, buyer_company=empresa, status=OrderStatus.PAID,
            payment_method=PaymentMethod.MANUAL, currency=moneda, subtotal=Decimal(total), total=Decimal(total), paid_at=cobro,
            forma_manual=forma, comprobante=comprobante, motivo_precio=motivo, cargada_por=u,
            discount_label="Precio acordado" if motivo else "",
            refunded_at=cobro + timedelta(hours=1) if anulada else None,
            admin_notes="Venta anulada: se cargó dos veces (prueba)." if anulada else "",
        )
        Order.objects.filter(pk=o.pk).update(created_at=cobro + timedelta(minutes=10))
        OrderItem.objects.create(order=o, course=curso, title_snapshot=curso.title, unit_price=Decimal(total) / lugares, quantity=lugares)
        auditoria.registrar(actor=u, accion="venta.cargada", entidad="order", entidad_id=o.public_id,
                            detalle={"forma": forma, "moneda": moneda, "total": total, "lugares": lugares,
                                     "precio_acordado": bool(motivo), "confirmacion": False})
        if anulada:
            auditoria.registrar(actor=u, accion="venta.anulada", entidad="order", entidad_id=o.public_id,
                                detalle={"moneda": moneda, "total": total, "largo_nota": 27})
    print("séptima tanda sembrada")


# --- Octava tanda (2026-11-30): varios encuentros por edición (D-013). Un curso en vivo publicado (SEM5) con una
#     fecha de 4 encuentros que empieza en 10 días y una compra pagada de esa fecha (semilla.encuentros@). No se repite. ---
def _octava_tanda():
    from catalog.models import Category, CourseMeeting
    if Course.objects.filter(code="SEM5").exists():
        print("octava tanda ya sembrada"); return
    cat = Category.objects.order_by("order", "id").first()
    if cat is None:
        print("octava tanda: no hay categorías"); return
    curso = Course.objects.create(
        code="SEM5", title="Prueba curso en varios encuentros", slug="prueba-sem5", category=cat, modality=Modality.LIVE,
        is_published=True, price=Decimal("90000.00"), price_usd=Decimal("80.00"), position=900, code_suffix="DIC/26",
        summary="Resumen inventado para probar una cursada en varios días.",
        syllabus=["MÓDULO 1 | Prueba de tema uno", "MÓDULO 2 | Prueba de tema dos"],
        objectives="Probar la ficha con encuentros\nVer el período en el carrito",
    )
    hoy = timezone.localtime(timezone.now(), AR).date()
    dias = [hoy + timedelta(days=d) for d in (10, 12, 17, 19)]
    encuentros = [(datetime.combine(d, time(18, 0), AR), datetime.combine(d, time(21, 0), AR)) for d in dias]
    fecha = CourseSession.objects.create(course=curso, starts_at=encuentros[0][0], ends_at=encuentros[-1][1], capacity=20)
    CourseMeeting.objects.bulk_create(CourseMeeting(session=fecha, starts_at=a, ends_at=b) for a, b in encuentros)
    orden = Order.objects.create(
        buyer_email="semilla.encuentros@ejemplo.com", buyer_name="Prueba Encuentros", status=OrderStatus.PAID,
        currency="ARS", subtotal=curso.price, total=curso.price, payment_method=PaymentMethod.MERCADOPAGO,
        paid_at=timezone.now(),
    )
    OrderItem.objects.create(order=orden, course=curso, session=fecha, title_snapshot=curso.title, unit_price=curso.price,
                             quantity=1, attendees=[{"name": "Prueba Encuentros", "email": "semilla.encuentros@ejemplo.com"}])
    CourseSession.objects.filter(pk=fecha.pk).update(seats_taken=1)
    Course.objects.filter(pk=curso.pk).update(seats_taken=1)
    print(f"octava tanda sembrada: curso {curso.pk}, fecha {fecha.pk}, orden {orden.public_id}")


# --- Novena tanda (2026-11-30): contenido propio del curso (D-014). Un asincrónico publicado (SEM6) con «Qué incluye»,
#     certificado y formas de pago propios, y otro (SEM7) que no da certificado. No se repite. ---
def _novena_tanda():
    from catalog.models import Category
    if Course.objects.filter(code="SEM6").exists():
        print("novena tanda ya sembrada"); return
    cat = Category.objects.order_by("order", "id").first()
    if cat is None:
        print("novena tanda: no hay categorías"); return
    comun = dict(category=cat, modality=Modality.ASYNC, is_published=True, price=Decimal("55000.00"), position=900,
                 summary="Resumen inventado para probar el contenido propio.", duration_hours=6,
                 syllabus=["Prueba de tema uno", "Prueba de tema dos"])
    Course.objects.create(
        code="SEM6", title="Prueba curso con contenido propio", slug="prueba-sem6", **comun,
        includes=["Prueba: guía práctica en pdf.", "Prueba: dos clases de consulta en vivo."],
        certificate={"intro": "Se otorga un certificado:", "tiers": [{"name": "De asistencia", "rule": "con el 80 % de las actividades hechas"}]},
        payment=[{"region": "Para Argentina", "methods": ["Mercado Pago"]}, {"region": "Empresas", "methods": ["Factura a empresa"]}],
    )
    Course.objects.create(code="SEM7", title="Prueba curso sin certificado", slug="prueba-sem7", **comun,
                          certificate={"intro": "", "tiers": []})
    print("novena tanda sembrada: SEM6 y SEM7")


if YA:
    print("primera tanda ya sembrada")
else:
    _primera_tanda()
_segunda_tanda()
_tercera_tanda()
_cuarta_tanda()
_quinta_tanda()
_sexta_tanda()
_septima_tanda()
_octava_tanda()
_novena_tanda()
