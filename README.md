# Consumi GPL

Web app semplice per tenere traccia dei consumi di un'auto **bifuel GPL/benzina**.
Inserisci km, prezzo al litro e totale speso: l'app calcola i litri e il consumo in km/l,
separando correttamente i km fatti a GPL da quelli fatti a benzina.

**Apri l'app:** https://xel7777.github.io/consumi-gpl/

<img src="docs/screenshot.jpg" alt="Schermata principale con dati di esempio" width="320">

## Perché

Le app di consumi classiche sono pensate per un solo carburante. Con un'auto a GPL capita che il gas
finisca e che l'auto vada a benzina: i km tra due rifornimenti di GPL non sono più tutti a GPL,
quindi il consumo risulta sbagliato, e quello della benzina non si riesce a calcolare.
Questa app risolve il problema con il **contachilometri parziale**.

## Funzioni

- **Rifornimento GPL** con km totali, prezzo €/l e totale €: litri e km/l calcolati subito.
- **GPL finito**: se il gas finisce prima del rifornimento, inserisci i km segnati dal parziale.
  L'app divide il tratto in km a GPL e km a benzina.
- **Rifornimento benzina** con metodo del **pieno** per un consumo preciso, e una stima
  quando ci sono solo rifornimenti parziali.
- **Azzeramento dei km a benzina** e spunta per i **rifornimenti non registrati**, così un dato
  mancante non falsa le medie.
- Riepilogo: ultimo consumo, media, costo ogni 100 km, spesa del mese.
- **Backup** in JSON, **esportazione CSV** per Excel e promemoria mensile per il backup.
- **Importazione** dello storico da un CSV con sezioni `## Vehicle` / `## Log` (formato di Fuelio).
- Funziona **offline** e si installa sul telefono come un'app.

## Come si usa

1. Apri il link con Chrome su Android, poi menu ⋮ → **Installa app** (o *Aggiungi a schermata Home*).
2. A ogni rifornimento di GPL **azzera il contachilometri parziale**.
3. Se il GPL finisce e l'auto passa a benzina, al rifornimento successivo spunta
   *"Il GPL è finito prima del rifornimento"* e scrivi i km che il parziale segnava in quel momento.
4. Per la benzina, quando puoi fai **il pieno** (fino allo scatto della pistola) e spunta *"Ho fatto il pieno"*.

## Come vengono fatti i calcoli

**GPL.** Il GPL si fa sempre al pieno, quindi per ogni rifornimento:

```
km a GPL = (km totali − km totali al GPL precedente) − km a benzina
consumo  = km a GPL / litri immessi
```

dove `km a benzina = km del tratto − km del parziale quando il GPL è finito`.

**Benzina, metodo del pieno (preciso).** Tra due pieni, tutti i litri messi dopo il primo pieno
(rifornimenti parziali e secondo pieno compresi) corrispondono esattamente alla benzina consumata
nei km a benzina fatti in quel periodo. Sotto i 100 km a benzina il risultato non viene mostrato,
perché lo scatto della pistola può variare di circa un litro.

**Benzina, stima.** Senza due pieni l'app fa una stima cumulativa: km a benzina diviso litri dei
rifornimenti precedenti, escludendo l'ultimo (quella benzina non è ancora stata consumata).
Viene mostrata solo oltre i 300 km a benzina e diventa più affidabile con il tempo.

> Nota: le auto a GPL usano anche un po' di benzina all'avvio a freddo, nei km che risultano a GPL.
> Il consumo a benzina calcolato è quindi leggermente più basso di quello reale.

## Privacy

I dati restano **solo sul dispositivo** (localStorage del browser): non vengono inviati a nessun server.
Per non perderli, salva periodicamente un backup dal menu ⋮ → *Salva backup*.
Cambiando telefono o browser, il backup si reimporta dallo stesso menu.

## Struttura

| File | Contenuto |
|---|---|
| `index.html` | Interfaccia (HTML, CSS e JavaScript, senza librerie esterne) |
| `logic.js` | Calcoli e importazione CSV, separati dall'interfaccia |
| `sw.js` | Service worker per l'uso offline |
| `manifest.webmanifest` | Dati per l'installazione come app |

Per una copia personale basta fare un fork del repository e attivare GitHub Pages
(Settings → Pages → branch `main`). A ogni modifica dei file va aumentato `VERSION` in `sw.js`,
così i telefoni scaricano la versione nuova.
