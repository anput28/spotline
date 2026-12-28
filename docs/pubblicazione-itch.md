# Pubblicazione su itch.io

Passaggio dal sito GitHub Pages a una pagina itch.io con password, deciso nell'[ADR 0017](adr/0017-vendita-e-pubblico.md). Il workflow [itch.yml](../.github/workflows/itch.yml) è pronto ma spento: si accende al passo 3.

## Passi

1. **Angelo crea l'account** su [itch.io](https://itch.io/register) e un nuovo progetto, di tipo **HTML**, in stato di bozza (**Draft**).
2. **Angelo crea la chiave** nella pagina [API keys](https://itch.io/user/settings/api-keys) di itch.io e la salva su GitHub, in Settings → Secrets and variables → Actions → **Secrets**, con il nome `BUTLER_API_KEY`. La chiave non va scritta in chat né nei file.
3. **Si accende la pubblicazione:** nella stessa pagina di GitHub, scheda **Variables**, la variabile `ITCH_TARGET` con valore `utente/gioco`, come nell'indirizzo della pagina. Al push successivo su `alternative-dev` il gioco arriva su itch.io.
4. **Impostazioni della pagina**, dopo il primo caricamento:
   - sul file caricato, "This file will be played in the browser";
   - avvio a schermo intero con un clic;
   - visibilità **Restricted**, con "Also allow a password to view page".
5. **Prova** da una finestra anonima: senza password la pagina non si apre; con la password il gioco parte, con tastiera e gamepad.
6. **Si chiude il vecchio sito:** si toglie `deploy.yml` da `alternative-dev`, si aggiornano README e `modo-di-lavorare.md`, e il repository diventa privato (GitHub → Settings → General → Danger Zone). Con un account gratuito il sito GitHub Pages si spegne da solo.

## Limiti di itch.io

Al massimo 1.000 file, 500 MB in tutto e 200 MB per file; percorsi relativi, come già impostato in `vite.config.ts` ([documentazione](https://itch.io/docs/creators/html5)).
