---
title: Studi e dati
seo_title: "Studi e dati: letti ed elettrodomestici"
slug: studi
description: I dati di QuantoMisura su 154 letti, 7.514 lavatrici, 15.859 frigoriferi e 3.009 lavastoviglie: metodo, data, file da scaricare, licenza e come citarli.
template: templates/page-legal.php
menu_order: 3
status: publish
review: pending
---
Quando nessuna fonte dà un numero affidabile, raccogliamo noi i dati. Questa pagina elenca i nostri **4 studi**: per ognuno trovi che cosa misura, come l'abbiamo fatto, quando abbiamo raccolto i dati, il file completo da scaricare, la licenza e come citarlo.

| Studio | Campione | Dati raccolti il | File | Licenza |
|---|---|---|---|---|
| [Ingombro dei letti](/ingombro-letto/) | 154 letti | 20 dicembre 2026 | [JSON, 48 KB](https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/bed-frames.json) · [versione fissa](https://raw.githubusercontent.com/6977980-hash/quantomisura/6a630a75c8846fef699bd018b420396f78c2e16f/data/studies/bed-frames.json) | CC BY 4.0 |
| [Misure delle lavatrici](/misure-lavatrice/) | 7.514 modelli | 20 dicembre 2026 | [JSON, 442 KB](https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/lavatrici.json) · [versione fissa](https://raw.githubusercontent.com/6977980-hash/quantomisura/6a630a75c8846fef699bd018b420396f78c2e16f/data/studies/lavatrici.json) | Condizioni EPREL |
| [Misure dei frigoriferi](/misure-frigorifero/) | 15.859 modelli | 20 dicembre 2026 | [JSON, 1,0 MB](https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/frigoriferi.json) · [versione fissa](https://raw.githubusercontent.com/6977980-hash/quantomisura/6a630a75c8846fef699bd018b420396f78c2e16f/data/studies/frigoriferi.json) | Condizioni EPREL |
| [Misure delle lavastoviglie](/misure-lavastoviglie/) | 3.009 modelli | 20 dicembre 2026 | [JSON, 189 KB](https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/lavastoviglie.json) · [versione fissa](https://raw.githubusercontent.com/6977980-hash/quantomisura/b16be7041c1481bb4a4c60714513be5eb61d666b/data/studies/lavastoviglie.json) | Condizioni EPREL |

Il link «JSON» scarica sempre l'ultima versione del file. La **versione fissa** invece non cambia più: usala se citi i dati e vuoi che altri ritrovino gli stessi numeri.

I file sono in formato JSON, leggibile con qualsiasi editor di testo o foglio di calcolo che importa JSON. Ogni file contiene, oltre ai dati, il titolo dello studio, la data, il metodo e la descrizione delle colonne.

## Ingombro dei letti con la struttura

**Che cosa misura**: quanto spazio occupa un letto oltre al suo materasso, per tipo di letto (struttura semplice, con contenitore o cassetti, imbottito). Lo strumento «Ci sta?» usa queste mediane per stimare l'ingombro del letto.

- **Metodo**: abbiamo letto le schede prodotto pubbliche di IKEA Italia, Conforama Italia e Tomasella e copiato ingombro esterno (larghezza × lunghezza) e misura del materasso: 154 letti di 52 modelli, una riga per modello e misura. L'ingombro in più è la differenza tra ingombro esterno e materasso; le mediane sono calcolate da un programma e un test controlla che i numeri delle pagine siano gli stessi del file.
- **Limiti**: non è un campione casuale di tutto il mercato. Due righe su tre sono letti IKEA, quasi tutti con materasso da 200 cm.
- **Data**: schede lette il 20 dicembre 2026.
- **File**: [bed-frames.json](https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/bed-frames.json) (marca, modello, misura del materasso, ingombro, link alla scheda e data di ogni letto).
- **Licenza**: [Creative Commons Attribuzione 4.0 (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/deed.it). Puoi copiare, modificare e riusare i dati, anche per scopi commerciali, citando QuantoMisura come fonte con un link a questa pagina o alla pagina dello studio.
- **Pagina dello studio**: [Quanto è grande un letto con la struttura?](/ingombro-letto/), con tabelle, metodo completo e domande frequenti.

## Misure delle lavatrici, dei frigoriferi e delle lavastoviglie

I tre studi sugli elettrodomestici usano lo stesso metodo. Ogni elettrodomestico venduto nell'Unione europea deve essere registrato nella banca dati **EPREL** della Commissione europea, con la scheda dell'etichetta energetica: altezza, larghezza, profondità e tipo (libera installazione o da incasso). Il 20 dicembre 2026 abbiamo scaricato tutti i modelli pubblicati, in vendita in Italia e non ritirati dal mercato.

| Studio | Schede EPREL | Escluse (misure non plausibili) | Modelli dopo aver unito le varianti |
|---|---|---|---|
| [Lavatrici](/misure-lavatrice/) | 21.464 | 149 | 7.514 |
| [Frigoriferi](/misure-frigorifero/) | 32.372 | 219 | 15.859 |
| [Lavastoviglie](/misure-lavastoviglie/) | 14.059 | 75 | 3.009 |

- **Metodo**: le varianti dello stesso modello (per esempio un colore diverso, con la stessa marca, capacità e misure) contano una volta sola. Per lavatrici e frigoriferi devono coincidere anche i consumi; per le lavastoviglie no. Escludiamo le schede con misure non plausibili, per esempio errori di battitura, e convertiamo in centimetri le misure scritte per errore in millimetri. Poi dividiamo i modelli in tipi (per esempio lavatrice slim o standard, frigorifero da incasso o americano) e calcoliamo le misure tipiche di ogni tipo. Per i frigoriferi teniamo solo gli apparecchi con uno scomparto frigorifero, senza cantinette per il vino e congelatori. I dettagli sono nella sezione «Da dove vengono questi dati?» di ogni pagina.
- **Limiti**: le misure sono quelle dichiarate dai produttori nella scheda EPREL. Un modello registrato non è per forza in vendita in tutti i negozi italiani.
- **Data**: dati scaricati da EPREL il 20 dicembre 2026. I modelli in vendita cambiano: quando scarichiamo di nuovo i dati, aggiorniamo i file e la data su questa pagina.
- **File**: [lavatrici.json](https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/lavatrici.json), [frigoriferi.json](https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/frigoriferi.json) e [lavastoviglie.json](https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/lavastoviglie.json), con marca, modello, numero di registrazione EPREL, misure e tipo di ogni modello.
- **Licenza**: i dati vengono da EPREL e si possono riusare alle [condizioni d'uso dei dati pubblici EPREL](https://ec.europa.eu/assets/move-ener/eprel/EPREL%20Public/Public%20API%20Term%20and%20Conditions/API_TERMS_AND_CONDITIONS_EN.pdf) (documento in inglese): il riuso, anche commerciale, è consentito citando EPREL come fonte, mentre non è consentito vendere i dati così come sono. Per la selezione e la classificazione dei modelli ti chiediamo di citare anche QuantoMisura.

## Come citare i nostri dati

Indica il nome dello studio, la data dei dati e il link alla pagina. Per esempio:

> QuantoMisura, «Ingombro esterno dei letti in vendita in Italia», dati del 20 dicembre 2026, https://quantomisura.com/ingombro-letto/ (licenza CC BY 4.0).

> QuantoMisura su dati EPREL (Commissione europea), «Misure delle lavatrici in vendita in Italia», dati del 20 dicembre 2026, https://quantomisura.com/misure-lavatrice/.

Per frigoriferi e lavastoviglie usa lo stesso schema, con il titolo e il link della pagina dello studio. Su un sito web basta una frase con il link, per esempio «secondo i dati di QuantoMisura su 7.514 lavatrici».

## Errori e domande

Se trovi un errore in un file o vuoi sapere di più sul metodo, scrivici a [info@quantomisura.com](mailto:info@quantomisura.com) indicando lo studio e la riga. Correggiamo il file, la pagina dello studio e la data. Come scegliamo le altre misure del sito è spiegato in [Metodologia e fonti](/metodologia-e-fonti/).
