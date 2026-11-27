/* Logica di calcolo GPL / Benzina — nessuna dipendenza dall'interfaccia.
   Record: { id, date:'YYYY-MM-DDTHH:mm', type:'gpl'|'benzina'|'storico'|'reset', missed?, full?,
             km, price, total, liters, kmBenz, kmBenzStorici } */
(function (root) {
  'use strict';

  const MIN_KM_MEDIA_BENZ = 300; // sotto questa soglia la media benzina non è affidabile
  const MIN_KM_PIENO = 100;      // tra due pieni: sotto i 100 km lo scatto della pistola pesa troppo

  const round = (n, d = 2) => (n == null || !isFinite(n)) ? null : Math.round(n * 10 ** d) / 10 ** d;

  function sortRecords(recs) {
    return recs.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.km - b.km));
  }

  /* Calcola tutti i valori derivati. Restituisce { rows, gpl, benz, totals } */
  function compute(records) {
    const recs = sortRecords(records);
    const rows = recs.map(r => ({ ...r }));

    // ---- GPL ----
    let anchor = null; // ultimo rifornimento GPL (o storico) = inizio tratto
    for (const r of rows) {
      if (r.type === 'storico') { anchor = r; continue; }
      if (r.type !== 'gpl') continue;
      if (anchor) {
        r.kmTratto = r.km - anchor.km;
        r.kmGpl = r.kmTratto - (r.kmBenz || 0) - (r.kmBenzStorici || 0);
        r.kml = r.liters > 0 && r.kmGpl > 0 ? r.kmGpl / r.liters : null;
      }
      anchor = r;
    }

    // ---- Benzina (metodo cumulativo su rifornimenti parziali) ----
    // I km a benzina di un tratto GPL vengono attribuiti alla data del rifornimento GPL che lo chiude.
    // Eventi benzina: rifornimenti e azzeramenti ('reset'). Un tratto conta nella media solo se va
    // da un rifornimento registrato al successivo, senza rifornimenti mancanti in mezzo.
    const petrolEv = rows.filter(r => r.type === 'benzina' || r.type === 'reset');
    const petrol = petrolEv.filter(r => r.type === 'benzina');
    const gplRows = rows.filter(r => r.type === 'gpl');
    const kmBenzBetween = (fromDate, toDate) => gplRows
      .filter(g => (fromDate == null || g.date > fromDate) && (toDate == null || g.date <= toDate))
      .reduce((s, g) => s + (g.kmBenz || 0), 0);

    let cumKm = 0, cumLiters = 0, mediaBenz = null;
    petrolEv.forEach((p, i) => {
      const prev = petrolEv[i - 1];
      if (p.type === 'reset') { p.kmBenzScartati = prev ? kmBenzBetween(prev.date, p.date) : null; return; }
      const valid = prev && prev.type === 'benzina' && !p.missed;
      p.kmBenzPrima = valid ? kmBenzBetween(prev.date, p.date) : null;
      if (valid) {
        cumKm += p.kmBenzPrima;
        cumLiters += prev.liters; // la benzina dell'ultimo rifornimento non è ancora consumata
      }
      p.mediaBenz = cumKm >= MIN_KM_MEDIA_BENZ && cumLiters > 0 ? cumKm / cumLiters : null;
      mediaBenz = p.mediaBenz;
    });

    // Metodo del pieno (preciso): tra due pieni, i litri messi dopo il primo pieno (incluso il secondo)
    // sono esattamente la benzina consumata nei km a benzina fatti tra i due pieni.
    let pieno = null, litriDalPieno = 0, kmPienoTot = 0, litriPienoTot = 0;
    for (const p of petrolEv) {
      if (p.type === 'reset' || p.missed) { pieno = null; litriDalPieno = 0; } // catena interrotta
      if (p.type === 'reset') continue;
      if (pieno) litriDalPieno += p.liters;
      if (!p.full) continue;
      if (pieno) {
        const km = kmBenzBetween(pieno.date, p.date);
        p.kmDalPieno = km; p.litriDalPieno = litriDalPieno;
        if (km >= MIN_KM_PIENO && litriDalPieno > 0) {
          p.mediaPieno = km / litriDalPieno;
          kmPienoTot += km; litriPienoTot += litriDalPieno;
        }
      }
      pieno = p; litriDalPieno = 0; // nuovo punto di partenza
    }
    const mediaPrecisa = litriPienoTot > 0 ? kmPienoTot / litriPienoTot : null;
    const pienoAttivo = pieno ? { date: pieno.date, km: kmBenzBetween(pieno.date, null), litri: litriDalPieno } : null;
    const lastEv = petrolEv[petrolEv.length - 1];
    const lastP = petrol[petrol.length - 1];
    // litri di benzina stimati per ogni tratto GPL con km a benzina
    for (const g of gplRows) if (g.kmBenz > 0 && mediaBenz) g.litriBenzStimati = g.kmBenz / mediaBenz;

    const kmBenzDaUltimo = lastEv ? kmBenzBetween(lastEv.date, null) : kmBenzBetween(null, null);

    // ---- Riepiloghi ----
    const withKml = gplRows.filter(g => g.kml != null);
    const sumKmGpl = withKml.reduce((s, g) => s + g.kmGpl, 0);
    const sumLGpl = withKml.reduce((s, g) => s + g.liters, 0);
    const lastGpl = withKml[withKml.length - 1] || null;
    const storico = rows.find(r => r.type === 'storico') || null;

    const ym = new Date().toISOString().slice(0, 7);
    const spent = (type, filter) => rows.filter(r => r.type === type && (!filter || filter(r))).reduce((s, r) => s + (r.total || 0), 0);

    return {
      rows,
      gpl: {
        ultimo: lastGpl ? lastGpl.kml : null,
        ultimoRec: lastGpl,
        media: sumLGpl > 0 ? sumKmGpl / sumLGpl : null,
        km: sumKmGpl, litri: sumLGpl,
        spesa: spent('gpl'), spesaMese: spent('gpl', r => r.date.startsWith(ym)),
        euroKm: sumKmGpl > 0 ? withKml.reduce((s, g) => s + g.total, 0) / sumKmGpl : null,
      },
      benz: {
        media: mediaBenz,
        kmDaUltimo: kmBenzDaUltimo,
        litriStimatiDaUltimo: (mediaPrecisa ?? mediaBenz) ? kmBenzDaUltimo / (mediaPrecisa ?? mediaBenz) : null,
        ultimoRec: lastP || null,
        daAzzeramento: !!lastEv && lastEv.type === 'reset',
        mediaPrecisa, pienoAttivo, minKmPieno: MIN_KM_PIENO,
        // valore principale: preciso se disponibile, altrimenti la stima
        mediaMostrata: mediaPrecisa ?? mediaBenz,
        precisa: mediaPrecisa != null,
        nRifornimenti: petrol.length,
        kmTot: gplRows.reduce((s, g) => s + (g.kmBenz || 0), 0),
        kmStorici: gplRows.reduce((s, g) => s + (g.kmBenzStorici || 0), 0),
        spesa: spent('benzina'), spesaMese: spent('benzina', r => r.date.startsWith(ym)),
        minKm: MIN_KM_MEDIA_BENZ,
      },
      storico: storico ? {
        km: storico.km, litri: storico.liters, spesa: storico.total,
        kml: storico.liters > 0 ? storico.km / storico.liters : null,
      } : null,
      lastKm: rows.length ? Math.max(...rows.map(r => r.km)) : null,
    };
  }

  /* ---------- Importazione CSV dell'app precedente ---------- */
  function parseCsvLine(line) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out;
  }

  const SOGLIA_KM_STORICI = 1500; // km a benzina oltre un pieno: è il totale storico, non un tratto

  function importOldCsv(text) {
    const lines = text.split(/\r?\n/);
    let i = lines.findIndex(l => l.replace(/"/g, '').trim() === '## Log');
    if (i < 0) throw new Error('Sezione "## Log" non trovata: il file non sembra un export dell\'app precedente.');
    const head = parseCsvLine(lines[i + 1]);
    const col = name => head.findIndex(h => h.trim().startsWith(name));
    const c = {
      date: col('Data'), odo: col('Odo'), liters: col('Fuel ('), price: col('Price'),
      missed: col('Missed'), tank: col('TankNumber'), ftype: col('FuelType'),
      vprice: col('VolumePrice'), excl: col('ExcludeDistance'), guid: col('guid'),
    };
    const recs = [];
    for (let j = i + 2; j < lines.length; j++) {
      const l = lines[j];
      if (!l.trim()) continue;
      if (l.replace(/"/g, '').startsWith('##')) break;
      const f = parseCsvLine(l);
      const num = k => { const v = parseFloat(f[c[k]]); return isFinite(v) ? v : 0; };
      const isPetrol = f[c.ftype] === '110' || f[c.tank] === '1';
      const date = (f[c.date] || '').trim().replace(' ', 'T').slice(0, 16);
      const r = {
        id: f[c.guid] || ('imp-' + j), date, km: num('odo'),
        liters: num('liters'), total: num('price'), price: num('vprice'),
        kmBenz: 0, kmBenzStorici: 0, type: isPetrol ? 'benzina' : 'gpl',
      };
      if (f[c.missed] === '1') { r.type = 'storico'; }
      else if (!isPetrol) {
        const ex = num('excl');
        if (ex > SOGLIA_KM_STORICI) r.kmBenzStorici = ex; else r.kmBenz = ex;
      }
      if (!r.price && r.liters) r.price = r.total / r.liters;
      recs.push(r);
    }
    return recs;
  }

  /* Unisce record importati senza duplicati (stessa id) */
  function merge(existing, incoming) {
    const ids = new Set(existing.map(r => r.id));
    const added = incoming.filter(r => !ids.has(r.id));
    return { records: existing.concat(added), added: added.length, skipped: incoming.length - added.length };
  }

  /* CSV leggibile da Excel (separatore ; e virgola decimale) */
  function toExcelCsv(records) {
    const res = compute(records);
    const n = v => v == null ? '' : String(round(v, 3)).replace('.', ',');
    const head = ['Data', 'Tipo', 'Km totali', 'Prezzo €/l', 'Totale €', 'Litri', 'Km GPL', 'Km benzina', 'km/l GPL'];
    const lines = [head.join(';')];
    for (const r of res.rows) lines.push([r.date.replace('T', ' '), r.type, r.km, n(r.price), n(r.total), n(r.liters),
      n(r.kmGpl), (r.kmBenz || 0) + (r.kmBenzStorici || 0), n(r.kml)].join(';'));
    return '﻿' + lines.join('\r\n');
  }

  const api = { compute, importOldCsv, merge, toExcelCsv, round, sortRecords };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Logic = api;
})(typeof window !== 'undefined' ? window : this);
