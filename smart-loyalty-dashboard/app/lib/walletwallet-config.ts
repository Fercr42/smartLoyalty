// ¿Está configurado WalletWallet? (Apple Wallet sin certificado propio). Archivo aparte para no crear
// una dependencia circular entre apple-wallet.ts y walletwallet.ts.
export const walletwalletKey = () => process.env.WALLETWALLET_API_KEY?.trim() ?? "";
export const walletwalletReady = () => /^ww_(live|test)_[A-Za-z0-9]{8,}$/.test(walletwalletKey());
