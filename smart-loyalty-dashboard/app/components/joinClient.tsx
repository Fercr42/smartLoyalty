"use client";
import { useCallback, useEffect, useState } from "react";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { QRCodeSVG } from "qrcode.react";
import { app, db } from "../firebase/config";
import { DEFAULT_BG, DEFAULT_BRAND, safeColor, textOn } from "../lib/colors";
import { formatDay } from "../lib/format";
import { getMemberId, memberIdFromUrl, setMemberId } from "../lib/member-id";
import ProtectCard from "./protectCard";
import { LanguageSwitcher, useI18n } from "../i18n/client";
import { cardImageVersion } from "../lib/card-version";
import { NAME_MAX } from "../lib/member-name";
import { cleanLoyalty, formatBalance } from "../lib/loyalty-mode";
import { nextRewardText, type Reward } from "../lib/rewards";

type Company = {
  name: string;
  description?: string;
  logoUrl?: string;
  brandColor?: string;
  bgColor?: string;
  loyalty?: { rewards?: unknown; mode?: unknown; rule?: unknown; currency?: unknown };
  cardDesign?: { version?: number };
  walletCard?: { header?: string };
  language?: string;
};
type Status =
  | "loading"
  | "notfound"
  | "ready"
  | "ios-install"
  | "unsupported"
  | "denied"
  | "subscribing"
  | "subscribed"
  | "error";
type MemberCard = {
  memberId: string;
  code: string;
  stamps: number;
  rewards: Reward[];
  coupons: { id: string; title: string; expiresDate: string; used: boolean }[];
  birthday: string | null;
  birthdayEnabled: boolean;
  birthdayGift: string;
  linked: boolean;
  email: string | null;
  name: string;
  loyalty?: unknown;
};

// Nombres de los meses y fecha de cumpleaños en el idioma del cliente.
const monthNames = (dateLocale: string) =>
  Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString(dateLocale, { month: "long" }));
const formatBirthday = (mmdd: string, dateLocale: string) => {
  const [month, day] = mmdd.split("-").map(Number);
  return new Date(2024, month - 1, day).toLocaleDateString(dateLocale, { day: "numeric", month: "long" });
};

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;


// Token de notificaciones guardado en este celular, para no contarlo dos veces ni dejarlo si se bloquean.
const tokenKey = (companyId: string) => `push-token:${companyId}`;
function storedToken(companyId: string) {
  try {
    return localStorage.getItem(tokenKey(companyId)) ?? "";
  } catch {
    return "";
  }
}
function storeToken(companyId: string, token: string | null) {
  try {
    if (token) localStorage.setItem(tokenKey(companyId), token);
    else localStorage.removeItem(tokenKey(companyId));
  } catch {}
}
function deleteSubscriber(companyId: string, token: string) {
  return deleteDoc(doc(db, "companies", companyId, "subscribers", token)).catch(() => {});
}

