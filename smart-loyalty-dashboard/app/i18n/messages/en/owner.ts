import type { Messages } from "../es";

export const auth: Messages["auth"] = {
  title: "Log in to your dashboard",
  loginError: "Couldn't sign in with Google. Please try again.",
  or: "or with your email",
  email: "Email",
  password: "Password",
  passwordHint: "At least 8 characters",
  signIn: "Log in",
  signingIn: "Logging in...",
  createAccount: "Create account",
  creating: "Creating account...",
  noAccount: "No account yet? Create one",
  haveAccount: "Already have an account? Log in",
  googleInApp: "Signed up with Google? Enter your email and tap \"Forgot my password\" to create a password and sign in to the app.",
  forgot: "I forgot my password",
  resetSent: "We sent you an email to change your password.",
  verifySent: "We sent you an email to confirm your address. Check your inbox (and spam).",
  fillBoth: "Enter your email and password.",
  invalidEmail: "That email isn't valid.",
  weakPassword: "The password needs at least 8 characters.",
  emailInUse: "That email already has an account. Log in with your password.",
  wrongPassword: "Wrong email or password.",
  tooMany: "Too many attempts. Wait a few minutes.",
  genericError: "Couldn't complete it. Please try again.",
  verifyTitle: "Confirm your email",
  verifyText: "We sent a link to {email}. Confirm it so you don't lose access to your account.",
  resend: "Resend email",
  resent: "Email sent again.",
};

export const signup: Messages["signup"] = {
  metaTitle: "Sign up your business · Smart Loyalty",
  metaDescription: "Create your account and try Smart Loyalty for free. No credit card.",
  eyebrow: "{days} days free · no card",
  title: "Sign up your business",
  lead: "In 10 minutes your QR is ready to put in front of your customers.",
  account: "Account:",
  name: "Business name",
  namePlaceholder: "Leo's Barbershop",
  type: "Type of business",
  owner: "Your name",
  phone: "WhatsApp",
  city: "City and country",
  cityPlaceholder: "Bangkok, Thailand",
  withEmail: "Continue with email and password",
  creating: "Creating your account...",
  start: "Start {days}-day trial",
  failed: "Couldn't complete sign-up",
  haveAccount: "Already have an account?",
  login: "Log in",
};

export const panel: Messages["panel"] = {
  metaTitle: "Dashboard · Smart Loyalty",
  tabs: {
    inicio: { label: "Home", description: "How your business did in the last 30 days." },
    mensajes: { label: "Messages", description: "Send or schedule promotions, opening hours and events." },
    resultados: { label: "Results", description: "What happened after each message: opens, coupons and customers who came back." },
    automatizaciones: { label: "Automations", description: "Messages that send themselves at the right moment." },
    tarjeta: { label: "Card", description: "Your card design and what it shows in Google Wallet and Apple Wallet." },
    recompensas: { label: "Rewards", description: "Rewards, staff scanner and reviews." },
    negocio: { label: "My business", description: "Name, type, language, logo, colors and your QR code." },
    clientes: { label: "Customers", description: "Who has your card: name, points, visits and contact." },
    plan: { label: "Plan", description: "Your Smart Loyalty subscription." },
  },
  sectionsLabel: "Dashboard sections",
  finishTitle: "Finish signing up",
  finishLead: "Fill in your business details to start your free trial.",
  finishCta: "Complete sign-up",
  cardDesign: "Card design",
  walletData: "Google Wallet and Apple Wallet details and buttons",
  businessData: "Business details",
  qrTitle: "Your QR code",
};

export const planBanner: Messages["planBanner"] = {
  expiredTitle: "Your plan isn't active.",
  expiredText: "Your customers still see their card and points still work, but you can't send notifications or use automations.",
  failedTitle: "The last PayPal payment failed.",
  failedText: "PayPal will retry it; please check your payment method.",
  trialOne: "1 day left in your free trial.",
  trialMany: "{days} days left in your free trial.",
  trialText: "Every feature is available.",
  activate: "Activate plan",
};

export const business: Messages["business"] = {
  name: "Business name",
  description: "Description (what you offer)",
  type: "Type of business",
  language: "Language of automatic messages",
  languageHint: "Birthday, “Almost there”, review request and Google Wallet and Apple Wallet texts.",
  logo: "Logo",
  changeLogo: "Change logo",
  uploadLogo: "Upload logo",
  buttonColor: "Button color",
  bgColor: "Background color",
  previewNote: "This is how your QR and promotion pages will look",
  previewButton: "Turn on notifications",
  nameRequired: "Enter your business name.",
  savedWallet: "Saved · {count} Wallet cards updated.",
  invalidImage: "Invalid image",
};

export const qr: Messages["qr"] = {
  hint: "Customers scan it to join, add to their card and get your promotions",
  download: "Download PNG",
  fileName: "smart-loyalty-qr.png",
};

export const labels: Messages["labels"] = {
  audiences: {
    all: "Everyone",
    frequent: "Frequent",
    inactive: "Inactive",
    near_reward: "Close to a reward",
    members: "Selected customers",
  },
  automatic: {
    review: "Review request (automatic)",
    near_reward: "Almost there (automatic)",
    birthday: "Birthday (automatic)",
    winback: "We miss you (automatic)",
  },
};

export const customers: Messages["customers"] = {
  search: "Search by name, code or email",
  count: "{count} customers",
  showing: "Showing {shown} of {count}",
  empty: "No customers yet. They show up here after scanning your QR.",
  noResults: "No customer matches your search.",
  noName: "No name",
  name: "Customer",
  points: "Points",
  visits: "Visits",
  lastVisit: "Last visit",
  contact: "Contact",
  never: "—",
  wallet: "Wallet",
  push: "Notifications",
  birthday: "Birthday {date}",
  loadError: "Couldn't load the customer list.",
  namesHint: "Customers enter their name on their card (your QR page).",
};

export const reviewQueue: Messages["reviewQueue"] = {
  "title": "Review surveys",
  "lead": "Surveys go out a few minutes after the purchase, when the send checker runs (about every 5 minutes).",
  "scheduled": "Scheduled",
  "none": "No surveys scheduled right now.",
  "sendsIn": "Goes out in {min} min",
  "late": "{min} min late · goes out on the next check",
  "retrying": "Retrying the send",
  "sent": "Recently sent",
  "noneSent": "No survey has been sent yet.",
  "reachedOne": "Reached 1 phone",
  "reachedMany": "Reached {count} phones",
  "wallet": "Saved on their Wallet card",
  "notReached": "Didn't reach any phone: we'll ask again on their next purchase",
  "refresh": "Refresh",
  "loadError": "Couldn't load the surveys."
};

export const appHome: Messages["appHome"] = {
  "metaTitle": "Smart Loyalty Business",
  "title": "Who are you?",
  "lead": "Choose how you'll use the app on this phone. You can change it later.",
  "owner": "I'm the owner",
  "ownerHint": "Dashboard, messages, stats and alerts for your business.",
  "staff": "I'm staff",
  "staffHint": "Scan cards, add points and redeem rewards.",
  "scanBusiness": "Scan the business QR",
  "scanBusinessHint": "Scan the counter QR or type the business code the owner gave you.",
  "businessCode": "Business code",
  "continue": "Continue",
  "invalidCode": "That isn't a Smart Loyalty QR or code.",
  "scanFailed": "Couldn't open the camera. Type the code.",
  "back": "Back",
  "change": "Switch owner / staff",
  "noAccount": "Don't have an account yet? Sign up at smartloyalty.app in your browser."
};
