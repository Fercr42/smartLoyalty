// Textos del lado del dueño: acceso, registro, panel, plan, negocio y QR.

export const auth = {
  title: "Entra a tu panel",
  loginError: "No se pudo entrar con Google. Inténtalo de nuevo.",
  or: "o con tu correo",
  email: "Correo",
  password: "Contraseña",
  passwordHint: "Mínimo 8 caracteres",
  signIn: "Entrar",
  signingIn: "Entrando...",
  createAccount: "Crear cuenta",
  creating: "Creando cuenta...",
  noAccount: "¿No tienes cuenta? Crear una",
  haveAccount: "¿Ya tienes cuenta? Entrar",
  googleInApp: "¿Te registraste con Google? Escribe tu correo y toca \"Olvidé mi contraseña\" para crear una contraseña y entrar en la app.",
  forgot: "Olvidé mi contraseña",
  resetSent: "Te enviamos un correo para cambiar tu contraseña.",
  verifySent: "Te enviamos un correo para confirmar tu dirección. Revisa tu bandeja (y el spam).",
  fillBoth: "Escribe tu correo y tu contraseña.",
  invalidEmail: "Ese correo no es válido.",
  weakPassword: "La contraseña debe tener al menos 8 caracteres.",
  emailInUse: "Ese correo ya tiene cuenta. Entra con tu contraseña.",
  wrongPassword: "Correo o contraseña incorrectos.",
  tooMany: "Demasiados intentos. Espera unos minutos.",
  genericError: "No se pudo completar. Inténtalo de nuevo.",
  verifyTitle: "Confirma tu correo",
  verifyText: "Te enviamos un enlace a {email}. Confírmalo para no perder el acceso a tu cuenta.",
  resend: "Reenviar correo",
  resent: "Correo reenviado.",
};

export const signup = {
  metaTitle: "Registra tu negocio · Smart Loyalty",
  metaDescription: "Crea tu cuenta y prueba Smart Loyalty gratis. Sin tarjeta de crédito.",
  eyebrow: "{days} días gratis · sin tarjeta",
  title: "Registra tu negocio",
  lead: "En 10 minutos tienes tu QR listo para ponerlo a la vista de tus clientes.",
  account: "Cuenta:",
  name: "Nombre del negocio",
  namePlaceholder: "Barbería Leo",
  type: "Tipo de negocio",
  owner: "Tu nombre",
  phone: "WhatsApp",
  city: "Ciudad y país",
  cityPlaceholder: "San José, Costa Rica",
  withEmail: "Continuar con correo y contraseña",
  creating: "Creando tu cuenta...",
  start: "Empezar prueba de {days} días",
  failed: "No se pudo completar el registro",
  haveAccount: "¿Ya tienes cuenta?",
  login: "Entrar",
};

export const panel = {
  metaTitle: "Panel · Smart Loyalty",
  tabs: {
    inicio: { label: "Inicio", description: "Cómo le va a tu negocio en los últimos 30 días." },
    mensajes: { label: "Mensajes", description: "Envía o programa promociones, horarios y eventos." },
    resultados: { label: "Resultados", description: "Qué pasó después de cada mensaje: aperturas, cupones y clientes que volvieron." },
    automatizaciones: { label: "Automatizaciones", description: "Mensajes que se envían solos en el momento justo." },
    tarjeta: { label: "Tarjeta", description: "El diseño de tu tarjeta y lo que muestra en Google Wallet y Apple Wallet." },
    recompensas: { label: "Recompensas", description: "Premios, escáner de empleados y reseñas." },
    negocio: { label: "Mi negocio", description: "Nombre, tipo, idioma, logo, colores y tu código QR." },
    clientes: { label: "Clientes", description: "Quiénes tienen tu tarjeta: nombre, saldo, visitas y contacto." },
    plan: { label: "Plan", description: "Tu suscripción a Smart Loyalty." },
  },
  sectionsLabel: "Secciones del panel",
  finishTitle: "Termina tu registro",
  finishLead: "Completa los datos de tu negocio para empezar tu prueba gratis.",
  finishCta: "Completar registro",
  cardDesign: "Diseño de la tarjeta",
  walletData: "Datos y botones en Google Wallet y Apple Wallet",
  businessData: "Datos del negocio",
  qrTitle: "Tu código QR",
};