export default function JoinClient({
  companyId,
  walletEnabled,
  appleWalletEnabled = false,
}: {
  companyId: string;
  walletEnabled: boolean;
  appleWalletEnabled?: boolean;
}) {
  const { m, f, dateLocale, locale, te } = useI18n();
  const t = m.join;
  const [company, setCompany] = useState<Company | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [walletState, setWalletState] = useState<"idle" | "loading" | "error">("idle");
  const [memberCard, setMemberCard] = useState<MemberCard | null>(null);
  const [birthdayDay, setBirthdayDay] = useState("");
  const [birthdayMonth, setBirthdayMonth] = useState("");
  const [birthdayError, setBirthdayError] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [nameError, setNameError] = useState("");
  const [savingName, setSavingName] = useState(false);

  // Solo en el navegador (la página se dibuja primero en el servidor).
  const browser = typeof window !== "undefined";
  const ios = browser && isIOS();

  const loadMemberCard = useCallback(
    async (extra: { birthday?: string; name?: string } = {}) => {
      const res = await fetch("/api/loyalty/member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, memberId: getMemberId(companyId), ...extra }),
      });
      const data = await res.json();
      if (res.ok && data.enabled) {
        // La tarjeta de este navegador pudo unirse a la principal del cliente.
        if (data.memberId !== getMemberId(companyId)) setMemberId(companyId, data.memberId);
        setMemberCard(data);
      }
      return { ok: res.ok, error: data.error as string | undefined };
    },
    [companyId]
  );


  // Vuelve a leer el diseño y los puntos (el ícono de inicio en iPhone se reanuda sin recargar la página).
  const refreshCard = useCallback(() => {
    getDoc(doc(db, "companies", companyId))
      .then((snap) => {
        if (snap.exists()) setCompany(snap.data() as Company);
      })
      .catch(() => {});
    loadMemberCard().catch(() => {});
  }, [companyId, loadMemberCard]);

  // iPhone: el ícono de la pantalla de inicio no ve los datos de Safari. En Safari, el enlace y el manifest
  // llevan ?m={tarjeta} para que "Agregar a pantalla de inicio" use la misma tarjeta. Dentro del ícono se quita.
  useEffect(() => {
    if (!isIOS()) return;
    const url = new URL(window.location.href);
    if (isStandalone()) {
      const current = getMemberId(companyId); // adopta la tarjeta del enlace si este ícono aún no tiene una
      const fromUrl = memberIdFromUrl(window.location.search);
      if (url.searchParams.has("m")) {
        url.searchParams.delete("m");
        window.history.replaceState(null, "", url.pathname + url.search);
      }
      // Ícono que ya había creado su propia tarjeta: si está vacía, usar la de Safari (la que tiene los puntos).
      if (fromUrl && fromUrl !== current) {
        fetch("/api/loyalty/member", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ companyId, memberId: current }),
        })
          .then((r) => r.json())
          .then((card) => {
            const empty = !card.enabled || (!card.stamps && !card.name && !card.linked && !card.coupons?.length);
            if (!empty) return;
            setMemberId(companyId, fromUrl);
            refreshCard();
          })
          .catch(() => {});
      }
      return;
    }
    const memberId = getMemberId(companyId);
    url.searchParams.set("m", memberId);
    window.history.replaceState(null, "", url.pathname + url.search);
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (manifest) manifest.href = `/join/${companyId}/manifest.webmanifest?m=${memberId}`;
  }, [companyId, refreshCard]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshCard();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, [refreshCard]);

  const saveBirthday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!birthdayDay || !birthdayMonth) {
      setBirthdayError(t.pickDate);
      return;
    }
    setBirthdayError("");
    const { ok, error } = await loadMemberCard({ birthday: `${birthdayMonth.padStart(2, "0")}-${birthdayDay.padStart(2, "0")}` });
    if (!ok) setBirthdayError(error ?? t.saveFailed);
  };

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      setNameError(t.nameRequired);
      return;
    }
    setSavingName(true);
    setNameError("");
    const { ok, error } = await loadMemberCard({ name: nameInput }).catch(() => ({ ok: false, error: undefined }));
    setSavingName(false);
    if (!ok) setNameError(te(error) ?? t.saveFailed);
    else setEditingName(false);
  };

  const addToGoogleWallet = async () => {
    setWalletState("loading");
    try {
      const res = await fetch("/api/wallet/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, memberId: getMemberId(companyId) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(te(data.error));
      setWalletState("idle");
      window.location.href = data.url;
    } catch (e) {
      console.error(e);
      setWalletState("error");
    }
  };

  const addToAppleWallet = async () => {
    setWalletState("loading");
    try {
      const res = await fetch("/api/wallet/apple", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, memberId: getMemberId(companyId) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(te(data.error));
      setWalletState("idle");
      // Safari abre el pase y muestra "Agregar" (el enlace vence en 5 minutos).
      window.location.href = data.url;
    } catch (e) {
      console.error(e);
      setWalletState("error");
    }
  };

  const subscribe = useCallback(
    async (companyName: string) => {
      setStatus("subscribing");
      try {
        if (Notification.permission !== "granted") {
          const permission = await Notification.requestPermission();
          if (permission !== "granted") {
            setStatus(permission === "denied" ? "denied" : "ready");
            return;
          }
        }
        await navigator.serviceWorker.register("/firebase-messaging-sw.js");
        const registration = await navigator.serviceWorker.ready;
        const messaging = getMessaging(app);
        const token = await getToken(messaging, {
          vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
          serviceWorkerRegistration: registration,
        });
        // Firebase puede cambiar el token: borrar el anterior para no contar este celular dos veces.
        const previous = storedToken(companyId);
        if (previous && previous !== token) await deleteSubscriber(companyId, previous);
        storeToken(companyId, token);
        await setDoc(doc(db, "companies", companyId, "subscribers", token), {
          token,
          channel: "webpush",
          memberId: getMemberId(companyId),
          platform: isIOS() ? "ios" : /Android/i.test(navigator.userAgent) ? "android" : "web",
          createdAt: serverTimestamp(),
        });
        // Con la página abierta el SW no muestra la notificación; la mostramos aquí.
        onMessage(messaging, (payload) => {
          registration.showNotification(payload.notification?.title ?? companyName, {
            body: payload.notification?.body,
            icon: payload.notification?.icon,
          });
        });
        setStatus("subscribed");
      } catch (e) {
        console.error(e);
        setStatus("error");
      }
    },
    [companyId]
  );

  useEffect(() => {
    (async () => {
      const snap = await getDoc(doc(db, "companies", companyId));
      if (!snap.exists()) return setStatus("notfound");
      const data = snap.data() as Company;
      setCompany(data);
      // Puntos y cupones; la API responde enabled:false si el restaurante no usa ninguno.
      loadMemberCard().catch(console.error);
      if (isIOS() && !isStandalone()) return setStatus("ios-install");
      if (!(await isSupported())) return setStatus("unsupported");
      // Si ya no da permiso (bloqueó o lo quitó), deja de contar como suscrito.
      if (Notification.permission !== "granted" && storedToken(companyId)) {
        await deleteSubscriber(companyId, storedToken(companyId));
        storeToken(companyId, null);
      }
      if (Notification.permission === "denied") return setStatus("denied");
      // Ya dio permiso antes: refrescar token sin preguntar.
      if (Notification.permission === "granted") return subscribe(data.name);
      setStatus("ready");
    })().catch((e) => {
      console.error(e);
      setStatus("error");
    });
  }, [companyId, subscribe, loadMemberCard]);

  const brand = safeColor(company?.brandColor, DEFAULT_BRAND);
  const loyalty = cleanLoyalty(memberCard?.loyalty ?? company?.loyalty);
  const unidad = m.pass.unit[loyalty.mode];
  const bg = safeColor(company?.bgColor, DEFAULT_BG);

  if (status === "loading") {
    return <Shell bg={bg}><p className="text-gray-500">{m.common.loading}</p></Shell>;
  }
  if (status === "notfound" || !company) {
    return <Shell bg={bg}><p className="text-gray-700">{t.invalid}</p></Shell>;
  }

  return (
    <Shell bg={bg} wide={Boolean(memberCard && company.cardDesign)}>
      {company.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={company.logoUrl} alt="" className="w-24 h-24 rounded-2xl object-cover mx-auto" />
      ) : null}
      <h1 className="text-2xl font-bold text-gray-900 text-balance">{company.name}</h1>
      {company.description ? <p className="text-gray-600">{company.description}</p> : null}

      <div className="mt-2 w-full">
        {(status === "ready" || status === "error") && (
          <>
            <p className="text-gray-700 mb-4">
              {t.lead}
            </p>
            <button
              onClick={() => subscribe(company.name)}
              className="w-full py-3 rounded-xl font-semibold hover:opacity-90"
              style={{ background: brand, color: textOn(brand) }}
            >
              {t.enable}
            </button>
            {status === "error" && (
              <p className="text-red-600 text-sm mt-3">
                {t.enableFailed}
              </p>
            )}
          </>
        )}

        {status === "subscribing" && <p className="text-gray-600">{t.enabling}</p>}

        {status === "subscribed" && (
          <div className="bg-green-50 text-green-800 rounded-xl p-4">
            <p className="font-semibold">{t.subscribedTitle}</p>
            <p className="text-sm">{t.subscribedText}</p>
          </div>
        )}

        {status === "ios-install" && (
          <div className="bg-gray-100 rounded-xl p-4 text-left text-gray-800">
            <p className="font-semibold mb-2">{t.iosTitle}</p>
            <ol className="list-decimal pl-5 space-y-1 text-sm">
              <li>{t.iosStep1}</li>
              <li>{t.iosStep2}</li>
              <li>{t.iosStep3}</li>
            </ol>
            <p className="text-xs text-gray-500 mt-2">{t.iosVersion}</p>
          </div>
        )}

        {status === "denied" && (
          <p className="text-gray-700">
            {t.blocked}
          </p>
        )}

        {status === "unsupported" && (
          <p className="text-gray-700">
            {t.unsupported}
          </p>
        )}
      </div>

      {memberCard && (
        <div className="w-full border-t pt-4 mt-2 flex flex-col items-center gap-2">
          {memberCard.name && !editingName ? (
            <p className="font-semibold text-gray-900">
              {f(t.hello, { name: memberCard.name })}{" "}
              <button
                type="button"
                onClick={() => {
                  setNameInput(memberCard.name);
                  setEditingName(true);
                }}
                className="text-xs font-normal text-blue-700 underline"
              >
                {t.editName}
              </button>
            </p>
          ) : (
            <form onSubmit={saveName} className="w-full text-left border rounded-lg p-3 flex flex-col gap-2">
              <label htmlFor="member-name" className="text-sm font-semibold text-gray-900">
                {t.nameQuestion}
              </label>
              <p className="text-xs text-gray-600">{t.nameHint}</p>
              <div className="flex gap-2">
                <input
                  id="member-name"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={NAME_MAX}
                  autoComplete="given-name"
                  placeholder={t.namePlaceholder}
                  className="border rounded p-2 text-sm flex-1 min-w-0"
                />
                <button
                  disabled={savingName}
                  className="px-3 rounded text-sm font-semibold disabled:opacity-50"
                  style={{ background: brand, color: textOn(brand) }}
                >
                  {m.common.save}
                </button>
              </div>
              {nameError && <p className="text-xs text-red-600">{nameError}</p>}
            </form>
          )}
          <p className="font-semibold text-gray-900">{t.cardTitle}</p>
          {company.cardDesign && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/card-image/${companyId}?variant=card&s=${memberCard.stamps}&code=${memberCard.code}&v=${cardImageVersion(company)}`}
              alt={`${company.name} · ${formatBalance(memberCard.stamps, loyalty, locale)} ${unidad}`}
              className="w-full aspect-[1012/638] rounded-2xl shadow-lg bg-gray-100"
            />
          )}
          <div className="bg-white p-2 rounded-xl border">
            <QRCodeSVG title={t.cardTitle} value={memberCard.memberId} size={160} />
          </div>
          <p className="font-mono text-sm text-gray-500">#{memberCard.code}</p>
          <p className="text-3xl font-bold tabular-nums" style={{ color: brand }}>
            {formatBalance(memberCard.stamps, loyalty, locale)}{" "}
            <span className="text-base font-normal text-gray-600">{unidad}</span>
          </p>
          <p className="text-sm text-gray-700">
            {nextRewardText(memberCard.rewards, memberCard.stamps, m.rewardText, locale) || t.showCode}
          </p>
          {memberCard.rewards.length > 0 && (
            <ul className="w-full text-sm text-left divide-y border rounded-lg">
                {memberCard.rewards.map((r) => (
                  <li key={r.id} className="flex justify-between gap-3 px-3 py-2">
                    <span className="text-gray-900">{r.title}</span>
                    <span className="text-gray-500 tabular-nums whitespace-nowrap">
                      {formatBalance(Math.min(memberCard.stamps, r.stamps), loyalty, locale)}/{formatBalance(r.stamps, loyalty, locale)}
                    </span>
                  </li>
                ))}
            </ul>
          )}
          {memberCard.coupons.length > 0 && (
            <div className="w-full text-left">
              <p className="text-sm font-semibold text-gray-900 mb-1">{t.coupons}</p>
              <ul className="flex flex-col gap-2">
                {memberCard.coupons.map((c) => (
                  <li
                    key={c.id}
                    className={`border-2 border-dashed rounded-lg px-3 py-2 ${c.used ? "opacity-50" : ""}`}
                    style={{ borderColor: brand }}
                  >
                    <p className="font-semibold text-gray-900">{c.title}</p>
                    <p className="text-xs text-gray-500">
                      {c.used ? t.couponUsed : f(t.couponValid, { date: formatDay(c.expiresDate, dateLocale) })}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {memberCard.birthdayEnabled &&
            (memberCard.birthday ? (
              <p className="text-xs text-gray-500">{f(t.birthday, { date: formatBirthday(memberCard.birthday, dateLocale) })}</p>
            ) : (
              <form onSubmit={saveBirthday} className="w-full text-left border rounded-lg p-3 flex flex-col gap-2">
                <p className="text-sm font-semibold text-gray-900">{t.birthdayQuestion}</p>
                <p className="text-xs text-gray-600">{f(t.birthdayGift, { gift: memberCard.birthdayGift ?? "" })}</p>
                <div className="flex gap-2">
                  <select
                    id="birthday-day"
                    aria-label={t.day}
                    value={birthdayDay}
                    onChange={(e) => setBirthdayDay(e.target.value)}
                    className="border rounded p-2 text-sm"
                  >
                    <option value="">{t.day}</option>
                    {Array.from({ length: 31 }, (_, i) => (
                      <option key={i + 1} value={String(i + 1)}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                  <select
                    id="birthday-month"
                    aria-label={t.month}
                    value={birthdayMonth}
                    onChange={(e) => setBirthdayMonth(e.target.value)}
                    className="border rounded p-2 text-sm flex-1 min-w-0"
                  >
                    <option value="">{t.month}</option>
                    {monthNames(dateLocale).map((name, i) => (
                      <option key={name} value={String(i + 1)}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <button
                    className="px-3 rounded text-sm font-semibold"
                    style={{ background: brand, color: textOn(brand) }}
                  >
                    {m.common.save}
                  </button>
                </div>
                {birthdayError && <p className="text-xs text-red-600">{birthdayError}</p>}
              </form>
            ))}
          <ProtectCard
            companyId={companyId}
            companyName={company.name}
            linked={memberCard.linked}
            email={memberCard.email}
            onLinked={refreshCard}
          />
          <button onClick={refreshCard} className="text-sm text-blue-700 py-2 px-3">
            {m.common.refresh}
          </button>
        </div>
      )}

      {/* iPhone: Apple Wallet. Es un enlace normal: Safari abre el pase y ofrece guardarlo. */}
      {appleWalletEnabled && ios && (
        <div className="w-full border-t pt-4 mt-2">
          <p className="text-sm text-gray-600 mb-3">{t.walletLead}</p>
          <button
            onClick={addToAppleWallet}
            disabled={walletState === "loading"}
            className="flex w-full items-center justify-center gap-2 bg-black text-white py-3 rounded-full font-medium hover:bg-gray-800 disabled:opacity-60"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.87-.76a4.25 4.25 0 0 0-3.6 2.18c-1.54 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.24 2.74 2.2 1.1-.05 1.52-.71 2.85-.71 1.33 0 1.7.71 2.87.69 1.18-.02 1.93-1.07 2.65-2.13a9.5 9.5 0 0 0 1.2-2.47 3.83 3.83 0 0 1-2.31-3.52ZM14.18 6.15c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.55 1.31-.56.65-1.05 1.69-.92 2.68.97.08 1.96-.49 2.57-1.23Z" />
            </svg>
            {walletState === "loading" ? t.walletOpening : t.appleWalletAdd}
          </button>
          {walletState === "error" && <p className="text-red-600 text-sm mt-2">{t.walletFailed}</p>}
          {browser && isStandalone() && <p className="text-xs text-gray-500 mt-2">{t.appleWalletHint}</p>}
        </div>
      )}

      {/* Google Wallet no existe en iPhone. */}
      {walletEnabled && !ios && (
        <div className="w-full border-t pt-4 mt-2">
          <p className="text-sm text-gray-600 mb-3">{t.walletLead}</p>
          <button
            onClick={addToGoogleWallet}
            disabled={walletState === "loading"}
            className="w-full bg-black text-white py-3 rounded-full font-medium hover:bg-gray-800 disabled:opacity-60"
          >
            {walletState === "loading" ? t.walletOpening : t.walletAdd}
          </button>
          {walletState === "error" && (
            <p className="text-red-600 text-sm mt-2">{t.walletFailed}</p>
          )}
        </div>
      )}
    </Shell>
  );
}

// wide: con tarjeta de cliente la caja se ensancha en compu para mostrar la tarjeta al doble.
function Shell({ bg, wide = false, children }: { bg: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 py-10" style={{ background: bg }}>
      <div className={`bg-white shadow-sm border rounded-2xl px-4 py-8 sm:p-8 w-full text-center flex flex-col items-center gap-3 ${wide ? "max-w-sm sm:max-w-2xl" : "max-w-sm"}`}>
        {children}
      </div>
      <LanguageSwitcher className="bg-white" />
    </main>
  );
}