export const planBanner = {
  expiredTitle: "Tu plan no está activo.",
  expiredText: "Tus clientes siguen viendo su tarjeta y los puntos siguen funcionando, pero no puedes enviar notificaciones ni usar automatizaciones.",
  failedTitle: "El último cobro de PayPal falló.",
  failedText: "PayPal lo va a reintentar; revisa tu método de pago.",
  trialOne: "Te queda 1 día de prueba gratis.",
  trialMany: "Te quedan {days} días de prueba gratis.",
  trialText: "Todas las funciones están disponibles.",
  activate: "Activar plan",
};

export const business = {
  name: "Nombre del negocio",
  description: "Descripción (qué ofreces)",
  type: "Tipo de negocio",
  language: "Idioma de los mensajes automáticos",
  languageHint: "Cumpleaños, “ya casi”, pedido de reseña y textos de Google Wallet y Apple Wallet.",
  logo: "Logo",
  changeLogo: "Cambiar logo",
  uploadLogo: "Subir logo",
  buttonColor: "Color de botones",
  bgColor: "Color de fondo",
  previewNote: "Así se verá tu página del QR y de promociones",
  previewButton: "Activar notificaciones",
  nameRequired: "Escribe el nombre del negocio.",
  savedWallet: "Guardado · {count} tarjetas de Wallet actualizadas.",
  invalidImage: "Imagen inválida",
};

export const qr = {
  hint: "Tus clientes lo escanean para unirse, sumar en su tarjeta y recibir tus promociones",
  download: "Descargar PNG",
  fileName: "qr-smart-loyalty.png",
};

export const labels = {
  audiences: {
    all: "Todos",
    frequent: "Frecuentes",
    inactive: "Inactivos",
    near_reward: "Cerca de un premio",
    members: "Clientes elegidos",
  },
  automatic: {
    review: "Pedido de reseña (automático)",
    near_reward: "Ya casi (automático)",
    birthday: "Cumpleaños (automático)",
    winback: "Te extrañamos (automático)",
  },
};

export const customers = {
  search: "Buscar por nombre, código o correo",
  count: "{count} clientes",
  showing: "Mostrando {shown} de {count}",
  empty: "Aún no hay clientes. Aparecen aquí cuando escanean tu QR.",
  noResults: "Ningún cliente coincide con la búsqueda.",
  noName: "Sin nombre",
  name: "Cliente",
  points: "Puntos",
  visits: "Visitas",
  lastVisit: "Última visita",
  contact: "Contacto",
  never: "—",
  wallet: "Wallet",
  push: "Notificaciones",
  birthday: "Cumple {date}",
  loadError: "No se pudo cargar la lista de clientes.",
  namesHint: "Los clientes escriben su nombre en su tarjeta (página de tu QR).",
};

export const reviewQueue = {
  "title": "Encuestas de reseña",
  "lead": "Las encuestas salen unos minutos después de la compra, cuando corre el revisor de envíos (cada 5 minutos aproximadamente).",
  "scheduled": "Programadas",
  "none": "No hay encuestas programadas ahora.",
  "sendsIn": "Sale en {min} min",
  "late": "Atrasada {min} min · sale en la próxima revisión",
  "retrying": "Reintentando el envío",
  "sent": "Enviadas recientemente",
  "noneSent": "Todavía no se ha enviado ninguna encuesta.",
  "reachedOne": "Llegó a 1 celular",
  "reachedMany": "Llegó a {count} celulares",
  "wallet": "Quedó en su tarjeta de Wallet",
  "notReached": "No llegó a ningún celular: se volverá a pedir en su próxima compra",
  "refresh": "Actualizar",
  "loadError": "No se pudieron cargar las encuestas."
};

export const appHome = {
  "metaTitle": "Smart Loyalty Negocios",
  "title": "¿Quién eres?",
  "lead": "Elige cómo vas a usar la app en este celular. Puedes cambiarlo después.",
  "owner": "Soy el dueño",
  "ownerHint": "Panel, mensajes, estadísticas y avisos de tu negocio.",
  "staff": "Soy empleado",
  "staffHint": "Escanea tarjetas, suma puntos y canjea premios.",
  "scanBusiness": "Escanear el QR del negocio",
  "scanBusinessHint": "Escanea el QR del mostrador o escribe el código del negocio que te dio el dueño.",
  "businessCode": "Código del negocio",
  "continue": "Continuar",
  "invalidCode": "Ese no es un QR o código de Smart Loyalty.",
  "scanFailed": "No se pudo abrir la cámara. Escribe el código.",
  "back": "Volver",
  "change": "Cambiar dueño / empleado",
  "noAccount": "¿Aún no tienes cuenta? Regístrate en smartloyalty.app desde el navegador."
};
